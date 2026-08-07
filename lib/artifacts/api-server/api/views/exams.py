import json
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from django.db import connection, transaction
from django.http import HttpResponse
from api.utils import require_auth, require_role, log_action, fetchall_dict, json_response, get_int_param, BadQueryParam
 
 
def exam_view_query(where="", params=None):
    sql = """
        SELECT e.id, e.group_id, g.name as group_name,
               e.subject_id, s.name as subject_name,
               e.title, e.exam_date, e.exam_time, e.max_score, e.created_at
        FROM exams e
        LEFT JOIN groups g ON g.id=e.group_id
        LEFT JOIN subjects s ON s.id=e.subject_id
    """
    if where:
        sql += " WHERE " + where
    sql += " ORDER BY e.exam_date DESC"
    with connection.cursor() as cursor:
        cursor.execute(sql, params or [])
        return fetchall_dict(cursor)
 
 
def to_view(row, my_score=None):
    return {
        "id": row["id"], "groupId": row["group_id"], "groupName": row["group_name"],
        "subjectId": row["subject_id"], "subjectName": row["subject_name"],
        "title": row["title"], "examDate": row["exam_date"],
        "examTime": row["exam_time"], "maxScore": row["max_score"],
        "createdAt": row["created_at"], "myScore": my_score,
    }
 
 
@csrf_exempt
@require_http_methods(["GET"])
@require_auth
def list_exams(request):
    conditions = []
    params = []
    try:
        if (v := get_int_param(request, "groupId")) is not None:
            conditions.append("e.group_id=%s")
            params.append(v)
    except BadQueryParam as e:
        return json_response({"error": str(e)}, 400)
    where = " AND ".join(conditions)
    rows = exam_view_query(where, params)
 
    student_id = request.GET.get("studentId")
    if student_id:
        # Only allow students to see their own scores; admin/teacher may query any
        role = request.user_obj.get("role", "")
        if role == "student":
            # Derive studentId from the authenticated user, not from query params
            with connection.cursor() as cursor:
                cursor.execute("SELECT id FROM students WHERE user_id=%s", [request.user_obj["id"]])
                sr = cursor.fetchone()
            sid = sr[0] if sr else None
        else:
            try:
                sid = int(student_id)
            except (ValueError, TypeError):
                return json_response({"error": "studentId noto'g'ri"}, 400)
 
        result = []
        for exam in rows:
            if sid:
                with connection.cursor() as cursor:
                    cursor.execute(
                        "SELECT score FROM exam_results WHERE exam_id=%s AND student_id=%s",
                        [exam["id"], sid],
                    )
                    r = cursor.fetchone()
                result.append(to_view(exam, r[0] if r else None))
            else:
                result.append(to_view(exam))
        return json_response(result)
 
    return json_response([to_view(r) for r in rows])
 
 
@csrf_exempt
@require_http_methods(["GET"])
@require_auth
def get_exam(request, pk):
    rows = exam_view_query("e.id=%s", [pk])
    if not rows:
        return json_response({"error": "Exam not found"}, 404)
    return json_response(to_view(rows[0]))
 
 
@csrf_exempt
@require_http_methods(["POST"])
@require_auth
@require_role("admin", "teacher")
def create_exam(request):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
 
    for f in ["groupId", "title", "examDate"]:
        if not body.get(f):
            return json_response({"error": f"{f} majburiy"}, 400)
 
    with connection.cursor() as cursor:
        cursor.execute(
            """INSERT INTO exams (group_id, subject_id, title, exam_date, exam_time, max_score)
               VALUES (%s,%s,%s,%s,%s,%s) RETURNING id""",
            [body["groupId"], body.get("subjectId"), body["title"],
             body["examDate"], body.get("examTime"), body.get("maxScore", 100)],
        )
        exam_id = cursor.fetchone()[0]
 
    log_action(request, "create_exam", body["title"])
    rows = exam_view_query("e.id=%s", [exam_id])
    return json_response(to_view(rows[0]), 201)
 
 
@csrf_exempt
@require_http_methods(["PATCH"])
@require_auth
@require_role("admin", "teacher")
def update_exam(request, pk):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
 
    field_map = {
        "title": "title", "examDate": "exam_date", "examTime": "exam_time",
        "maxScore": "max_score", "groupId": "group_id", "subjectId": "subject_id",
    }
    updates = {field_map[k]: v for k, v in body.items() if k in field_map}
    if not updates:
        return json_response({"error": "No fields to update"}, 400)
 
    set_clause = ", ".join(f"{k}=%s" for k in updates)
    with connection.cursor() as cursor:
        cursor.execute(
            f"UPDATE exams SET {set_clause} WHERE id=%s RETURNING id",
            list(updates.values()) + [pk],
        )
        row = cursor.fetchone()
    if not row:
        return json_response({"error": "Exam not found"}, 404)
 
    log_action(request, "update_exam", str(pk))
    rows = exam_view_query("e.id=%s", [pk])
    return json_response(to_view(rows[0]))
 
 
@csrf_exempt
@require_http_methods(["DELETE"])
@require_auth
@require_role("admin", "teacher")
def delete_exam(request, pk):
    with connection.cursor() as cursor:
        cursor.execute("DELETE FROM exams WHERE id=%s RETURNING title", [pk])
        row = cursor.fetchone()
    if not row:
        return json_response({"error": "Exam not found"}, 404)
    log_action(request, "delete_exam", row[0])
    return HttpResponse(status=204)
 
 
@csrf_exempt
@require_http_methods(["GET"])
@require_auth
def exam_results(request, pk):
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT er.id, er.exam_id, er.student_id,
                      u.first_name, u.last_name, er.score, er.created_at
               FROM exam_results er
               JOIN students st ON st.id=er.student_id
               JOIN users u ON u.id=st.user_id
               WHERE er.exam_id=%s ORDER BY er.score DESC""",
            [pk],
        )
        rows = cursor.fetchall()
    result = [
        {
            "id": r[0], "examId": r[1], "studentId": r[2],
            "studentName": f"{r[3]} {r[4]}", "score": r[5], "createdAt": r[6],
        }
        for r in rows
    ]
    return json_response(result)
 
 
@csrf_exempt
@require_http_methods(["POST"])
@require_auth
@require_role("admin", "teacher")
def submit_exam_results(request, pk):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
 
    results = body.get("results", [])
    if not results:
        return json_response({"error": "results majburiy"}, 400)
 
    # Validate every record before touching the DB
    for i, r in enumerate(results):
        if not isinstance(r.get("studentId"), int):
            return json_response({"error": f"results[{i}].studentId butun son bo'lishi shart"}, 400)
        if r.get("score") is None:
            return json_response({"error": f"results[{i}].score majburiy"}, 400)
 
    try:
        with transaction.atomic():
            with connection.cursor() as cursor:
                cursor.execute("DELETE FROM exam_results WHERE exam_id=%s", [pk])
                for r in results:
                    cursor.execute(
                        "INSERT INTO exam_results (exam_id, student_id, score) VALUES (%s,%s,%s)",
                        [pk, r["studentId"], r["score"]],
                    )
    except Exception as e:
        return json_response({"error": f"Saqlashda xatolik: {str(e)}"}, 500)
 
    log_action(request, "submit_exam_results", f"exam {pk}")
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT er.id, er.exam_id, er.student_id,
                      u.first_name, u.last_name, er.score, er.created_at
               FROM exam_results er
               JOIN students st ON st.id=er.student_id
               JOIN users u ON u.id=st.user_id
               WHERE er.exam_id=%s""",
            [pk],
        )
        rows = cursor.fetchall()
    return json_response([
        {"id": r[0], "examId": r[1], "studentId": r[2],
         "studentName": f"{r[3]} {r[4]}", "score": r[5], "createdAt": r[6]}
        for r in rows
    ], 201)
 