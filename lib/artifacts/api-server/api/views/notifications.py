import json
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from django.db import connection
from api.utils import require_auth, require_role, log_action, fetchall_dict, json_response


@csrf_exempt
@require_http_methods(["GET"])
@require_auth
def list_notifications(request):
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT id, user_id, title, message, type, is_read, created_at
               FROM notifications WHERE user_id=%s ORDER BY created_at DESC""",
            [request.user_obj["id"]],
        )
        rows = cursor.fetchall()
    return json_response([
        {"id": r[0], "userId": r[1], "title": r[2], "message": r[3],
         "type": r[4], "isRead": r[5], "createdAt": r[6]}
        for r in rows
    ])


@csrf_exempt
@require_http_methods(["POST"])
@require_auth
@require_role("admin", "teacher")
def send_notification(request):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
    user_ids = body.get("userIds", [])
    title = body.get("title", "").strip()
    message = body.get("message", "").strip()
    ntype = body.get("type")
    if not user_ids or not title or not message:
        return json_response({"error": "userIds, title, message majburiy"}, 400)
    inserted = []
    with connection.cursor() as cursor:
        for uid in user_ids:
            cursor.execute(
                "INSERT INTO notifications (user_id, title, message, type) VALUES (%s,%s,%s,%s) RETURNING id, user_id, title, message, type, is_read, created_at",
                [uid, title, message, ntype],
            )
            r = cursor.fetchone()
            inserted.append({
                "id": r[0], "userId": r[1], "title": r[2], "message": r[3],
                "type": r[4], "isRead": r[5], "createdAt": r[6],
            })
    log_action(request, "send_notification", title)
    return json_response(inserted, 201)


@csrf_exempt
@require_http_methods(["GET"])
@require_auth
def unread_count(request):
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT COUNT(*) FROM notifications WHERE user_id=%s AND is_read=FALSE",
            [request.user_obj["id"]],
        )
        count = cursor.fetchone()[0]
    return json_response({"count": count})


@csrf_exempt
@require_http_methods(["PATCH"])
@require_auth
def mark_read(request, pk):
    with connection.cursor() as cursor:
        cursor.execute(
            "UPDATE notifications SET is_read=TRUE WHERE id=%s AND user_id=%s RETURNING id, user_id, title, message, type, is_read, created_at",
            [pk, request.user_obj["id"]],
        )
        r = cursor.fetchone()
    if not r:
        return json_response({"error": "Notification not found"}, 404)
    return json_response({
        "id": r[0], "userId": r[1], "title": r[2], "message": r[3],
        "type": r[4], "isRead": r[5], "createdAt": r[6],
    })
