import os
import secrets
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
 
 
def require_auth(view_func):
    """Decorator: ensure user is authenticated."""
    @wraps(view_func)
    def wrapper(request, *args, **kwargs):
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
 
 
def set_session_cookie(response, token: str):
    response.set_cookie(
        SESSION_COOKIE,
        token,
        max_age=SESSION_TTL_DAYS * 24 * 3600,
        httponly=True,
        samesite="Lax",
        secure=(os.environ.get("NODE_ENV") == "production"),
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