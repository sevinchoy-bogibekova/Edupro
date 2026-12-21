import os
import re
import secrets
from urllib.parse import urlparse

import bcrypt
from datetime import datetime, timedelta, timezone, date
from functools import wraps
from django.db import connection
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
 
 
def method_router(**handlers):
    """Route a single URL to different view functions based on HTTP method.
 
    Usage:
        path("groups", method_router(GET=list_groups, POST=create_group)),
        path("groups/<int:pk>", method_router(GET=get_group, PATCH=update_group, DELETE=delete_group)),
    """
    @csrf_exempt
    def view(request, **kwargs):
        handler = handlers.get(request.method.upper())
        if handler is None:
            return JsonResponse({"error": "Method not allowed"}, status=405)
        return handler(request, **kwargs)
    return view
 
SESSION_COOKIE = "eduPro_session"
SESSION_TTL_DAYS = 30
MAX_FAILED_ATTEMPTS = 5
LOCK_DURATION_MINUTES = 15
 
 
UNSAFE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}


def origin_is_allowed(request) -> bool:
    """CSRF himoyasi: yozuv so'rovlari faqat o'z domenidan kelishi kerak.

    `Origin` sarlavhasi bo'lmasa (masalan, ba'zi mobil WebView yoki CLI)
    so'rovga ruxsat beriladi — cookie `SameSite=Lax` bilan himoyalangan.
    """
    origin = request.META.get("HTTP_ORIGIN")
    if not origin:
        return True
    origin = origin.strip().lower()
    parsed = urlparse(origin)
    if not parsed.netloc:
        return False
    host = request.get_host().lower()
    if parsed.netloc == host:
        return True
    # Ilova (APK) ichki WebView manzillari.
    if parsed.scheme in ("file", "capacitor", "ionic") and parsed.netloc in (
        "", "localhost"
    ):
        return True
    trusted = {
        "capacitor://localhost",
        "ionic://localhost",
        "http://localhost",
        "https://localhost",
    }
    trusted.update(
        o.strip().lower().rstrip("/")
        for o in os.environ.get("CSRF_TRUSTED_ORIGINS", "").split(",")
        if o.strip()
    )
    return origin in trusted


def require_auth(view_func):
    """Decorator: ensure user is authenticated."""
    @wraps(view_func)
    def wrapper(request, *args, **kwargs):
        if request.method in UNSAFE_METHODS and not origin_is_allowed(request):
            return JsonResponse(
                {"error": "Cross-origin so'rov rad etildi"}, status=403
            )
        if not request.user_obj:
            return JsonResponse({"error": "Not authenticated"}, status=401)
        return view_func(request, *args, **kwargs)
    return wrapper
 
 
def require_role(*roles):
    """Decorator factory: ensure user has one of the given roles."""
    def decorator(view_func):
        @wraps(view_func)
        def wrapper(request, *args, **kwargs):
            if not request.user_obj:
                return JsonResponse({"error": "Not authenticated"}, status=401)
            role = request.user_obj["role"]
            # Sayt egasi (owner) administratorning barcha imkoniyatlariga ega.
            if role not in roles and not (role == "owner" and "admin" in roles):
                return JsonResponse({"error": "Forbidden"}, status=403)
            return view_func(request, *args, **kwargs)
        return wrapper
    return decorator
 
 
def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt(10)).decode()
 
 
def verify_password(password: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode(), hashed.encode())
    except Exception:
        return False
 
 
def create_session(user_id: int) -> str:
    token = secrets.token_hex(32)
    expires_at = datetime.now(timezone.utc) + timedelta(days=SESSION_TTL_DAYS)
    with connection.cursor() as cursor:
        cursor.execute(
            "INSERT INTO sessions (token, user_id, expires_at) VALUES (%s, %s, %s)",
            [token, user_id, expires_at],
        )
    return token
 
 
def destroy_session(token: str):
    with connection.cursor() as cursor:
        cursor.execute("DELETE FROM sessions WHERE token = %s", [token])
 
 
def set_session_cookie(response, token: str, secure: bool = False):
    """Sessiya cookie'sini o'rnatadi.

    `secure` faqat HTTPS ulanishda True bo'ladi. Ilgari NODE_ENV=production
    bo'lganda har doim True edi — bu esa lokal Wi-Fi'dagi `http://IP:5000`
    orqali kirishda cookie saqlanmay, login ishlamasligiga olib kelardi.
    """
    response.set_cookie(
        SESSION_COOKIE,
        token,
        max_age=SESSION_TTL_DAYS * 24 * 3600,
        httponly=True,
        samesite="Lax",
        secure=secure,
        path="/",
    )
 
 
def clear_session_cookie(response):
    response.delete_cookie(SESSION_COOKIE, path="/")
 
 
def is_account_locked(user: dict) -> bool:
    locked = user.get("lockedUntil")
    if not locked:
        return False
    if locked.tzinfo is None:
        locked = locked.replace(tzinfo=timezone.utc)
    return locked > datetime.now(timezone.utc)
 
 
def record_failed_login(user: dict):
    attempts = user["failedLoginAttempts"] + 1
    locked_until = None
    if attempts >= MAX_FAILED_ATTEMPTS:
        locked_until = datetime.now(timezone.utc) + timedelta(minutes=LOCK_DURATION_MINUTES)
    with connection.cursor() as cursor:
        if locked_until:
            cursor.execute(
                "UPDATE users SET failed_login_attempts=%s, locked_until=%s WHERE id=%s",
                [attempts, locked_until, user["id"]],
            )
        else:
            cursor.execute(
                "UPDATE users SET failed_login_attempts=%s WHERE id=%s",
                [attempts, user["id"]],
            )
 
 
def reset_failed_logins(user_id: int):
    with connection.cursor() as cursor:
        cursor.execute(
            "UPDATE users SET failed_login_attempts=0, locked_until=NULL WHERE id=%s",
            [user_id],
        )
 
 
FIELD_LABELS = {
    "first_name": "ism", "last_name": "familiya", "phone": "telefon",
    "address": "manzil", "birth_date": "tug'ilgan sana", "group_id": "guruh",
    "parent_id": "ota-ona", "name": "nom", "teacher_id": "o'qituvchi",
    "subject_id": "fan", "start_date": "boshlanish sanasi",
    "end_date": "tugash sanasi", "start_time": "dars boshlanishi",
    "end_time": "dars tugashi", "schedule_days": "dars kunlari",
    "schedule_type": "dars turi", "active": "holat", "amount": "summa",
    "paid_amount": "to'langan summa", "status": "holat", "month": "oy",
    "paid_date": "to'lov sanasi", "username": "login", "password_hash": "parol",
}


def describe_fields(fields) -> str:
    """Audit yozuvida maydon nomlarini o'zbekcha ko'rsatish."""
    return ", ".join(FIELD_LABELS.get(f, f) for f in fields)


def log_action(request, action: str, details: str = None):
    user = request.user_obj
    user_id = user["id"] if user else None
    role = user["role"] if user else None
    ip = request.META.get("REMOTE_ADDR")
    ua = request.META.get("HTTP_USER_AGENT")
    with connection.cursor() as cursor:
        cursor.execute(
            """INSERT INTO audit_logs (user_id, role, action, details, ip_address, user_agent)
               VALUES (%s, %s, %s, %s, %s, %s)""",
            [user_id, role, action, details, ip, ua],
        )
 
 
def is_owner(request) -> bool:
    user = getattr(request, "user_obj", None) or {}
    return user.get("role") == "owner"


def center_scope(request):
    """Foydalanuvchi bog'langan markaz.

    `owner` va markazga bog'lanmagan eski administratorlar uchun `None`
    (ya'ni barcha markazlar bo'yicha to'liq ko'rish huquqi) qaytadi.
    Markaz administratori uchun esa uning `center_id` qiymati.
    """
    user = getattr(request, "user_obj", None) or {}
    if not user or user.get("role") == "owner":
        return None
    return user.get("centerId")


def scope_condition(request, expression, params, allow_unassigned=False):
    """Markaz administratori uchun WHERE sharti qo'shadi.

    `expression` - SQL ifoda (masalan "COALESCE(st.center_id, g.center_id)").
    Shart qo'shilsa `params` ga qiymat qo'shiladi.
    `allow_unassigned=True` bo'lsa markazga biriktirilmagan yozuvlar ham
    ko'rinadi (masalan, yangi qo'shilgan o'quvchilarni biriktirish uchun).
    """
    center_id = center_scope(request)
    if center_id is None:
        return None
    if allow_unassigned:
        params.extend([center_id, center_id])
        return f"({expression}=%s OR {expression} IS NULL)"
    params.append(center_id)
    return f"{expression}=%s"


def slugify(value, fallback="user"):
    value = re.sub(r"[^a-z0-9]+", "_", (value or "").lower()).strip("_")
    return value[:28] or fallback


def unique_username(cursor, base, exclude_user_id=None):
    """Barcha rollar bo'yicha takrorlanmaydigan login yaratadi."""
    base = slugify(base)
    candidate = base
    i = 1
    while True:
        if exclude_user_id:
            cursor.execute(
                "SELECT 1 FROM users WHERE LOWER(username)=LOWER(%s) AND id<>%s",
                [candidate, exclude_user_id],
            )
        else:
            cursor.execute(
                "SELECT 1 FROM users WHERE LOWER(username)=LOWER(%s)", [candidate]
            )
        if not cursor.fetchone():
            return candidate
        i += 1
        candidate = f"{base}{i}"


def generate_password(length=10):
    """O'qish oson, ishonchli tasodifiy parol."""
    alphabet = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    return "".join(secrets.choice(alphabet) for _ in range(length))


def profile_id_for(user_id: int, role: str):
    with connection.cursor() as cursor:
        if role == "teacher":
            cursor.execute("SELECT id FROM teachers WHERE user_id=%s", [user_id])
        elif role == "student":
            cursor.execute("SELECT id FROM students WHERE user_id=%s", [user_id])
        elif role == "parent":
            cursor.execute("SELECT id FROM parents WHERE user_id=%s", [user_id])
        else:
            return None
        row = cursor.fetchone()
        return row[0] if row else None
 
 
class BadQueryParam(Exception):
    """Raised when a query-string param is present but not a valid integer."""
    def __init__(self, param_name):
        self.param_name = param_name
        super().__init__(f"{param_name} noto'g'ri qiymat")
 
 
def get_int_param(request, key):
    """Read an integer query param safely.
 
    Returns None if the param is absent or empty (falsy filter — caller skips it).
    Raises BadQueryParam if the param is present but not a valid integer
    (e.g. 'undefined', 'null', 'NaN' sent by a stale/broken frontend value),
    so callers can return a clean 400 instead of crashing with an uncaught
    ValueError -> 500.
    """
    val = request.GET.get(key)
    if not val:
        return None
    try:
        return int(val)
    except (TypeError, ValueError):
        raise BadQueryParam(key)
 
 
def fetchall_dict(cursor):
    cols = [c[0] for c in cursor.description]
    return [dict(zip(cols, row)) for row in cursor.fetchall()]
 
 
def fetchone_dict(cursor):
    cols = [c[0] for c in cursor.description]
    row = cursor.fetchone()
    return dict(zip(cols, row)) if row else None
 
 
def serialize(obj):
    """Convert non-JSON-serializable types."""
    if isinstance(obj, datetime):
        return obj.isoformat()
    if hasattr(obj, '__iter__') and not isinstance(obj, (str, bytes, dict)):
        return list(obj)
    raise TypeError(f"Not serializable: {type(obj)}")
 
 
import json
 
 
class DjangoJSONEncoder(json.JSONEncoder):
    def default(self, obj):
        if isinstance(obj, (datetime, date)):
            return obj.isoformat()
        return super().default(obj)
 
 
def json_response(data, status=200):
    return JsonResponse(data, status=status, safe=False, encoder=DjangoJSONEncoder)