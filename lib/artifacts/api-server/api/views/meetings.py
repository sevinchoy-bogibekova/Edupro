import json
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from django.db import connection
from django.http import HttpResponse
from api.utils import require_auth, require_role, log_action, fetchall_dict, json_response, get_int_param, BadQueryParam
 
 
def meeting_view_query(where="", params=None):
    sql = """
        SELECT m.id, m.group_id, g.name as group_name,
               m.title, m.meeting_date, m.meeting_time, m.location, m.created_at
        FROM parent_meetings m
        LEFT JOIN groups g ON g.id = m.group_id
    """
    if where:
        sql += " WHERE " + where
    sql += " ORDER BY m.meeting_date DESC"
    with connection.cursor() as cursor:
        cursor.execute(sql, params or [])
        return fetchall_dict(cursor)
 
 
def to_view(row):
    return {
        "id": row["id"],
        "groupId": row["group_id"],
        "groupName": row["group_name"],
        "title": row["title"],
        "meetingDate": row["meeting_date"],
        "meetingTime": row["meeting_time"],
        "location": row["location"],
        "createdAt": row["created_at"],
    }
 
 
@csrf_exempt
@require_http_methods(["GET"])
@require_auth
def list_meetings(request):
    conditions = []
    params = []
    try:
        if (v := get_int_param(request, "groupId")) is not None:
            conditions.append("m.group_id=%s")
            params.append(v)
    except BadQueryParam as e:
        return json_response({"error": str(e)}, 400)
    where = " AND ".join(conditions)
    rows = meeting_view_query(where, params)
    return json_response([to_view(r) for r in rows])
 
 
@csrf_exempt
@require_http_methods(["POST"])
@require_auth
@require_role("admin", "teacher")
def create_meeting(request):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
    for f in ["groupId", "title", "meetingDate", "meetingTime"]:
        if not body.get(f):
            return json_response({"error": f"{f} majburiy"}, 400)
    with connection.cursor() as cursor:
        cursor.execute(
            """INSERT INTO parent_meetings (group_id, title, meeting_date, meeting_time, location)
               VALUES (%s,%s,%s,%s,%s) RETURNING id""",
            [body["groupId"], body["title"], body["meetingDate"],
             body["meetingTime"], body.get("location")],
        )
        mid = cursor.fetchone()[0]
    log_action(request, "create_meeting", str(mid))
    rows = meeting_view_query("m.id=%s", [mid])
    return json_response(to_view(rows[0]), 201)
 
 
@csrf_exempt
@require_http_methods(["PATCH"])
@require_auth
@require_role("admin", "teacher")
def update_meeting(request, pk):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
    field_map = {
        "groupId": "group_id", "title": "title",
        "meetingDate": "meeting_date", "meetingTime": "meeting_time",
        "location": "location",
    }
    updates = {field_map[k]: v for k, v in body.items() if k in field_map}
    if not updates:
        return json_response({"error": "No fields to update"}, 400)
    set_clause = ", ".join(f"{k}=%s" for k in updates)
    with connection.cursor() as cursor:
        cursor.execute(
            f"UPDATE parent_meetings SET {set_clause} WHERE id=%s RETURNING id",
            list(updates.values()) + [pk],
        )
        row = cursor.fetchone()
    if not row:
        return json_response({"error": "Meeting not found"}, 404)
    log_action(request, "update_meeting", str(pk))
    rows = meeting_view_query("m.id=%s", [pk])
    return json_response(to_view(rows[0]))
 
 
@csrf_exempt
@require_http_methods(["DELETE"])
@require_auth
@require_role("admin")
def delete_meeting(request, pk):
    with connection.cursor() as cursor:
        cursor.execute("DELETE FROM parent_meetings WHERE id=%s RETURNING id", [pk])
        row = cursor.fetchone()
    if not row:
        return json_response({"error": "Meeting not found"}, 404)
    log_action(request, "delete_meeting", str(pk))
    return HttpResponse(status=204)
 