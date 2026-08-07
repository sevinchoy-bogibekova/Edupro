import json
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from django.db import connection
from django.http import HttpResponse
from api.utils import require_auth, require_role, log_action, fetchall_dict, json_response, get_int_param, BadQueryParam
 
 
def grade_view_query(where="", params=None):
    sql = """
        SELECT g.id, g.student_id,
               su.first_name as student_first_name, su.last_name as student_last_name,
               g.subject_id, s.name as subject_name,
               g.teacher_id, tu.first_name as teacher_first_name, tu.last_name as teacher_last_name,
               g.value, g.comment, g.date, g.created_at
        FROM grades g
        INNER JOIN students st ON st.id=g.student_id
        INNER JOIN users su ON su.id=st.user_id
        LEFT JOIN subjects s ON s.id=g.subject_id
        LEFT JOIN teachers t ON t.id=g.teacher_id
        LEFT JOIN users tu ON tu.id=t.user_id
    """
    if where:
        sql += " WHERE " + where
    sql += " ORDER BY g.date DESC"
    with connection.cursor() as cursor:
        cursor.execute(sql, params or [])
        return fetchall_dict(cursor)
 
 
def to_view(row):
    teacher_name = f"{row['teacher_first_name']} {row['teacher_last_name']}" if row.get("teacher_first_name") else None
    return {
        "id": row["id"], "studentId": row["student_id"],
        "studentName": f"{row['student_first_name']} {row['student_last_name']}",
        "subjectId": row["subject_id"], "subjectName": row["subject_name"],
        "teacherId": row["teacher_id"], "teacherName": teacher_name,
        "value": row["value"], "comment": row["comment"],
        "date": row["date"], "createdAt": row["created_at"],
    }
 
 
@csrf_exempt
@require_http_methods(["GET"])
@require_auth
def list_grades(request):
    conditions = []
    params = []
    try:
        if (v := get_int_param(request, "studentId")) is not None:
            conditions.append("g.student_id=%s")
            params.append(v)
        if (v := get_int_param(request, "subjectId")) is not None:
            conditions.append("g.subject_id=%s")
            params.append(v)
        if (v := get_int_param(request, "groupId")) is not None:
            conditions.append("st.group_id=%s")
            params.append(v)
    except BadQueryParam as e:
        return json_response({"error": str(e)}, 400)
    where = " AND ".join(conditions)
    rows = grade_view_query(where, params)
    return json_response([to_view(r) for r in rows])
 
 
@csrf_exempt
@require_http_methods(["POST"])
@require_auth
@require_role("admin", "teacher")
def create_grade(request):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
 
    for f in ["studentId", "subjectId", "value", "date"]:
        if body.get(f) is None:
            return json_response({"error": f"{f} majburiy"}, 400)
 
    with connection.cursor() as cursor:
        cursor.execute(
            """INSERT INTO grades (student_id, subject_id, teacher_id, value, comment, date)
               VALUES (%s,%s,%s,%s,%s,%s) RETURNING id""",
            [body["studentId"], body["subjectId"], body.get("teacherId"),
             body["value"], body.get("comment"), body["date"]],
        )
        grade_id = cursor.fetchone()[0]
 
    log_action(request, "create_grade", str(grade_id))
    rows = grade_view_query("g.id=%s", [grade_id])
    return json_response(to_view(rows[0]), 201)
 
 
@csrf_exempt
@require_http_methods(["PATCH"])
@require_auth
@require_role("admin", "teacher")
def update_grade(request, pk):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
 
    field_map = {"value": "value", "comment": "comment", "date": "date",
                 "subjectId": "subject_id", "teacherId": "teacher_id"}
    updates = {field_map[k]: v for k, v in body.items() if k in field_map}
    if not updates:
        return json_response({"error": "No fields to update"}, 400)
 
    set_clause = ", ".join(f"{k}=%s" for k in updates)
    with connection.cursor() as cursor:
        cursor.execute(
            f"UPDATE grades SET {set_clause} WHERE id=%s RETURNING id",
            list(updates.values()) + [pk],
        )
        row = cursor.fetchone()
    if not row:
        return json_response({"error": "Grade not found"}, 404)
 
    log_action(request, "update_grade", str(pk))
    rows = grade_view_query("g.id=%s", [pk])
    return json_response(to_view(rows[0]))
 
 
@csrf_exempt
@require_http_methods(["DELETE"])
@require_auth
@require_role("admin")
def delete_grade(request, pk):
    with connection.cursor() as cursor:
        cursor.execute("DELETE FROM grades WHERE id=%s RETURNING id", [pk])
        row = cursor.fetchone()
    if not row:
        return json_response({"error": "Grade not found"}, 404)
    log_action(request, "delete_grade", str(pk))
    return HttpResponse(status=204)
 