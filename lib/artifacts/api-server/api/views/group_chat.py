import json
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from django.db import connection
from django.http import HttpResponse
from api.utils import require_auth, require_role, json_response, center_scope, log_action


def _is_admin_role(user) -> bool:
    """Sayt egasi ham administrator huquqlariga ega."""
    return (user or {}).get("role") in ("admin", "owner")


def _chat_center_row(chat_id):
    """(chat_id, center_id) yoki None (chat topilmadi)."""
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT gc.id, g.center_id
               FROM group_chats gc
               LEFT JOIN groups g ON g.id = gc.group_id
               WHERE gc.id=%s""",
            [chat_id],
        )
        row = cursor.fetchone()
    return row


def _chat_access(request, chat_id):
    """Admin/owner uchun chat ruxsati.

    Qaytaradi: None — chat yo'q, False — ruxsat yo'q, aks holda (id, center_id).
    Admin faqat o'z markazining chatlarini boshqaradi; owner — hammasini.
    """
    row = _chat_center_row(chat_id)
    if row is None:
        return None
    user = request.user_obj or {}
    if user.get("role") == "owner":
        return row
    scope = center_scope(request)
    if scope is not None and row[1] != scope:
        return False
    return row


# ── HELPER ──────────────────────────────────────────────────────

def _ensure_group_chat(group_id: int) -> int:
    """Ensure a group chat exists. Creates one if missing, adds teacher + all students."""
    with connection.cursor() as cursor:
        cursor.execute("SELECT id FROM group_chats WHERE group_id=%s", [group_id])
        row = cursor.fetchone()
    if row:
        return row[0]

    # Get group name
    with connection.cursor() as cursor:
        cursor.execute("SELECT name FROM groups WHERE id=%s", [group_id])
        g = cursor.fetchone()
    group_name = g[0] if g else f"Guruh {group_id}"

    # Create chat
    with connection.cursor() as cursor:
        cursor.execute(
            "INSERT INTO group_chats (group_id, name) VALUES (%s, %s) RETURNING id",
            [group_id, f"{group_name} — Guruh chati"],
        )
        chat_id = cursor.fetchone()[0]

    # Add teacher
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT u.id FROM users u
               JOIN teachers t ON t.user_id=u.id
               JOIN groups g ON g.teacher_id=t.id
               WHERE g.id=%s""",
            [group_id],
        )
        teacher_row = cursor.fetchone()
    if teacher_row:
        with connection.cursor() as cursor:
            cursor.execute(
                "INSERT INTO chat_members (chat_id, user_id, role) VALUES (%s,%s,'teacher') ON CONFLICT DO NOTHING",
                [chat_id, teacher_row[0]],
            )

    # Add all students in the group
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT u.id FROM users u JOIN students s ON s.user_id=u.id WHERE s.group_id=%s",
            [group_id],
        )
        student_ids = [r[0] for r in cursor.fetchall()]
    for sid in student_ids:
        with connection.cursor() as cursor:
            cursor.execute(
                "INSERT INTO chat_members (chat_id, user_id, role) VALUES (%s,%s,'member') ON CONFLICT DO NOTHING",
                [chat_id, sid],
            )

    return chat_id


def _ensure_user_in_group_chat(group_id: int, user_id: int, role: str = "member"):
    """Ensure a user is in the group chat (used when new student/teacher is added)."""
    chat_id = _ensure_group_chat(group_id)
    with connection.cursor() as cursor:
        cursor.execute(
            "INSERT INTO chat_members (chat_id, user_id, role) VALUES (%s,%s,%s) ON CONFLICT DO NOTHING",
            [chat_id, user_id, role],
        )


# ── LIST GROUP CHATS ─────────────────────────────────────────────

@csrf_exempt
@require_http_methods(["GET"])
@require_auth
def list_group_chats(request):
    user = request.user_obj
    user_id = user["id"]
    role = user["role"]

    if role in ("admin", "owner"):
        # Owner barcha markazlar chatlarini, admin faqat o'z markazini ko'radi.
        conditions = []
        params = []
        if role == "owner":
            center_raw = request.GET.get("centerId")
            if center_raw:
                try:
                    params.append(int(center_raw))
                    conditions.append("g.center_id=%s")
                except (TypeError, ValueError):
                    pass
        else:
            scope = center_scope(request)
            if scope is not None:
                conditions.append("g.center_id=%s")
                params.append(scope)
        where = (" WHERE " + " AND ".join(conditions)) if conditions else ""
        with connection.cursor() as cursor:
            cursor.execute(
                f"""SELECT gc.id, gc.name, gc.group_id, g.name as group_name, gc.zoom_url, gc.created_at,
                           g.center_id, c.name as center_name
                    FROM group_chats gc
                    JOIN groups g ON g.id=gc.group_id
                    LEFT JOIN centers c ON c.id=g.center_id
                    {where}
                    ORDER BY gc.created_at""",
                params,
            )
            chats = cursor.fetchall()
    elif role == "teacher":
        # Ensure chats exist for all teacher's groups
        with connection.cursor() as cursor:
            cursor.execute(
                "SELECT g.id FROM groups g JOIN teachers t ON t.id=g.teacher_id WHERE t.user_id=%s",
                [user_id],
            )
            group_ids = [r[0] for r in cursor.fetchall()]
        for gid in group_ids:
            _ensure_group_chat(gid)
        # Return chats where teacher is a member
        with connection.cursor() as cursor:
            cursor.execute(
                """SELECT DISTINCT gc.id, gc.name, gc.group_id, g.name, gc.zoom_url, gc.created_at
                   FROM group_chats gc
                   JOIN groups g ON g.id=gc.group_id
                   JOIN chat_members cm ON cm.chat_id=gc.id
                   WHERE cm.user_id=%s ORDER BY gc.created_at""",
                [user_id],
            )
            chats = cursor.fetchall()
    elif role == "student":
        # Ensure chat for student's group
        with connection.cursor() as cursor:
            cursor.execute("SELECT group_id FROM students WHERE user_id=%s", [user_id])
            sr = cursor.fetchone()
        if sr and sr[0]:
            _ensure_group_chat(sr[0])
            _ensure_user_in_group_chat(sr[0], user_id, "member")
        with connection.cursor() as cursor:
            cursor.execute(
                """SELECT DISTINCT gc.id, gc.name, gc.group_id, g.name, gc.zoom_url, gc.created_at
                   FROM group_chats gc
                   JOIN groups g ON g.id=gc.group_id
                   JOIN chat_members cm ON cm.chat_id=gc.id
                   WHERE cm.user_id=%s ORDER BY gc.created_at""",
                [user_id],
            )
            chats = cursor.fetchall()
    else:
        return json_response([])

    result = []
    for c in chats:
        with connection.cursor() as cursor:
            cursor.execute("SELECT COUNT(*) FROM chat_members WHERE chat_id=%s", [c[0]])
            member_count = cursor.fetchone()[0]
            cursor.execute(
                """SELECT m.content, m.media_type, u.first_name, m.created_at
                   FROM chat_messages m JOIN users u ON u.id=m.from_user_id
                   WHERE m.chat_id=%s ORDER BY m.created_at DESC LIMIT 1""",
                [c[0]],
            )
            lm = cursor.fetchone()
        entry = {
            "id": c[0], "name": c[1], "groupId": c[2], "groupName": c[3],
            "zoomUrl": c[4], "memberCount": member_count,
            "lastMessage": lm[0] or ("📎 Media" if lm and lm[1] else None) if lm else None,
            "lastMessageAt": lm[3] if lm else None,
        }
        if len(c) > 6:
            entry["centerId"] = c[6]
            entry["centerName"] = c[7]
        result.append(entry)
    return json_response(result)


# ── GET CHAT MESSAGES ────────────────────────────────────────────

@csrf_exempt
@require_http_methods(["GET"])
@require_auth
def get_group_chat(request, chat_id):
    user = request.user_obj
    user_id = user["id"]
    role = user["role"]

    # Check access
    if _is_admin_role(user):
        access = _chat_access(request, chat_id)
        if access is None:
            return json_response({"error": "Chat topilmadi"}, 404)
        if access is False:
            return json_response({"error": "Ruxsat yo'q"}, 403)
    else:
        with connection.cursor() as cursor:
            cursor.execute(
                "SELECT id FROM chat_members WHERE chat_id=%s AND user_id=%s",
                [chat_id, user_id],
            )
            if not cursor.fetchone():
                return json_response({"error": "Ruxsat yo'q"}, 403)

    # Chat info
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT id, name, group_id, zoom_url FROM group_chats WHERE id=%s", [chat_id]
        )
        chat = cursor.fetchone()
    if not chat:
        return json_response({"error": "Chat topilmadi"}, 404)

    # Messages (last 200, oldest first)
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT m.id, m.from_user_id, u.first_name, u.last_name, u.photo_url, u.role,
                      m.content, m.media_url, m.media_type, m.created_at
               FROM chat_messages m
               JOIN users u ON u.id=m.from_user_id
               WHERE m.chat_id=%s ORDER BY m.created_at DESC LIMIT 200""",
            [chat_id],
        )
        msgs = cursor.fetchall()

    # Members
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT u.id, u.first_name, u.last_name, u.photo_url, u.role, cm.role as chat_role
               FROM users u JOIN chat_members cm ON cm.user_id=u.id
               WHERE cm.chat_id=%s ORDER BY u.role, u.first_name""",
            [chat_id],
        )
        members = cursor.fetchall()

    return json_response({
        "id": chat[0], "name": chat[1], "groupId": chat[2], "zoomUrl": chat[3],
        "messages": [
            {
                "id": m[0], "fromUserId": m[1],
                "senderName": f"{m[2]} {m[3]}", "senderPhoto": m[4],
                "senderRole": m[5],
                "content": m[6], "mediaUrl": m[7], "mediaType": m[8],
                "createdAt": m[9],
            }
            for m in reversed(msgs)
        ],
        "members": [
            {"id": m[0], "firstName": m[1], "lastName": m[2], "photoUrl": m[3],
             "role": m[4], "chatRole": m[5]}
            for m in members
        ],
        "currentUserId": user_id,
    })


# ── SEND MESSAGE ─────────────────────────────────────────────────

@csrf_exempt
@require_http_methods(["POST"])
@require_auth
def send_group_message(request, chat_id):
    user = request.user_obj
    user_id = user["id"]
    role = user["role"]

    if _is_admin_role(user):
        access = _chat_access(request, chat_id)
        if access is None:
            return json_response({"error": "Chat topilmadi"}, 404)
        if access is False:
            return json_response({"error": "Ruxsat yo'q"}, 403)
    else:
        with connection.cursor() as cursor:
            cursor.execute(
                "SELECT id FROM chat_members WHERE chat_id=%s AND user_id=%s",
                [chat_id, user_id],
            )
            if not cursor.fetchone():
                return json_response({"error": "Ruxsat yo'q"}, 403)

    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)

    content = (body.get("content") or "").strip() or None
    media_url = body.get("mediaUrl") or None
    media_type = body.get("mediaType") or None  # "image", "video"

    if not content and not media_url:
        return json_response({"error": "Xabar yoki media kerak"}, 400)

    with connection.cursor() as cursor:
        cursor.execute(
            """INSERT INTO chat_messages (chat_id, from_user_id, content, media_url, media_type)
               VALUES (%s,%s,%s,%s,%s)
               RETURNING id, from_user_id, content, media_url, media_type, created_at""",
            [chat_id, user_id, content, media_url, media_type],
        )
        r = cursor.fetchone()

    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT first_name, last_name, photo_url FROM users WHERE id=%s", [user_id]
        )
        u = cursor.fetchone()

    return json_response({
        "id": r[0], "fromUserId": r[1],
        "senderName": f"{u[0]} {u[1]}" if u else str(user_id),
        "senderPhoto": u[2] if u else None,
        "senderRole": role,
        "content": r[2], "mediaUrl": r[3], "mediaType": r[4], "createdAt": r[5],
    }, 201)


# ── DELETE MESSAGE (Admin) ────────────────────────────────────────

@csrf_exempt
@require_http_methods(["DELETE"])
@require_auth
@require_role("admin")
def delete_group_message(request, msg_id):
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT m.id, m.content, g.center_id
               FROM chat_messages m
               JOIN group_chats gc ON gc.id = m.chat_id
               LEFT JOIN groups g ON g.id = gc.group_id
               WHERE m.id=%s""",
            [msg_id],
        )
        msg = cursor.fetchone()
    if not msg:
        return json_response({"error": "Xabar topilmadi"}, 404)

    user = request.user_obj or {}
    if user.get("role") != "owner":
        scope = center_scope(request)
        if scope is not None and msg[2] != scope:
            return json_response({"error": "Ruxsat yo'q"}, 403)

    with connection.cursor() as cursor:
        cursor.execute("DELETE FROM chat_messages WHERE id=%s", [msg_id])

    preview = (msg[1] or "").strip()[:60]
    log_action(
        request,
        "delete_chat_message",
        f"#{msg_id}: {preview}" if preview else f"#{msg_id} (media)",
    )
    return HttpResponse(status=204)


# ── UPDATE CHAT SETTINGS (Admin) ─────────────────────────────────

@csrf_exempt
@require_http_methods(["PATCH"])
@require_auth
@require_role("admin")
def update_group_chat(request, chat_id):
    user = request.user_obj or {}
    if user.get("role") != "owner":
        row = _chat_center_row(chat_id)
        if row is None:
            return json_response({"error": "Chat topilmadi"}, 404)
        scope = center_scope(request)
        if scope is not None and row[1] != scope:
            return json_response({"error": "Ruxsat yo'q"}, 403)

    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)

    field_map = {"name": "name", "zoomUrl": "zoom_url"}
    updates = {field_map[k]: v for k, v in body.items() if k in field_map}
    if not updates:
        return json_response({"error": "No fields"}, 400)

    set_clause = ", ".join(f"{k}=%s" for k in updates)
    with connection.cursor() as cursor:
        cursor.execute(
            f"UPDATE group_chats SET {set_clause} WHERE id=%s RETURNING id, name, group_id, zoom_url",
            list(updates.values()) + [chat_id],
        )
        r = cursor.fetchone()
    if not r:
        return json_response({"error": "Chat topilmadi"}, 404)
    log_action(request, "update_group_chat", r[1])
    return json_response({"id": r[0], "name": r[1], "groupId": r[2], "zoomUrl": r[3]})
