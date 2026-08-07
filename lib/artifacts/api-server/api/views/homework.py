import json
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from django.db import connection
from django.http import HttpResponse
from api.utils import require_auth, require_role, log_action, fetchall_dict, json_response, get_int_param, BadQueryParam
from datetime import date
 
 
def hw_view_query(where="", params=None):
    sql = """
        SELECT h.id, h.group_id, g.name as group_name,
               h.subject_id, s.name as subject_name,
               h.teacher_id, u.first_name as teacher_first_name, u.last_name as teacher_last_name,
               h.title, h.description, h.due_date, h.created_at
        FROM homework h
        LEFT JOIN groups g ON g.id=h.group_id
        LEFT JOIN subjects s ON s.id=h.subject_id
        LEFT JOIN teachers t ON t.id=h.teacher_id
        LEFT JOIN users u ON u.id=t.user_id
    """
    if where:
        sql += " WHERE " + where
    sql += " ORDER BY h.due_date DESC"
    with connection.cursor() as cursor:
        cursor.execute(sql, params or [])
        return fetchall_dict(cursor)
 
 
def to_view(row):
    return {
        "id": row["id"], "groupId": row["group_id"], "groupName": row["group_name"],
        "subjectId": row["subject_id"], "subjectName": row["subject_name"],
        "teacherId": row["teacher_id"],
        "teacherName": f"{row['teacher_first_name']} {row['teacher_last_name']}" if row.get("teacher_first_name") else None,
        "title": row["title"], "description": row["description"],
        "dueDate": row["due_date"], "createdAt": row["created_at"],
    }
 
 
def _notify_parents_new_homework(group_id: int, hw_title: str, due_date):
    """Send notification to all parents of students in the group."""
    try:
        with connection.cursor() as cursor:
            cursor.execute(
                """SELECT DISTINCT u.id FROM users u
                   JOIN parents p ON p.user_id=u.id
                   JOIN students s ON s.parent_id=p.id
                   WHERE s.group_id=%s""",
                [group_id],
            )
            parent_ids = [r[0] for r in cursor.fetchall()]
        for pid in parent_ids:
            with connection.cursor() as cursor:
                cursor.execute(
                    "INSERT INTO notifications (user_id, title, message, type) VALUES (%s,%s,%s,%s)",
                    [pid, "📚 Yangi uyga vazifa",
                     f"'{hw_title}' — Muddati: {due_date}", "homework"],
                )
    except Exception as e:
        print(f"[Homework] Parent notify error: {e}")
 
 
def _notify_teacher_submission(hw_id: int, student_id: int, hw_title: str):
    """Notify the teacher when a student submits homework."""
    try:
        with connection.cursor() as cursor:
            cursor.execute(
                """SELECT u.id FROM users u
                   JOIN teachers t ON t.user_id=u.id
                   JOIN homework h ON h.teacher_id=t.id
                   WHERE h.id=%s""",
                [hw_id],
            )
            teacher_row = cursor.fetchone()
        if not teacher_row:
            return
        with connection.cursor() as cursor:
            cursor.execute(
                "SELECT u.first_name, u.last_name FROM users u JOIN students s ON s.user_id=u.id WHERE s.id=%s",
                [student_id],
            )
            srow = cursor.fetchone()
        student_name = f"{srow[0]} {srow[1]}" if srow else "O'quvchi"
        with connection.cursor() as cursor:
            cursor.execute(
                "INSERT INTO notifications (user_id, title, message, type) VALUES (%s,%s,%s,%s)",
                [teacher_row[0], "✅ Uyga vazifa topshirildi",
                 f"{student_name} '{hw_title}' vazifasini topshirdi", "homework_submit"],
            )
    except Exception as e:
        print(f"[Homework] Teacher notify error: {e}")
 
 
@csrf_exempt
@require_http_methods(["GET"])
@require_auth
def list_homework(request):
    conditions = []
    params = []
    try:
        if (v := get_int_param(request, "groupId")) is not None:
            conditions.append("h.group_id=%s")
            params.append(v)
        if (v := get_int_param(request, "teacherId")) is not None:
            conditions.append("h.teacher_id=%s")
            params.append(v)
    except BadQueryParam as e:
        return json_response({"error": str(e)}, 400)
    where = " AND ".join(conditions)
    rows = hw_view_query(where, params)
    return json_response([to_view(r) for r in rows])
 
 
@csrf_exempt
@require_http_methods(["POST"])
@require_auth
@require_role("admin", "teacher")
def create_homework(request):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
 
    for f in ["groupId", "teacherId", "title", "dueDate"]:
        if not body.get(f):
            return json_response({"error": f"{f} majburiy"}, 400)
 
    with connection.cursor() as cursor:
        cursor.execute(
            """INSERT INTO homework (group_id, subject_id, teacher_id, title, description, due_date)
               VALUES (%s,%s,%s,%s,%s,%s) RETURNING id""",
            [body["groupId"], body.get("subjectId"), body["teacherId"],
             body["title"], body.get("description"), body["dueDate"]],
        )
        hw_id = cursor.fetchone()[0]
 
    log_action(request, "create_homework", body["title"])
 
    # Notify parents
    _notify_parents_new_homework(body["groupId"], body["title"], body["dueDate"])
 
    rows = hw_view_query("h.id=%s", [hw_id])
    return json_response(to_view(rows[0]), 201)
 
 
@csrf_exempt
@require_http_methods(["PATCH"])
@require_auth
@require_role("admin", "teacher")
def update_homework(request, pk):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
 
    field_map = {
        "title": "title", "description": "description", "dueDate": "due_date",
        "groupId": "group_id", "subjectId": "subject_id",
    }
    updates = {field_map[k]: v for k, v in body.items() if k in field_map}
    if not updates:
        return json_response({"error": "No fields to update"}, 400)
 
    set_clause = ", ".join(f"{k}=%s" for k in updates)
    with connection.cursor() as cursor:
        cursor.execute(
            f"UPDATE homework SET {set_clause} WHERE id=%s RETURNING id",
            list(updates.values()) + [pk],
        )
        if not cursor.fetchone():
            return json_response({"error": "Homework not found"}, 404)
 
    log_action(request, "update_homework", str(pk))
    rows = hw_view_query("h.id=%s", [pk])
    return json_response(to_view(rows[0]))
 
 
@csrf_exempt
@require_http_methods(["DELETE"])
@require_auth
@require_role("admin", "teacher")
def delete_homework(request, pk):
    with connection.cursor() as cursor:
        cursor.execute("DELETE FROM homework WHERE id=%s RETURNING title", [pk])
        row = cursor.fetchone()
    if not row:
        return json_response({"error": "Homework not found"}, 404)
    log_action(request, "delete_homework", row[0])
    return HttpResponse(status=204)
 
 
@csrf_exempt
@require_http_methods(["GET"])
@require_auth
def list_submissions(request, pk):
    # Only admin/teacher may list all submissions for a homework
    role = request.user_obj.get("role", "")
    with connection.cursor() as cursor:
        if role in ("admin", "teacher"):
            cursor.execute(
                """SELECT hs.id, hs.homework_id, hs.student_id,
                          u.first_name, u.last_name,
                          hs.content, hs.file_url, hs.status, hs.grade,
                          hs.teacher_comment, hs.submitted_at, hs.created_at
                   FROM homework_submissions hs
                   JOIN students st ON st.id=hs.student_id
                   JOIN users u ON u.id=st.user_id
                   WHERE hs.homework_id=%s ORDER BY hs.submitted_at DESC""",
                [pk],
            )
        else:
            # Students/parents only see their own submission
            cursor.execute(
                """SELECT hs.id, hs.homework_id, hs.student_id,
                          u.first_name, u.last_name,
                          hs.content, hs.file_url, hs.status, hs.grade,
                          hs.teacher_comment, hs.submitted_at, hs.created_at
                   FROM homework_submissions hs
                   JOIN students st ON st.id=hs.student_id
                   JOIN users u ON u.id=st.user_id
                   WHERE hs.homework_id=%s AND st.user_id=%s
                   ORDER BY hs.submitted_at DESC""",
                [pk, request.user_obj["id"]],
            )
        rows = cursor.fetchall()
    return json_response([
        {
            "id": r[0], "homeworkId": r[1], "studentId": r[2],
            "studentName": f"{r[3]} {r[4]}", "content": r[5],
            "fileUrl": r[6], "status": r[7], "grade": r[8],
            "teacherComment": r[9], "submittedAt": r[10], "createdAt": r[11],
        }
        for r in rows
    ])
 
 
@csrf_exempt
@require_http_methods(["POST"])
@require_auth
@require_role("student")
def submit_homework(request, pk):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
 
    with connection.cursor() as cursor:
        cursor.execute("SELECT due_date, title FROM homework WHERE id=%s", [pk])
        hw = cursor.fetchone()
    if not hw:
        return json_response({"error": "Homework not found"}, 404)
 
    # Derive student from authenticated user — never trust client-supplied studentId
    with connection.cursor() as cursor:
        cursor.execute("SELECT id FROM students WHERE user_id=%s", [request.user_obj["id"]])
        sr = cursor.fetchone()
    if not sr:
        return json_response({"error": "Student profili topilmadi"}, 400)
    student_id = sr[0]
 
    # Proper date comparison using date objects
    due_date = hw[0] if isinstance(hw[0], date) else date.fromisoformat(str(hw[0]))
    is_late = date.today() > due_date
    status = "late" if is_late else "completed"
 
    with connection.cursor() as cursor:
        cursor.execute(
            """INSERT INTO homework_submissions
               (homework_id, student_id, content, file_url, status, submitted_at)
               VALUES (%s,%s,%s,%s,%s,NOW()) RETURNING id""",
            [pk, student_id, body.get("content"), body.get("fileUrl"), status],
        )
        sub_id = cursor.fetchone()[0]
 
    log_action(request, "submit_homework", hw[1])
 
    # Notify teacher
    _notify_teacher_submission(pk, student_id, hw[1])
 
    with connection.cursor() as cursor:
        cursor.execute("SELECT * FROM homework_submissions WHERE id=%s", [sub_id])
        cols = [c[0] for c in cursor.description]
        row = dict(zip(cols, cursor.fetchone()))
    return json_response(row, 201)
 
 
@csrf_exempt
@require_http_methods(["PATCH"])
@require_auth
@require_role("admin", "teacher")
def grade_submission(request, pk):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
 
    field_map = {"grade": "grade", "teacherComment": "teacher_comment", "status": "status"}
    updates = {field_map[k]: v for k, v in body.items() if k in field_map}
    if not updates:
        return json_response({"error": "No fields to update"}, 400)
 
    set_clause = ", ".join(f"{k}=%s" for k in updates)
    with connection.cursor() as cursor:
        cursor.execute(
            f"UPDATE homework_submissions SET {set_clause} WHERE id=%s RETURNING id",
            list(updates.values()) + [pk],
        )
        if not cursor.fetchone():
            return json_response({"error": "Submission not found"}, 404)
 
    log_action(request, "grade_submission", str(pk))
 
    # Notify student about grading
    try:
        with connection.cursor() as cursor:
            cursor.execute(
                """SELECT u.id, h.title FROM homework_submissions hs
                   JOIN students s ON s.id=hs.student_id
                   JOIN users u ON u.id=s.user_id
                   JOIN homework h ON h.id=hs.homework_id
                   WHERE hs.id=%s""",
                [pk],
            )
            row = cursor.fetchone()
        if row:
            new_status = updates.get("status", "")
            msg = f"'{row[1]}' vazifangiz tekshirildi."
            if new_status == "completed":
                msg = f"'{row[1]}' vazifangiz ✅ bajarilgan deb belgilandi."
            elif new_status == "pending":
                msg = f"'{row[1]}' vazifangiz qayta ko'rib chiqilishi kerak."
            with connection.cursor() as cursor:
                cursor.execute(
                    "INSERT INTO notifications (user_id, title, message, type) VALUES (%s,%s,%s,%s)",
                    [row[0], "📝 Vazifa tekshirildi", msg, "homework_grade"],
                )
    except Exception:
        pass
 
    with connection.cursor() as cursor:
        cursor.execute("SELECT * FROM homework_submissions WHERE id=%s", [pk])
        cols = [c[0] for c in cursor.description]
        result = dict(zip(cols, cursor.fetchone()))
    return json_response(result)
 