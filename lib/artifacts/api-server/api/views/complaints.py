
import json
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from django.db import connection
from django.http import HttpResponse
from api.utils import require_auth, require_role, log_action, fetchall_dict, json_response, get_int_param, BadQueryParam
 
 
def enrich_complaints(rows):
    result = []
    for c in rows:
        with connection.cursor() as cursor:
            cursor.execute(
                "SELECT u.first_name, u.last_name FROM teachers t JOIN users u ON u.id=t.user_id WHERE t.id=%s",
                [c["teacher_id"]],
            )
            tr = cursor.fetchone()
            cursor.execute(
                "SELECT u.first_name, u.last_name FROM students st JOIN users u ON u.id=st.user_id WHERE st.id=%s",
                [c["student_id"]],
            )
            sr = cursor.fetchone()
        result.append({
            "id": c["id"], "teacherId": c["teacher_id"], "studentId": c["student_id"],
            "text": c["text"], "status": c["status"], "createdAt": c["created_at"],
            "teacherName": f"{tr[0]} {tr[1]}" if tr else None,
            "studentName": f"{sr[0]} {sr[1]}" if sr else None,
        })
    return result
 
 
@csrf_exempt
@require_http_methods(["GET"])
@require_auth
def list_complaints(request):
    conditions = []
    params = []
    try:
        if (v := get_int_param(request, "studentId")) is not None:
            conditions.append("student_id=%s")
            params.append(v)
        if (v := get_int_param(request, "teacherId")) is not None:
            conditions.append("teacher_id=%s")
            params.append(v)
    except BadQueryParam as e:
        return json_response({"error": str(e)}, 400)
    where = " WHERE " + " AND ".join(conditions) if conditions else ""
    with connection.cursor() as cursor:
        cursor.execute(f"SELECT id, teacher_id, student_id, text, status, created_at FROM complaints{where} ORDER BY created_at DESC", params)
        rows = fetchall_dict(cursor)
    return json_response(enrich_complaints(rows))
 
 
@csrf_exempt
@require_http_methods(["POST"])
@require_auth
@require_role("admin", "teacher")
def create_complaint(request):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
 
    teacher_id = body.get("teacherId")
    if not teacher_id and request.user_obj["role"] == "teacher":
        with connection.cursor() as cursor:
            cursor.execute("SELECT id FROM teachers WHERE user_id=%s", [request.user_obj["id"]])
            tr = cursor.fetchone()
            teacher_id = tr[0] if tr else None
 
    if not teacher_id:
        return json_response({"error": "teacherId majburiy"}, 400)
 
    student_id = body.get("studentId")
    text = body.get("text", "")
    if not student_id or not text:
        return json_response({"error": "studentId va text majburiy"}, 400)
 
    with connection.cursor() as cursor:
        cursor.execute(
            "INSERT INTO complaints (teacher_id, student_id, text) VALUES (%s,%s,%s) RETURNING id",
            [teacher_id, student_id, text],
        )
        cid = cursor.fetchone()[0]
 
    # Notify parent + admins
    with connection.cursor() as cursor:
        cursor.execute("SELECT parent_id FROM students WHERE id=%s", [student_id])
        sr = cursor.fetchone()
    if sr and sr[0]:
        with connection.cursor() as cursor:
            cursor.execute("SELECT user_id FROM parents WHERE id=%s", [sr[0]])
            pr = cursor.fetchone()
        if pr:
            with connection.cursor() as cursor:
                cursor.execute(
                    "INSERT INTO notifications (user_id, title, message, type) VALUES (%s,'Yangi shikoyat',%s,'complaint')",
                    [pr[0], f"O'quvchingiz haqida shikoyat: {text}"],
                )
 
    log_action(request, "create_complaint", str(cid))
    with connection.cursor() as cursor:
        cursor.execute("SELECT id, teacher_id, student_id, text, status, created_at FROM complaints WHERE id=%s", [cid])
        row = fetchall_dict(cursor)
    return json_response(enrich_complaints(row)[0], 201)
 
 
@csrf_exempt
@require_http_methods(["PATCH"])
@require_auth
@require_role("admin")
def update_complaint(request, pk):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
 
    status = body.get("status")
    if not status:
        return json_response({"error": "status majburiy"}, 400)
 
    with connection.cursor() as cursor:
        cursor.execute("UPDATE complaints SET status=%s WHERE id=%s RETURNING id", [status, pk])
        row = cursor.fetchone()
    if not row:
        return json_response({"error": "Complaint not found"}, 404)
 
    log_action(request, "update_complaint", str(pk))
    with connection.cursor() as cursor:
        cursor.execute("SELECT id, teacher_id, student_id, text, status, created_at FROM complaints WHERE id=%s", [pk])
        rows = fetchall_dict(cursor)
    return json_response(enrich_complaints(rows)[0])
 
 
@csrf_exempt
@require_http_methods(["DELETE"])
@require_auth
@require_role("admin")
def delete_complaint(request, pk):
    with connection.cursor() as cursor:
        cursor.execute("DELETE FROM complaints WHERE id=%s RETURNING id", [pk])
        row = cursor.fetchone()
    if not row:
        return json_response({"error": "Complaint not found"}, 404)
    log_action(request, "delete_complaint", str(pk))
    return HttpResponse(status=204)
 