import json
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from django.db import connection
from api.utils import (
    require_auth, require_role, hash_password, fetchall_dict, json_response,
    log_action, center_scope, unique_username, generate_password, slugify,
)

ALLOWED_ROLES = ("receptionist", "admin", "teacher", "parent", "student")


def require_admin_role(view_func):
    def wrapper(request, *args, **kwargs):
        if not request.user_obj:
            return json_response({"error": "Not authenticated"}, 401)
        if request.user_obj["role"] not in ("admin", "owner"):
            return json_response({"error": "Ruxsat etilmagan"}, 403)
        return view_func(request, *args, **kwargs)
    wrapper.__name__ = view_func.__name__
    return wrapper


def _is_owner(request):
    return (request.user_obj or {}).get("role") == "owner"


def _load_target(cursor, user_id):
    cursor.execute(
        """SELECT u.id, u.username, u.role, u.first_name, u.last_name,
                  u.center_id, c.name, u.is_active
           FROM users u LEFT JOIN centers c ON c.id=u.center_id
           WHERE u.id=%s""",
        [user_id],
    )
    return cursor.fetchone()


def _can_manage(request, target):
    """Owner hamma hisobni, markaz administratori faqat o'z markazini."""
    if target is None:
        return False
    if _is_owner(request):
        return True
    if target[2] == "owner":
        return False
    scope = center_scope(request)
    return scope is None or target[5] == scope


@csrf_exempt
@require_http_methods(["GET"])
@require_auth
@require_admin_role
def list_users(request):
    conditions = []
    params = []
    if not _is_owner(request):
        # Sayt egasi hisobi markaz administratorlariga ko'rinmaydi.
        conditions.append("u.role <> 'owner'")
    scope = center_scope(request)
    if scope is not None:
        conditions.append("u.center_id=%s")
        params.append(scope)

    where = (" WHERE " + " AND ".join(conditions)) if conditions else ""
    with connection.cursor() as cursor:
        cursor.execute(
            f"""SELECT u.id, u.username, u.role, u.first_name, u.last_name,
                       u.phone, u.last_login, u.is_active, u.center_id, c.name
                FROM users u
                LEFT JOIN centers c ON c.id=u.center_id
                {where}
                ORDER BY u.role, u.last_name""",
            params,
        )
        rows = fetchall_dict(cursor)
    return json_response([
        {
            "id": r["id"], "username": r["username"], "role": r["role"],
            "firstName": r["first_name"] or "", "lastName": r["last_name"] or "",
            "phone": r["phone"], "lastLogin": r["last_login"],
            "isActive": r["is_active"], "centerId": r["center_id"],
            "centerName": r["name"],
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

    required = ["firstName", "lastName", "role"]
    if any(not body.get(field) for field in required):
        return json_response({"error": "Ism, familiya va rol majburiy"}, 400)
    if body["role"] not in ALLOWED_ROLES:
        return json_response({"error": "Noto'g'ri rol"}, 400)

    scope = center_scope(request)
    if scope is not None:
        center_id = scope
    else:
        center_id = body.get("centerId")
        if center_id in ("", None):
            center_id = None
        else:
            try:
                center_id = int(center_id)
            except (TypeError, ValueError):
                return json_response({"error": "centerId noto'g'ri"}, 400)

    # Sayt egasi markaz administratorini faqat markazga bog'lab yaratadi —
    # aks holda u barcha markazlar ma'lumotini ko'radigan eski turdagi
    # "global" administrator bo'lib qoladi.
    if _is_owner(request) and body["role"] == "admin" and center_id is None:
        return json_response({"error": "Administrator uchun markazni tanlang"}, 400)

    password = body.get("password") or ""
    generated = False
    if not password:
        password = generate_password()
        generated = True
    if len(password) < 8:
        return json_response({"error": "Parol kamida 8 belgidan iborat bo'lishi kerak"}, 400)

    try:
        with connection.cursor() as cursor:
            username = (body.get("username") or "").strip().lower()
            if username:
                cursor.execute(
                    "SELECT 1 FROM users WHERE LOWER(username)=LOWER(%s)", [username]
                )
                if cursor.fetchone():
                    return json_response({"error": "Bu login band, boshqasini tanlang"}, 409)
            else:
                center_part = ""
                if center_id:
                    cursor.execute("SELECT name FROM centers WHERE id=%s", [center_id])
                    crow = cursor.fetchone()
                    if crow:
                        center_part = slugify(crow[0])
                base = "_".join(
                    part for part in (
                        center_part, body["role"], slugify(body["firstName"]),
                        slugify(body["lastName"]),
                    ) if part
                )
                username = unique_username(cursor, base)

            cursor.execute(
                """INSERT INTO users
                       (username, password_hash, role, first_name, last_name,
                        phone, center_id)
                   VALUES (%s,%s,%s,%s,%s,%s,%s)
                   RETURNING id, username, role, first_name, last_name,
                             phone, last_login, is_active, center_id""",
                [
                    username, hash_password(password), body["role"],
                    body["firstName"].strip(), body["lastName"].strip(),
                    body.get("phone") or None, center_id,
                ],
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

    payload = {
        "id": row[0], "username": row[1], "role": row[2],
        "firstName": row[3], "lastName": row[4], "phone": row[5],
        "lastLogin": row[6], "isActive": row[7], "centerId": row[8],
    }
    if generated:
        payload["generatedPassword"] = password
    return json_response(payload, 201)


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
    if len(new_password) < 8:
        return json_response({"error": "Parol kamida 8 belgidan iborat bo'lishi kerak"}, 400)

    with connection.cursor() as cursor:
        target = _load_target(cursor, pk)
        if not target:
            return json_response({"error": "Foydalanuvchi topilmadi"}, 404)
        if not _can_manage(request, target):
            return json_response({"error": "Bu hisobni o'zgartirishga ruxsat yo'q"}, 403)

    pw_hash = hash_password(new_password)
    with connection.cursor() as cursor:
        cursor.execute("UPDATE users SET password_hash=%s WHERE id=%s", [pw_hash, pk])

    log_action(request, "reset_password",
               f"{target[3]} {target[4]} ({target[1]}) paroli yangilandi")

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

    username = (body.get("username", "") or "").strip().lower()
    if len(username) < 3:
        return json_response({"error": "Login kamida 3 belgidan iborat bo'lishi kerak"}, 400)

    with connection.cursor() as cursor:
        target = _load_target(cursor, pk)
        if not target:
            return json_response({"error": "Foydalanuvchi topilmadi"}, 404)
        if not _can_manage(request, target):
            return json_response({"error": "Bu hisobni o'zgartirishga ruxsat yo'q"}, 403)
        cursor.execute(
            "SELECT id FROM users WHERE LOWER(username)=LOWER(%s) AND id<>%s",
            [username, pk],
        )
        if cursor.fetchone():
            return json_response({"error": "Bu login band, boshqasini tanlang"}, 409)
        cursor.execute("UPDATE users SET username=%s WHERE id=%s", [username, pk])

    log_action(request, "update_username", f"{target[1]} → {username}")

    return json_response({"ok": True, "message": "Login muvaffaqiyatli yangilandi", "username": username})


@csrf_exempt
@require_http_methods(["PATCH"])
@require_auth
@require_admin_role
def update_user_center(request, pk):
    """Sayt egasi hisobni boshqa markazga o'tkazadi."""
    if not _is_owner(request):
        return json_response({"error": "Ruxsat etilmagan"}, 403)

    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)

    center_id = body.get("centerId")
    if center_id in ("", None):
        center_id = None
    else:
        try:
            center_id = int(center_id)
        except (TypeError, ValueError):
            return json_response({"error": "centerId noto'g'ri"}, 400)
        with connection.cursor() as cursor:
            cursor.execute("SELECT name FROM centers WHERE id=%s", [center_id])
            row = cursor.fetchone()
        if not row:
            return json_response({"error": "Markaz topilmadi"}, 404)
        center_name = row[0]

    with connection.cursor() as cursor:
        target = _load_target(cursor, pk)
        if not target:
            return json_response({"error": "Foydalanuvchi topilmadi"}, 404)
        if target[2] == "owner":
            return json_response({"error": "Sayt egasi hisobini ko'chirib bo'lmaydi"}, 400)
        cursor.execute(
            "UPDATE users SET center_id=%s WHERE id=%s", [center_id, pk]
        )

    label = f"{target[3]} {target[4]}".strip() or target[1]
    where = center_name if center_id else "markazsiz"
    log_action(request, "update_user_center", f"{label} → {where}")
    return json_response({"ok": True, "centerId": center_id})


@csrf_exempt
@require_http_methods(["PATCH"])
@require_auth
@require_admin_role
def set_user_active(request, pk):
    """Hisobni bloklash yoki blokdan chiqarish (owner — hamma, admin — o'z markazi).

    Bloklanganda barcha sessiyalar darhol o'chiriladi — foydalanuvchi
    qurilmalaridan chiqarib yuboriladi.
    """
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)

    is_active = body.get("isActive")
    if not isinstance(is_active, bool):
        return json_response({"error": "isActive true/false bo'lishi kerak"}, 400)

    with connection.cursor() as cursor:
        target = _load_target(cursor, pk)
        if not target:
            return json_response({"error": "Foydalanuvchi topilmadi"}, 404)
        if target[2] == "owner":
            return json_response({"error": "Sayt egasi hisobini bloklab bo'lmaydi"}, 400)
        if not _can_manage(request, target):
            return json_response({"error": "Ruxsat etilmagan"}, 403)
        if target[0] == (request.user_obj or {}).get("id"):
            return json_response({"error": "O'z hisobingizni bloklay olmaysiz"}, 400)

        cursor.execute("UPDATE users SET is_active=%s WHERE id=%s", [is_active, pk])
        if not is_active:
            cursor.execute("DELETE FROM sessions WHERE user_id=%s", [pk])
        else:
            # Blokdan chiqarilganda eski urinishlar hisobini ham tozalaymiz.
            cursor.execute(
                "UPDATE users SET failed_login_attempts=0, locked_until=NULL WHERE id=%s",
                [pk],
            )

    label = f"{target[3]} {target[4]}".strip() or target[1]
    log_action(
        request,
        "unblock_user" if is_active else "block_user",
        f"{label} ({target[1]})",
    )
    return json_response({"ok": True, "isActive": is_active})


@csrf_exempt
@require_http_methods(["POST"])
@require_auth
@require_admin_role
def logout_user_sessions(request, pk):
    """Foydalanuvchini barcha qurilmalardan chiqaradi (hisobni bloklamaydi)."""
    with connection.cursor() as cursor:
        target = _load_target(cursor, pk)
        if not target:
            return json_response({"error": "Foydalanuvchi topilmadi"}, 404)
        if target[2] == "owner":
            return json_response({"error": "Sayt egasi sessiyalarini o'chirib bo'lmaydi"}, 400)
        if not _can_manage(request, target):
            return json_response({"error": "Ruxsat etilmagan"}, 403)
        if target[0] == (request.user_obj or {}).get("id"):
            return json_response({"error": "O'zingizni bu usulda chiqara olmaysiz"}, 400)
        cursor.execute("DELETE FROM sessions WHERE user_id=%s", [pk])
        removed = cursor.rowcount

    label = f"{target[3]} {target[4]}".strip() or target[1]
    log_action(request, "force_logout", f"{label} ({target[1]}) — {removed} sessiya")
    return json_response({"ok": True, "removedSessions": removed})
