 
 
import json
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from django.db import connection
from django.http import HttpResponse
from api.utils import require_auth, require_role, log_action, fetchall_dict, json_response
from api import ai
from api.ai import generate_lesson_quiz
 
 
def test_base_query(where="", params=None):
    sql = """
        SELECT t.id, t.group_id, g.name as group_name,
               t.subject_id, s.name as subject_name,
               t.teacher_id, t.title, t.questions, t.created_at
        FROM tests t
        LEFT JOIN groups g ON g.id=t.group_id
        LEFT JOIN subjects s ON s.id=t.subject_id
    """
    if where:
        sql += " WHERE " + where
    sql += " ORDER BY t.created_at DESC"
    with connection.cursor() as cursor:
        cursor.execute(sql, params or [])
        return fetchall_dict(cursor)
 
 
@csrf_exempt
@require_http_methods(["GET"])
@require_auth
def list_tests(request):
    conditions = []
    params = []
    if request.GET.get("groupId"):
        conditions.append("t.group_id=%s")
        params.append(int(request.GET["groupId"]))
    where = " AND ".join(conditions)
    rows = test_base_query(where, params)
    return json_response([
        {
            "id": r["id"], "groupId": r["group_id"], "groupName": r["group_name"],
            "subjectId": r["subject_id"], "subjectName": r["subject_name"],
            "teacherId": r["teacher_id"], "title": r["title"],
            "questionCount": len(r["questions"]) if isinstance(r["questions"], list) else 0,
            "createdAt": r["created_at"],
        }
        for r in rows
    ])
 
 
@csrf_exempt
@require_http_methods(["POST"])
@require_auth
@require_role("admin", "teacher")
def create_test(request):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
 
    for f in ["groupId", "teacherId", "title", "questions"]:
        if not body.get(f):
            return json_response({"error": f"{f} majburiy"}, 400)
 
    with connection.cursor() as cursor:
        cursor.execute(
            """INSERT INTO tests (group_id, subject_id, teacher_id, title, questions)
               VALUES (%s,%s,%s,%s,%s::jsonb) RETURNING id""",
            [body["groupId"], body.get("subjectId"), body["teacherId"],
             body["title"], json.dumps(body["questions"])],
        )
        test_id = cursor.fetchone()[0]
 
    log_action(request, "create_test", body["title"])
    rows = test_base_query("t.id=%s", [test_id])
    r = rows[0]
    return json_response({
        "id": r["id"], "groupId": r["group_id"], "subjectId": r["subject_id"],
        "teacherId": r["teacher_id"], "title": r["title"],
        "questions": r["questions"], "createdAt": r["created_at"],
    }, 201)
 
 
@csrf_exempt
@require_http_methods(["GET"])
@require_auth
def get_test(request, pk):
    rows = test_base_query("t.id=%s", [pk])
    if not rows:
        return json_response({"error": "Test not found"}, 404)
    r = rows[0]
    return json_response({
        "id": r["id"], "groupId": r["group_id"], "subjectId": r["subject_id"],
        "teacherId": r["teacher_id"], "title": r["title"],
        "questions": r["questions"], "createdAt": r["created_at"],
    })
 
 
@csrf_exempt
@require_http_methods(["PATCH"])
@require_auth
@require_role("admin", "teacher")
def update_test(request, pk):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
 
    updates = {}
    if "title" in body: updates["title"] = body["title"]
    if "groupId" in body: updates["group_id"] = body["groupId"]
    if "subjectId" in body: updates["subject_id"] = body["subjectId"]
 
    params = list(updates.values())
    set_parts = [f"{k}=%s" for k in updates]
 
    if "questions" in body:
        set_parts.append("questions=%s::jsonb")
        params.append(json.dumps(body["questions"]))
 
    if not set_parts:
        return json_response({"error": "No fields to update"}, 400)
 
    set_clause = ", ".join(set_parts)
    params.append(pk)
    with connection.cursor() as cursor:
        cursor.execute(
            f"UPDATE tests SET {set_clause} WHERE id=%s RETURNING id", params
        )
        row = cursor.fetchone()
    if not row:
        return json_response({"error": "Test not found"}, 404)
 
    log_action(request, "update_test", str(pk))
    rows = test_base_query("t.id=%s", [pk])
    r = rows[0]
    return json_response({
        "id": r["id"], "groupId": r["group_id"], "subjectId": r["subject_id"],
        "teacherId": r["teacher_id"], "title": r["title"],
        "questions": r["questions"], "createdAt": r["created_at"],
    })
 
 
@csrf_exempt
@require_http_methods(["DELETE"])
@require_auth
@require_role("admin", "teacher")
def delete_test(request, pk):
    with connection.cursor() as cursor:
        cursor.execute("DELETE FROM tests WHERE id=%s RETURNING title", [pk])
        row = cursor.fetchone()
    if not row:
        return json_response({"error": "Test not found"}, 404)
    log_action(request, "delete_test", row[0])
    return HttpResponse(status=204)
 
 
@csrf_exempt
@require_http_methods(["GET"])
@require_auth
@require_role("student")
def take_test(request, pk):
    with connection.cursor() as cursor:
        cursor.execute("SELECT id, title, questions FROM tests WHERE id=%s", [pk])
        row = cursor.fetchone()
    if not row:
        return json_response({"error": "Test not found"}, 404)
 
    # Check already submitted
    with connection.cursor() as cursor:
        cursor.execute("SELECT id FROM students WHERE user_id=%s", [request.user_obj["id"]])
        sr = cursor.fetchone()
    student_id = sr[0] if sr else None
 
    if student_id:
        with connection.cursor() as cursor:
            cursor.execute(
                "SELECT id FROM test_submissions WHERE test_id=%s AND student_id=%s",
                [pk, student_id],
            )
            existing = cursor.fetchone()
        if existing:
            return json_response({"error": "Test allaqachon topshirilgan"}, 409)
 
    # Return questions without correct answers
    questions = row[2] if row[2] else []
    sanitized = [
        {"question": q["question"], "options": q["options"]}
        for q in questions
    ]
    return json_response({"id": row[0], "title": row[1], "questions": sanitized})
 
 
@csrf_exempt
@require_http_methods(["POST"])
@require_auth
@require_role("student")
def submit_test(request, pk):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
 
    answers = body.get("answers", [])
    with connection.cursor() as cursor:
        cursor.execute("SELECT questions FROM tests WHERE id=%s", [pk])
        row = cursor.fetchone()
    if not row:
        return json_response({"error": "Test not found"}, 404)
 
    questions = row[0] or []
    score = sum(
        1 for i, q in enumerate(questions)
        if i < len(answers) and answers[i] == q.get("correctIndex")
    )
 
    with connection.cursor() as cursor:
        cursor.execute("SELECT id FROM students WHERE user_id=%s", [request.user_obj["id"]])
        sr = cursor.fetchone()
    student_id = body.get("studentId") or (sr[0] if sr else None)
 
    if not student_id:
        return json_response({"error": "studentId topilmadi"}, 400)
 
    with connection.cursor() as cursor:
        cursor.execute(
            """INSERT INTO test_submissions (test_id, student_id, answers, score, submitted_at)
               VALUES (%s,%s,%s::jsonb,%s,NOW())
               ON CONFLICT (test_id, student_id) DO NOTHING
               RETURNING id""",
            [pk, student_id, json.dumps(answers), score],
        )
        row = cursor.fetchone()
 
    if not row:
        return json_response({"error": "Test allaqachon topshirilgan"}, 409)
 
    log_action(request, "submit_test", f"test {pk} score={score}")
    return json_response({"testId": pk, "studentId": student_id, "score": score}, 201)
 
 
@csrf_exempt
@require_http_methods(["GET"])
@require_auth
def test_submissions(request, pk):
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT ts.id, ts.test_id, ts.student_id,
                      u.first_name, u.last_name, ts.score, ts.submitted_at
               FROM test_submissions ts
               JOIN students st ON st.id=ts.student_id
               JOIN users u ON u.id=st.user_id
               WHERE ts.test_id=%s ORDER BY ts.score DESC""",
            [pk],
        )
        rows = cursor.fetchall()
    return json_response([
        {
            "id": r[0], "testId": r[1], "studentId": r[2],
            "studentName": f"{r[3]} {r[4]}", "score": r[5], "submittedAt": r[6],
        }
        for r in rows
    ])
 
 
@csrf_exempt
@require_http_methods(["POST"])
@require_auth
@require_role("admin", "teacher")
def generate_test_ai(request):
    """AI yordamida test savollari generatsiya qiladi (saqlamaydi — faqat
    ko'rib chiqish uchun qaytaradi; keyin create_test orqali saqlanadi)."""
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
 
    title = (body.get("title") or "").strip()
    if not title:
        return json_response({"error": "title majburiy"}, 400)
 
    num_questions = body.get("questionCount") or body.get("numQuestions") or 10
    try:
        num_questions = int(num_questions)
    except (TypeError, ValueError):
        num_questions = 10
    num_questions = max(1, min(num_questions, 20))
 
    # Foydalanuvchi kiritgan mavzular — frontend "topics" (massiv yoki matn)
    # yoki "topic" nomi bilan yuborishi mumkin, ikkalasini ham qo'llab-quvvatlaymiz.
    raw_topics = body.get("topics") or body.get("topic") or ""
    if isinstance(raw_topics, list):
        topics = ", ".join(str(t).strip() for t in raw_topics if str(t).strip())
    else:
        topics = str(raw_topics).strip()
 
    questions = generate_lesson_quiz(
        title, body.get("textContent", ""), num_questions, topics=topics
    )
    if not questions:
        err = ai.LAST_ERROR or {}
        status = err.get("status")
        if status == 429:
            msg = "Gemini AI juda ko'p so'rov qabul qildi (limit). Bir necha soniyadan so'ng qayta urinib ko'ring."
        elif status == "no_key":
            msg = "GEMINI_API_KEY sozlanmagan. Administrator bilan bog'laning."
        elif status in (403,):
            msg = "Gemini API kaliti noto'g'ri yoki ruxsat yo'q."
        elif status in (500, 503):
            msg = "Gemini AI xizmati vaqtincha ishlamayapti. Birozdan so'ng qayta urinib ko'ring."
        else:
            msg = "AI savol generatsiya qila olmadi. Qayta urinib ko'ring."
        return json_response({"error": msg, "detail": err.get("message")}, 502)
 
    return json_response({"questions": questions})