
import json
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from django.db import connection
from django.http import HttpResponse
from api.utils import require_auth, require_role, log_action, fetchall_dict, json_response
 
 
# ── NEWS ──────────────────────────────────────────────────────────────────────
 
@csrf_exempt
@require_http_methods(["GET"])
@require_auth
def list_news(request):
    with connection.cursor() as cursor:
        cursor.execute("SELECT id, title, content, image_url, created_at FROM news ORDER BY created_at DESC")
        rows = fetchall_dict(cursor)
    return json_response([
        {"id": r["id"], "title": r["title"], "content": r["content"],
         "imageUrl": r["image_url"], "createdAt": r["created_at"]}
        for r in rows
    ])
 
 
@csrf_exempt
@require_http_methods(["POST"])
@require_auth
@require_role("admin")
def create_news(request):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
    title = body.get("title", "").strip()
    if not title:
        return json_response({"error": "title majburiy"}, 400)
    with connection.cursor() as cursor:
        cursor.execute(
            "INSERT INTO news (title, content, image_url) VALUES (%s,%s,%s) RETURNING id, title, content, image_url, created_at",
            [title, body.get("content"), body.get("imageUrl")],
        )
        r = cursor.fetchone()
    log_action(request, "create_news", title)
    return json_response({"id": r[0], "title": r[1], "content": r[2], "imageUrl": r[3], "createdAt": r[4]}, 201)
 
 
@csrf_exempt
@require_http_methods(["PATCH"])
@require_auth
@require_role("admin")
def update_news(request, pk):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
    field_map = {"title": "title", "content": "content", "imageUrl": "image_url"}
    updates = {field_map[k]: v for k, v in body.items() if k in field_map}
    if not updates:
        return json_response({"error": "No fields"}, 400)
    set_clause = ", ".join(f"{k}=%s" for k in updates)
    with connection.cursor() as cursor:
        cursor.execute(
            f"UPDATE news SET {set_clause} WHERE id=%s RETURNING id, title, content, image_url, created_at",
            list(updates.values()) + [pk],
        )
        r = cursor.fetchone()
    if not r:
        return json_response({"error": "News not found"}, 404)
    log_action(request, "update_news", str(pk))
    return json_response({"id": r[0], "title": r[1], "content": r[2], "imageUrl": r[3], "createdAt": r[4]})
 
 
@csrf_exempt
@require_http_methods(["DELETE"])
@require_auth
@require_role("admin")
def delete_news(request, pk):
    with connection.cursor() as cursor:
        cursor.execute("DELETE FROM news WHERE id=%s RETURNING id", [pk])
        row = cursor.fetchone()
    if not row:
        return json_response({"error": "Not found"}, 404)
    log_action(request, "delete_news", str(pk))
    return HttpResponse(status=204)
 
 
# ── EVENTS ────────────────────────────────────────────────────────────────────
 
@csrf_exempt
@require_http_methods(["GET"])
@require_auth
def list_events(request):
    with connection.cursor() as cursor:
        cursor.execute("SELECT id, title, description, event_date, type, created_at FROM events ORDER BY event_date")
        rows = fetchall_dict(cursor)
    return json_response([
        {"id": r["id"], "title": r["title"], "description": r["description"],
         "eventDate": r["event_date"], "type": r["type"], "createdAt": r["created_at"]}
        for r in rows
    ])
 
 
@csrf_exempt
@require_http_methods(["POST"])
@require_auth
@require_role("admin")
def create_event(request):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
    for f in ["title", "eventDate"]:
        if not body.get(f):
            return json_response({"error": f"{f} majburiy"}, 400)
    with connection.cursor() as cursor:
        cursor.execute(
            "INSERT INTO events (title, description, event_date, type) VALUES (%s,%s,%s,%s) RETURNING id, title, description, event_date, type, created_at",
            [body["title"], body.get("description"), body["eventDate"], body.get("type")],
        )
        r = cursor.fetchone()
    log_action(request, "create_event", body["title"])
    return json_response({"id": r[0], "title": r[1], "description": r[2], "eventDate": r[3], "type": r[4], "createdAt": r[5]}, 201)
 
 
@csrf_exempt
@require_http_methods(["PATCH"])
@require_auth
@require_role("admin")
def update_event(request, pk):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
    field_map = {"title": "title", "description": "description", "eventDate": "event_date", "type": "type"}
    updates = {field_map[k]: v for k, v in body.items() if k in field_map}
    if not updates:
        return json_response({"error": "No fields"}, 400)
    set_clause = ", ".join(f"{k}=%s" for k in updates)
    with connection.cursor() as cursor:
        cursor.execute(
            f"UPDATE events SET {set_clause} WHERE id=%s RETURNING id, title, description, event_date, type, created_at",
            list(updates.values()) + [pk],
        )
        r = cursor.fetchone()
    if not r:
        return json_response({"error": "Event not found"}, 404)
    log_action(request, "update_event", str(pk))
    return json_response({"id": r[0], "title": r[1], "description": r[2], "eventDate": r[3], "type": r[4], "createdAt": r[5]})
 
 
@csrf_exempt
@require_http_methods(["DELETE"])
@require_auth
@require_role("admin")
def delete_event(request, pk):
    with connection.cursor() as cursor:
        cursor.execute("DELETE FROM events WHERE id=%s RETURNING id", [pk])
        row = cursor.fetchone()
    if not row:
        return json_response({"error": "Not found"}, 404)
    log_action(request, "delete_event", str(pk))
    return HttpResponse(status=204)
 