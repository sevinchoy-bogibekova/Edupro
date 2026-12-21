import json
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from django.db import connection
from api.utils import require_auth, json_response, log_action


def _get_partner_info(user_id, other_id):
    """Fetch partner's full name given their user id."""
    with connection.cursor() as cursor:
        cursor.execute("SELECT first_name, last_name FROM users WHERE id=%s", [other_id])
        r = cursor.fetchone()
    return f"{r[0]} {r[1]}" if r else str(other_id)


def _fetch_thread(user_id, other_id):
    """Return all messages between user_id and other_id, ordered by time."""
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT m.id, m.from_user_id, m.to_user_id, m.content, m.is_read, m.created_at,
                      su.first_name, su.last_name
               FROM messages m
               JOIN users su ON su.id = m.from_user_id
               WHERE (m.from_user_id=%s AND m.to_user_id=%s)
                  OR (m.from_user_id=%s AND m.to_user_id=%s)
               ORDER BY m.created_at""",
            [user_id, other_id, other_id, user_id],
        )
        rows = cursor.fetchall()
    return [
        {
            "id": r[0], "fromUserId": r[1], "toUserId": r[2],
            "content": r[3], "isRead": r[4], "createdAt": r[5],
            "senderName": f"{r[6]} {r[7]}",
        }
        for r in rows
    ]


@csrf_exempt
@require_auth
def list_messages(request):
    if request.method not in ("GET", "POST"):
        return json_response({"error": "Method not allowed"}, 405)

    # ── POST: send a message ──────────────────────────────────────
    if request.method == "POST":
        try:
            body = json.loads(request.body)
        except Exception:
            return json_response({"error": "Invalid JSON"}, 400)
        to_user_id = body.get("toUserId") or body.get("receiverId")
        content = body.get("content", "").strip()
        if not to_user_id or not content:
            return json_response({"error": "toUserId va content majburiy"}, 400)
        with connection.cursor() as cursor:
            cursor.execute(
                """INSERT INTO messages (from_user_id, to_user_id, content)
                   VALUES (%s,%s,%s)
                   RETURNING id, from_user_id, to_user_id, content, is_read, created_at""",
                [request.user_obj["id"], to_user_id, content],
            )
            r = cursor.fetchone()
        return json_response(
            {"id": r[0], "fromUserId": r[1], "toUserId": r[2],
             "content": r[3], "isRead": r[4], "createdAt": r[5]},
            201,
        )

    # ── GET: fetch messages ───────────────────────────────────────
    user_id = request.user_obj["id"]
    role = request.user_obj["role"]
    other_id_raw = request.GET.get("partnerId") or request.GET.get("userId")

    if other_id_raw:
        try:
            other_id = int(other_id_raw)
        except (ValueError, TypeError):
            return json_response({"error": "partnerId noto'g'ri qiymat"}, 400)
        partner_name = _get_partner_info(user_id, other_id)
        return json_response({
            "messages": _fetch_thread(user_id, other_id),
            "partnerName": partner_name,
            "partnerUserId": other_id,
        })

    # No partnerId given — for student, auto-detect group teacher
    if role == "student":
        with connection.cursor() as cursor:
            cursor.execute(
                """SELECT u.id, u.first_name, u.last_name
                   FROM students s
                   JOIN groups g ON g.id = s.group_id
                   JOIN teachers t ON t.id = g.teacher_id
                   JOIN users u ON u.id = t.user_id
                   WHERE s.user_id = %s
                   LIMIT 1""",
                [user_id],
            )
            row = cursor.fetchone()
        if not row:
            return json_response({"messages": [], "partnerName": None, "partnerUserId": None})
        other_id = row[0]
        partner_name = f"{row[1]} {row[2]}"
        return json_response({
            "messages": _fetch_thread(user_id, other_id),
            "partnerName": partner_name,
            "partnerUserId": other_id,
        })

    # Teacher/admin: return conversation list
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT DISTINCT ON (other_id)
                      CASE WHEN from_user_id=%s THEN to_user_id ELSE from_user_id END as other_id,
                      m.id, m.content, m.created_at, m.is_read,
                      u.first_name, u.last_name, u.photo_url
               FROM messages m
               JOIN users u ON u.id = CASE WHEN m.from_user_id=%s THEN m.to_user_id ELSE m.from_user_id END
               WHERE m.from_user_id=%s OR m.to_user_id=%s
               ORDER BY other_id, m.created_at DESC""",
            [user_id, user_id, user_id, user_id],
        )
        rows = cursor.fetchall()
    conversations = [
        {
            "userId": r[0], "lastMessageId": r[1], "lastMessage": r[2],
            "lastMessageAt": r[3], "isRead": r[4],
            "firstName": r[5], "lastName": r[6], "photoUrl": r[7],
        }
        for r in rows
    ]
    # Return in same envelope shape as thread so frontend can handle both
    return json_response({"messages": [], "conversations": conversations, "partnerName": None, "partnerUserId": None})


@csrf_exempt
@require_http_methods(["PATCH"])
@require_auth
def mark_message_read(request, pk):
    with connection.cursor() as cursor:
        cursor.execute(
            "UPDATE messages SET is_read=TRUE WHERE id=%s AND to_user_id=%s RETURNING id",
            [pk, request.user_obj["id"]],
        )
        row = cursor.fetchone()
    if not row:
        return json_response({"error": "Not found"}, 404)
    return json_response({"id": row[0], "isRead": True})


@csrf_exempt
@require_http_methods(["POST"])
@require_auth
def send_message(request):
    """Legacy endpoint kept for backwards compat — delegates to list_messages POST."""
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
    to_user_id = body.get("toUserId") or body.get("receiverId")
    content = body.get("content", "").strip()
    if not to_user_id or not content:
        return json_response({"error": "toUserId va content majburiy"}, 400)
    with connection.cursor() as cursor:
        cursor.execute(
            """INSERT INTO messages (from_user_id, to_user_id, content)
               VALUES (%s,%s,%s)
               RETURNING id, from_user_id, to_user_id, content, is_read, created_at""",
            [request.user_obj["id"], to_user_id, content],
        )
        r = cursor.fetchone()
    return json_response(
        {"id": r[0], "fromUserId": r[1], "toUserId": r[2],
         "content": r[3], "isRead": r[4], "createdAt": r[5]},
        201,
    )


# ── SAYT EGASI: shaxsiy yozishmalarni nazorat qilish ─────────────

def _is_owner(request) -> bool:
    return (request.user_obj or {}).get("role") == "owner"


@csrf_exempt
@require_http_methods(["GET"])
@require_auth
def owner_conversations(request):
    """Owner barcha shaxsiy yozishmalar ro'yxatini ko'radi (centerId filtri bilan)."""
    if not _is_owner(request):
        return json_response({"error": "Ruxsat etilmagan"}, 403)

    center_id = None
    center_raw = request.GET.get("centerId")
    if center_raw:
        try:
            center_id = int(center_raw)
        except (TypeError, ValueError):
            return json_response({"error": "centerId noto'g'ri"}, 400)

    conditions = []
    params = []
    if center_id is not None:
        conditions.append("ua.center_id=%s AND ub.center_id=%s")
        params.extend([center_id, center_id])
    where = " WHERE " + " AND ".join(conditions) if conditions else ""

    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            WITH pairs AS (
                SELECT LEAST(from_user_id, to_user_id) AS a,
                       GREATEST(from_user_id, to_user_id) AS b,
                       COUNT(*) AS cnt,
                       MAX(created_at) AS last_at
                FROM messages
                GROUP BY 1, 2
            )
            SELECT p.a, p.b, p.last_at, p.cnt,
                   ua.first_name, ua.last_name, ua.role,
                   ub.first_name, ub.last_name, ub.role,
                   (SELECT m.content FROM messages m
                    WHERE LEAST(m.from_user_id, m.to_user_id)=p.a
                      AND GREATEST(m.from_user_id, m.to_user_id)=p.b
                    ORDER BY m.created_at DESC LIMIT 1) AS last_message
            FROM pairs p
            JOIN users ua ON ua.id = p.a
            JOIN users ub ON ub.id = p.b
            {where}
            ORDER BY p.last_at DESC
            LIMIT 200
            """,
            params,
        )
        rows = cursor.fetchall()
    return json_response([
        {
            "userA": {"id": r[0], "name": f"{r[4]} {r[5]}".strip(), "role": r[6]},
            "userB": {"id": r[1], "name": f"{r[7]} {r[8]}".strip(), "role": r[9]},
            "lastMessage": r[10],
            "lastAt": r[2],
            "messageCount": r[3],
        }
        for r in rows
    ])


@csrf_exempt
@require_http_methods(["GET"])
@require_auth
def owner_thread(request):
    """Owner ikki foydalanuvchi o'rtasidagi to'liq yozishmani ko'radi."""
    if not _is_owner(request):
        return json_response({"error": "Ruxsat etilmagan"}, 403)
    try:
        user_a = int(request.GET.get("userA", ""))
        user_b = int(request.GET.get("userB", ""))
    except (TypeError, ValueError):
        return json_response({"error": "userA va userB majburiy"}, 400)
    if user_a == user_b:
        return json_response({"error": "Noto'g'ri foydalanuvchilar"}, 400)

    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT id, first_name, last_name, role FROM users WHERE id IN (%s, %s)",
            [user_a, user_b],
        )
        users = {
            r[0]: {"id": r[0], "name": f"{r[1]} {r[2]}".strip(), "role": r[3]}
            for r in cursor.fetchall()
        }
    if user_a not in users or user_b not in users:
        return json_response({"error": "Foydalanuvchi topilmadi"}, 404)

    return json_response({
        "userA": users[user_a],
        "userB": users[user_b],
        "messages": _fetch_thread(user_a, user_b),
    })


@csrf_exempt
@require_http_methods(["DELETE"])
@require_auth
def delete_private_message(request, pk):
    """Owner moderatorlik uchun shaxsiy xabarni o'chiradi."""
    if not _is_owner(request):
        return json_response({"error": "Ruxsat etilmagan"}, 403)
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT id, from_user_id, to_user_id, content FROM messages WHERE id=%s",
            [pk],
        )
        msg = cursor.fetchone()
        if not msg:
            return json_response({"error": "Xabar topilmadi"}, 404)
        cursor.execute("DELETE FROM messages WHERE id=%s", [pk])
    preview = (msg[3] or "").strip()[:60]
    log_action(
        request,
        "delete_private_message",
        f"#{pk}: {preview}" if preview else f"#{pk}",
    )
    return json_response({"ok": True})
