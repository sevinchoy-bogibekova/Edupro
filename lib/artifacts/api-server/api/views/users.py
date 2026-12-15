import json
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from django.db import connection
from api.utils import require_auth, require_role, hash_password, fetchall_dict, json_response, log_action


def require_admin_role(view_func):
    def wrapper(request, *args, **kwargs):
        if not request.user_obj:
            return json_response({"error": "Not authenticated"}, 401)
        if request.user_obj["role"] not in ("admin", "owner"):
            return json_response({"error": "Ruxsat etilmagan"}, 403)
        return view_func(request, *args, **kwargs)
    wrapper.__name__ = view_func.__name__
    return wrapper


@csrf_exempt
@require_http_methods(["GET"])
@require_auth
@require_admin_role
def list_users(request):
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT id, username, role, first_name, last_name, phone, last_login, is_active
               FROM users ORDER BY role, last_name"""
        )
        rows = fetchall_dict(cursor)
    return json_response([
        {
            "id": r["id"], "username": r["username"], "role": r["role"],
            "firstName": r["first_name"], "lastName": r["last_name"],
            "phone": r["phone"], "lastLogin": r["last_login"], "isActive": r["is_active"],
        }
        for r in rows
    ])


@csrf_exempt
@require_http_methods(["POST"])
@require_auth
@require_admin_role
def create_user(request):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)

    required = ["username", "password", "firstName", "lastName", "role"]
    if any(not body.get(field) for field in required):
        return json_response({"error": "Ism, familiya, login, parol va rol majburiy"}, 400)
    if body["role"] not in ("receptionist", "admin", "teacher", "parent", "student"):
        return json_response({"error": "Noto'g'ri rol"}, 400)
    if len(body["password"]) < 6:
        return json_response({"error": "Parol kamida 6 belgidan iborat bo'lishi kerak"}, 400)

    try:
        with connection.cursor() as cursor:
            cursor.execute(
                """INSERT INTO users (username, password_hash, role, first_name, last_name, phone)
                   VALUES (%s,%s,%s,%s,%s,%s) RETURNING id, username, role, first_name, last_name, phone, last_login, is_active""",
                [body["username"].strip(), hash_password(body["password"]), body["role"],
                 body["firstName"].strip(), body["lastName"].strip(), body.get("phone")],
            )
            row = cursor.fetchone()
    except Exception as e:
        if "duplicate key" in str(e).lower() or "unique" in str(e).lower():
            return json_response({"error": "Bu login band, boshqasini tanlang"}, 409)
        return json_response({"error": f"Foydalanuvchi yaratilmadi: {str(e)}"}, 400)

    log_action(
        request, "create_user",
        f"{row[3]} {row[4]} — {row[1]} ({row[2]})",
    )

    return json_response({
        "id": row[0], "username": row[1], "role": row[2],
        "firstName": row[3], "lastName": row[4], "phone": row[5],
        "lastLogin": row[6], "isActive": row[7],
    }, 201)


@csrf_exempt
@require_http_methods(["PATCH"])
@require_auth
@require_admin_role
def reset_password(request, pk):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)

    new_password = body.get("newPassword", "")
    if len(new_password) < 6:
        return json_response({"error": "Parol kamida 6 belgidan iborat bo'lishi kerak"}, 400)

    with connection.cursor() as cursor:
        cursor.execute("SELECT first_name, last_name, username FROM users WHERE id=%s", [pk])
        target = cursor.fetchone()
        if not target:
            return json_response({"error": "Foydalanuvchi topilmadi"}, 404)

    pw_hash = hash_password(new_password)
    with connection.cursor() as cursor:
        cursor.execute("UPDATE users SET password_hash=%s WHERE id=%s", [pw_hash, pk])

    log_action(request, "reset_password",
               f"{target[0]} {target[1]} ({target[2]}) paroli yangilandi")

    return json_response({"ok": True, "message": "Parol muvaffaqiyatli yangilandi"})


@csrf_exempt
@require_http_methods(["PATCH"])
@require_auth
@require_admin_role
def update_username(request, pk):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)

    username = body.get("username", "").strip()
    if len(username) < 3:
        return json_response({"error": "Login kamida 3 belgidan iborat bo'lishi kerak"}, 400)

    with connection.cursor() as cursor:
        cursor.execute("SELECT username FROM users WHERE id=%s", [pk])
        old = cursor.fetchone()
        if not old:
            return json_response({"error": "Foydalanuvchi topilmadi"}, 404)
        cursor.execute("SELECT id FROM users WHERE username=%s AND id!=%s", [username, pk])
        if cursor.fetchone():
            return json_response({"error": "Bu login band, boshqasini tanlang"}, 409)
        cursor.execute("UPDATE users SET username=%s WHERE id=%s", [username, pk])

    log_action(request, "update_username", f"{old[0]} → {username}")

    return json_response({"ok": True, "message": "Login muvaffaqiyatli yangilandi", "username": username})
