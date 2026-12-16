import json
from django.views.decorators.http import require_http_methods
from django.views.decorators.csrf import csrf_exempt
from django.db import connection
from django.http import HttpResponse

from api.utils import (
    require_auth, hash_password, verify_password,
    create_session, set_session_cookie, clear_session_cookie,
    destroy_session, is_account_locked, record_failed_login,
    reset_failed_logins, log_action, profile_id_for, json_response,
    origin_is_allowed,
)


def user_to_response(user: dict, profile_id=None):
    return {
        "id": user["id"],
        "username": user["username"],
        "role": user["role"],
        "firstName": user["firstName"],
        "lastName": user["lastName"],
        "phone": user["phone"],
        "photoUrl": user["photoUrl"],
        "profileId": profile_id,
        "centerId": user.get("centerId"),
    }


@csrf_exempt
@require_http_methods(["POST"])
def login(request):
    if not origin_is_allowed(request):
        return json_response({"error": "Cross-origin so'rov rad etildi"}, 403)

    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)

    username = body.get("username", "").strip()
    password = body.get("password", "")
    if not username or not password:
        return json_response({"error": "username va password majburiy"}, 400)

    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT id, username, password_hash, role, first_name, last_name,
                      phone, email, photo_url, is_active, failed_login_attempts,
                      locked_until, last_login, center_id
               FROM users WHERE username=%s""",
            [username],
        )
        row = cursor.fetchone()

    if not row:
        request.user_obj = None
        log_action(request, "failed_login", f"Noma'lum login: {username}")
        return json_response({"error": "Foydalanuvchi nomi yoki parol noto'g'ri"}, 401)

    cols = ["id", "username", "password_hash", "role", "firstName", "lastName",
            "phone", "email", "photoUrl", "isActive", "failedLoginAttempts",
            "lockedUntil", "lastLogin", "centerId"]
    user = dict(zip(cols, row))

    if user["isActive"] is False:
        return json_response({"error": "Hisob bloklangan. Administratorga murojaat qiling."}, 403)

    if is_account_locked(user):
        return json_response({"error": "Hisob vaqtincha bloklangan. Keyinroq urinib ko'ring."}, 423)

    if not verify_password(password, user["password_hash"]):
        record_failed_login(user)
        request.user_obj = user
        log_action(request, "failed_login", f"Noto'g'ri parol: {username}")
        return json_response({"error": "Foydalanuvchi nomi yoki parol noto'g'ri"}, 401)

    reset_failed_logins(user["id"])
    with connection.cursor() as cursor:
        cursor.execute("UPDATE users SET last_login=NOW() WHERE id=%s", [user["id"]])

    token = create_session(user["id"])
    request.user_obj = user
    log_action(request, "login")

    profile_id = profile_id_for(user["id"], user["role"])
    resp = json_response(user_to_response(user, profile_id))
    set_session_cookie(resp, token, secure=request.is_secure())
    return resp


@csrf_exempt
@require_http_methods(["POST"])
def logout(request):
    token = request.COOKIES.get("eduPro_session")
    if token:
        with connection.cursor() as cursor:
            cursor.execute("SELECT user_id FROM sessions WHERE token=%s", [token])
            row = cursor.fetchone()
        if row:
            with connection.cursor() as cursor:
                cursor.execute(
                    "SELECT id, role, first_name, last_name FROM users WHERE id=%s",
                    [row[0]],
                )
                u = cursor.fetchone()
            if u:
                request.user_obj = {"id": u[0], "role": u[1],
                                    "firstName": u[2], "lastName": u[3]}
                log_action(request, "logout", f"{u[2]} {u[3]} tizimdan chiqdi")
        destroy_session(token)
    resp = HttpResponse(status=204)
    clear_session_cookie(resp)
    return resp


@csrf_exempt
@require_http_methods(["GET"])
@require_auth
def me(request):
    user = request.user_obj
    profile_id = profile_id_for(user["id"], user["role"])
    return json_response(user_to_response(user, profile_id))


@csrf_exempt
@require_http_methods(["PATCH"])
@require_auth
def update_profile(request):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)

    allowed = ["first_name", "last_name", "phone", "email", "photo_url"]
    mapping = {
        "firstName": "first_name",
        "lastName": "last_name",
        "phone": "phone",
        "email": "email",
        "photoUrl": "photo_url",
    }
    updates = {}
    for key, col in mapping.items():
        if key in body:
            updates[col] = body[key]

    if not updates:
        return json_response({"error": "No fields to update"}, 400)

    set_clause = ", ".join(f"{col}=%s" for col in updates)
    values = list(updates.values()) + [request.user_obj["id"]]
    with connection.cursor() as cursor:
        cursor.execute(f"UPDATE users SET {set_clause} WHERE id=%s", values)
        cursor.execute(
            """SELECT id, username, role, first_name, last_name, phone, photo_url
               FROM users WHERE id=%s""",
            [request.user_obj["id"]],
        )
        row = cursor.fetchone()

    user = {
        "id": row[0], "username": row[1], "role": row[2],
        "firstName": row[3], "lastName": row[4],
        "phone": row[5], "photoUrl": row[6],
    }
    log_action(request, "update_profile")
    profile_id = profile_id_for(user["id"], user["role"])
    return json_response({**user, "profileId": profile_id})


@csrf_exempt
@require_http_methods(["PATCH"])
@require_auth
def change_password(request):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)

    current = body.get("currentPassword", "")
    new_pass = body.get("newPassword", "")
    if not current or not new_pass:
        return json_response({"error": "Barcha maydonlar majburiy"}, 400)
    if len(new_pass) < 8:
        return json_response({"error": "Yangi parol kamida 8 belgidan iborat bo'lishi kerak"}, 400)

    if not verify_password(current, request.user_obj["password_hash"]):
        return json_response({"error": "Joriy parol noto'g'ri"}, 400)

    pw_hash = hash_password(new_pass)
    with connection.cursor() as cursor:
        cursor.execute(
            "UPDATE users SET password_hash=%s WHERE id=%s",
            [pw_hash, request.user_obj["id"]],
        )
    log_action(request, "change_password")
    return HttpResponse(status=204)
