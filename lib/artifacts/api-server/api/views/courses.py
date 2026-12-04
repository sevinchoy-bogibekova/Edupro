
import json as _json
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from django.db import connection
from django.http import HttpResponse
from api.utils import require_auth, require_role, fetchall_dict, json_response, log_action
from api.ai import generate_lesson_summary, generate_lesson_quiz
 
 
# ── MY COURSES (Student) ─────────────────────────────────────────
 
@csrf_exempt
@require_http_methods(["GET"])
@require_auth
@require_role("student")
def my_courses(request):
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT st.id, st.group_id FROM students st
               LEFT JOIN groups g ON g.id=st.group_id
               WHERE st.user_id=%s AND COALESCE(g.active, FALSE)=TRUE""",
            [request.user_obj["id"]],
        )
        sr = cursor.fetchone()
    if not sr or not sr[1]:
        return json_response(None)
    student_id, group_id = sr[0], sr[1]
 
    # One course per group (take the first one linked via course_groups).
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT c.id, c.title, c.description, c.image_url, c.total_days, c.schedule, g.name
               FROM courses c
               JOIN course_groups cg ON cg.course_id=c.id
               JOIN groups g ON g.id=cg.group_id
               WHERE cg.group_id=%s
               ORDER BY c.created_at LIMIT 1""",
            [group_id],
        )
        c = cursor.fetchone()
    if not c:
        return json_response(None)
    course_id = c[0]
 
    with connection.cursor() as cursor:
        cursor.execute(
            'SELECT id, title, "order" FROM course_modules WHERE course_id=%s ORDER BY "order", id',
            [course_id],
        )
        modules_raw = cursor.fetchall()
 
    with connection.cursor() as cursor:
        cursor.execute("SELECT lesson_id FROM lesson_progress WHERE student_id=%s", [student_id])
        completed_ids = {r[0] for r in cursor.fetchall()}
 
    modules = []
    all_lessons = []
    for m in modules_raw:
        with connection.cursor() as cursor:
            cursor.execute(
                'SELECT id, title, description, duration_min, "order", is_locked FROM lessons WHERE module_id=%s ORDER BY "order", id',
                [m[0]],
            )
            lessons_raw = cursor.fetchall()
        lessons = [
            {
                "id": l[0], "moduleId": m[0], "title": l[1], "description": l[2],
                "durationMin": l[3], "order": l[4], "isLocked": l[5],
                "isCompleted": l[0] in completed_ids,
            }
            for l in lessons_raw
        ]
        modules.append({"id": m[0], "courseId": course_id, "title": m[1], "order": m[2], "lessons": lessons})
        all_lessons.extend(lessons)
 
    total_lessons = len(all_lessons)
    completed_lessons = len([l for l in all_lessons if l["isCompleted"]])
    progress_percent = round(completed_lessons / total_lessons * 100) if total_lessons else 0
    next_lesson = next((l for l in all_lessons if not l["isCompleted"] and not l["isLocked"]), None)
 
    return json_response({
        "id": course_id, "groupId": group_id, "title": c[1], "description": c[2],
        "imageUrl": c[3], "totalDays": c[4], "schedule": c[5], "groupName": c[6],
        "modules": modules, "totalLessons": total_lessons, "completedLessons": completed_lessons,
        "progressPercent": progress_percent, "nextLesson": next_lesson,
    })
 
 
# ── STUDENT COURSE DETAIL ─────────────────────────────────────────
 
@csrf_exempt
@require_http_methods(["GET"])
@require_auth
@require_role("student")
def student_course_detail(request, course_id):
    with connection.cursor() as cursor:
        cursor.execute("SELECT id FROM students WHERE user_id=%s", [request.user_obj["id"]])
        sr = cursor.fetchone()
    if not sr:
        return json_response({"error": "Student not found"}, 404)
    student_id = sr[0]
 
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT id, title, description, image_url FROM courses WHERE id=%s", [course_id]
        )
        c = cursor.fetchone()
    if not c:
        return json_response({"error": "Course not found"}, 404)
 
    # Modules + lessons
    with connection.cursor() as cursor:
        cursor.execute(
            'SELECT id, title, "order" FROM course_modules WHERE course_id=%s ORDER BY "order", id',
            [course_id],
        )
        modules_raw = cursor.fetchall()
 
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT lesson_id FROM lesson_progress WHERE student_id=%s", [student_id]
        )
        completed_ids = {r[0] for r in cursor.fetchall()}
 
    modules = []
    for m in modules_raw:
        with connection.cursor() as cursor:
            cursor.execute(
                '''SELECT id, title, description, duration_min, "order", is_locked,
                          video_url, text_content, test_id, is_online
                   FROM lessons WHERE module_id=%s ORDER BY "order", id''',
                [m[0]],
            )
            lessons_raw = cursor.fetchall()
        lessons = [
            {
                "id": l[0], "title": l[1], "description": l[2], "durationMin": l[3],
                "order": l[4], "isLocked": l[5], "videoUrl": l[6],
                "textContent": l[7], "testId": l[8], "isOnline": l[9],
                "isCompleted": l[0] in completed_ids,
            }
            for l in lessons_raw
        ]
        modules.append({"id": m[0], "title": m[1], "order": m[2], "lessons": lessons})
 
    return json_response({
        "id": c[0], "title": c[1], "description": c[2], "imageUrl": c[3],
        "modules": modules,
    })
 
 
# ── ALL COURSES (Admin) ───────────────────────────────────────────
 
@csrf_exempt
@require_http_methods(["GET"])
@require_auth
def all_courses(request):
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT id, title, description, image_url, total_days, schedule, created_at FROM courses ORDER BY created_at DESC"
        )
        rows = fetchall_dict(cursor)
 
    result = []
    for r in rows:
        with connection.cursor() as cursor:
            cursor.execute(
                """SELECT g.id, g.name FROM groups g
                   JOIN course_groups cg ON cg.group_id=g.id
                   WHERE cg.course_id=%s ORDER BY g.name""",
                [r["id"]],
            )
            groups = [{"id": gr[0], "name": gr[1]} for gr in cursor.fetchall()]
            cursor.execute(
                """SELECT cm.id, cm.title, cm."order",
                          (SELECT json_agg(
                            json_build_object(
                              'id', l.id, 'title', l.title, 'description', l.description,
                              'durationMin', l.duration_min, 'order', l."order",
                              'isLocked', l.is_locked, 'videoUrl', l.video_url,
                              'textContent', l.text_content, 'testId', l.test_id,
                              'isOnline', l.is_online
                            ) ORDER BY l."order", l.id)
                           FROM lessons l WHERE l.module_id=cm.id) as lessons
                   FROM course_modules cm WHERE cm.course_id=%s ORDER BY cm."order", cm.id""",
                [r["id"]],
            )
            modules = [
                {"id": m[0], "title": m[1], "order": m[2], "lessons": m[3] or []}
                for m in cursor.fetchall()
            ]
        result.append({
            "id": r["id"], "title": r["title"],
            "description": r["description"], "imageUrl": r["image_url"],
            "totalDays": r["total_days"], "schedule": r["schedule"],
            "createdAt": r["created_at"],
            "groups": groups,
            "groupIds": [g["id"] for g in groups],
            "groupId": groups[0]["id"] if groups else None,
            "groupName": ", ".join(g["name"] for g in groups) if groups else None,
            "modules": modules,
        })
    return json_response(result)
 
 
# ── CREATE COURSE ─────────────────────────────────────────────────
 
@csrf_exempt
@require_http_methods(["POST"])
@require_auth
@require_role("admin")
def create_course(request):
    try:
        body = _json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
    if not body.get("title"):
        return json_response({"error": "title majburiy"}, 400)
 
    group_ids = body.get("groupIds", [])
    if not isinstance(group_ids, list):
        group_ids = [group_ids] if group_ids else []
 
    with connection.cursor() as cursor:
        cursor.execute(
            "INSERT INTO courses (title, description, image_url, total_days, schedule) VALUES (%s,%s,%s,%s,%s) RETURNING id",
            [body["title"], body.get("description"), body.get("imageUrl"),
             body.get("totalDays"), body.get("schedule")],
        )
        cid = cursor.fetchone()[0]
        for gid in group_ids:
            cursor.execute(
                "INSERT INTO course_groups (course_id, group_id) VALUES (%s,%s) ON CONFLICT DO NOTHING",
                [cid, gid],
            )
 
    with connection.cursor() as cursor:
        cursor.execute("SELECT id, title, description, image_url, total_days, schedule, created_at FROM courses WHERE id=%s", [cid])
        r = cursor.fetchone()
        cursor.execute(
            "SELECT g.id, g.name FROM groups g JOIN course_groups cg ON cg.group_id=g.id WHERE cg.course_id=%s",
            [cid],
        )
        groups = [{"id": gr[0], "name": gr[1]} for gr in cursor.fetchall()]
 
    log_action(request, "create_course", body["title"])

    return json_response({
        "id": r[0], "title": r[1], "description": r[2], "imageUrl": r[3],
        "totalDays": r[4], "schedule": r[5], "createdAt": r[6],
        "groups": groups, "groupIds": [g["id"] for g in groups],
        "groupId": groups[0]["id"] if groups else None,
        "groupName": ", ".join(g["name"] for g in groups) if groups else None,
        "modules": [],
    }, 201)
 
 
# ── UPDATE COURSE ─────────────────────────────────────────────────
 
@csrf_exempt
@require_http_methods(["PATCH"])
@require_auth
@require_role("admin")
def update_course(request, pk):
    try:
        body = _json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
 
    field_map = {"title": "title", "description": "description", "imageUrl": "image_url",
                 "totalDays": "total_days", "schedule": "schedule"}
    updates = {field_map[k]: v for k, v in body.items() if k in field_map}
    if updates:
        set_clause = ", ".join(f"{k}=%s" for k in updates)
        with connection.cursor() as cursor:
            cursor.execute(f"UPDATE courses SET {set_clause} WHERE id=%s RETURNING id", list(updates.values()) + [pk])
            if not cursor.fetchone():
                return json_response({"error": "Course not found"}, 404)
 
    if "groupIds" in body:
        group_ids = body["groupIds"] if isinstance(body["groupIds"], list) else []
        with connection.cursor() as cursor:
            cursor.execute("DELETE FROM course_groups WHERE course_id=%s", [pk])
            for gid in group_ids:
                cursor.execute(
                    "INSERT INTO course_groups (course_id, group_id) VALUES (%s,%s) ON CONFLICT DO NOTHING",
                    [pk, gid],
                )
 
    with connection.cursor() as cursor:
        cursor.execute("SELECT id, title, description, image_url, total_days, schedule, created_at FROM courses WHERE id=%s", [pk])
        r = cursor.fetchone()
        cursor.execute(
            "SELECT g.id, g.name FROM groups g JOIN course_groups cg ON cg.group_id=g.id WHERE cg.course_id=%s", [pk]
        )
        groups = [{"id": gr[0], "name": gr[1]} for gr in cursor.fetchall()]
 
    log_action(request, "update_course", f"{r[1]} tahrirlandi")

    return json_response({
        "id": r[0], "title": r[1], "description": r[2], "imageUrl": r[3],
        "totalDays": r[4], "schedule": r[5], "createdAt": r[6],
        "groups": groups, "groupIds": [g["id"] for g in groups],
        "groupId": groups[0]["id"] if groups else None,
        "groupName": ", ".join(g["name"] for g in groups) if groups else None,
    })
 
 
# ── DELETE COURSE ─────────────────────────────────────────────────
 
@csrf_exempt
@require_http_methods(["DELETE"])
@require_auth
@require_role("admin")
def delete_course(request, pk):
    with connection.cursor() as cursor:
        cursor.execute("DELETE FROM courses WHERE id=%s RETURNING id, title", [pk])
        row = cursor.fetchone()
        if not row:
            return json_response({"error": "Course not found"}, 404)
    log_action(request, "delete_course", row[1])
    return HttpResponse(status=204)
 
 
# ── MODULES ───────────────────────────────────────────────────────
 
@csrf_exempt
@require_http_methods(["POST"])
@require_auth
@require_role("admin")
def create_module(request, course_id):
    try:
        body = _json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
    if not body.get("title"):
        return json_response({"error": "title majburiy"}, 400)
    with connection.cursor() as cursor:
        cursor.execute(
            'INSERT INTO course_modules (course_id, title, "order") VALUES (%s,%s,%s) RETURNING id, course_id, title, "order"',
            [course_id, body["title"], body.get("order", 0)],
        )
        r = cursor.fetchone()
    log_action(request, "create_module", f"{body['title']} (kurs ID {course_id})")
    return json_response({"id": r[0], "courseId": r[1], "title": r[2], "order": r[3]}, 201)
 
 
@csrf_exempt
@require_http_methods(["PATCH"])
@require_auth
@require_role("admin")
def update_module(request, module_id):
    try:
        body = _json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
    field_map = {"title": "title", "order": '"order"'}
    updates = {field_map[k]: v for k, v in body.items() if k in field_map}
    if not updates:
        return json_response({"error": "No fields"}, 400)
    set_clause = ", ".join(f"{k}=%s" for k in updates)
    with connection.cursor() as cursor:
        cursor.execute(
            f'UPDATE course_modules SET {set_clause} WHERE id=%s RETURNING id, course_id, title, "order"',
            list(updates.values()) + [module_id],
        )
        r = cursor.fetchone()
    if not r:
        return json_response({"error": "Module not found"}, 404)
    log_action(request, "update_module", f"{r[2]} tahrirlandi")
    return json_response({"id": r[0], "courseId": r[1], "title": r[2], "order": r[3]})
 
 
@csrf_exempt
@require_http_methods(["DELETE"])
@require_auth
@require_role("admin")
def delete_module(request, module_id):
    with connection.cursor() as cursor:
        cursor.execute("DELETE FROM course_modules WHERE id=%s RETURNING id, title", [module_id])
        row = cursor.fetchone()
        if not row:
            return json_response({"error": "Module not found"}, 404)
    log_action(request, "delete_module", row[1])
    return HttpResponse(status=204)
 
 
# ── LESSONS ───────────────────────────────────────────────────────
 
@csrf_exempt
@require_http_methods(["GET"])
@require_auth
def get_lesson(request, lesson_id):
    user = request.user_obj
    with connection.cursor() as cursor:
        cursor.execute(
            '''SELECT id, module_id, title, description, duration_min, "order",
                      is_locked, video_url, text_content, test_id, is_online
               FROM lessons WHERE id=%s''',
            [lesson_id],
        )
        r = cursor.fetchone()
    if not r:
        return json_response({"error": "Lesson not found"}, 404)
 
    lesson = {
        "id": r[0], "moduleId": r[1], "title": r[2], "description": r[3],
        "durationMin": r[4], "order": r[5], "isLocked": r[6], "videoUrl": r[7],
        "textContent": r[8], "testId": r[9], "isOnline": r[10],
        "isCompleted": False,
    }
 
    if user["role"] == "student":
        with connection.cursor() as cursor:
            cursor.execute("SELECT id FROM students WHERE user_id=%s", [user["id"]])
            sr = cursor.fetchone()
        if sr:
            with connection.cursor() as cursor:
                cursor.execute(
                    "SELECT id FROM lesson_progress WHERE student_id=%s AND lesson_id=%s",
                    [sr[0], lesson_id],
                )
                lesson["isCompleted"] = cursor.fetchone() is not None
            # Check quiz submission
            with connection.cursor() as cursor:
                cursor.execute(
                    "SELECT score, total_questions, xp_earned FROM lesson_quiz_submissions WHERE student_id=%s AND lesson_id=%s",
                    [sr[0], lesson_id],
                )
                qr = cursor.fetchone()
            if qr:
                lesson["quizSubmission"] = {"score": qr[0], "totalQuestions": qr[1], "xpEarned": qr[2]}
 
    return json_response(lesson)
 
 
@csrf_exempt
@require_http_methods(["POST"])
@require_auth
@require_role("admin")
def create_lesson(request, module_id):
    try:
        body = _json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
    if not body.get("title"):
        return json_response({"error": "title majburiy"}, 400)
    with connection.cursor() as cursor:
        cursor.execute(
            '''INSERT INTO lessons (module_id, title, description, duration_min, "order",
                                    is_locked, video_url, text_content, test_id, is_online)
               VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
               RETURNING id, module_id, title, description, duration_min, "order",
                         is_locked, video_url, text_content, test_id, is_online''',
            [module_id, body["title"], body.get("description"), body.get("durationMin", 45),
             body.get("order", 0), body.get("isLocked", False), body.get("videoUrl"),
             body.get("textContent"), body.get("testId"), body.get("isOnline", False)],
        )
        r = cursor.fetchone()
    log_action(request, "create_lesson", f"{body['title']} (modul ID {module_id})")
    return json_response({
        "id": r[0], "moduleId": r[1], "title": r[2], "description": r[3],
        "durationMin": r[4], "order": r[5], "isLocked": r[6], "videoUrl": r[7],
        "textContent": r[8], "testId": r[9], "isOnline": r[10],
    }, 201)
 
 
@csrf_exempt
@require_http_methods(["PATCH"])
@require_auth
@require_role("admin")
def update_lesson(request, lesson_id):
    try:
        body = _json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
    field_map = {
        "title": "title", "description": "description", "durationMin": "duration_min",
        "order": '"order"', "isLocked": "is_locked", "videoUrl": "video_url",
        "textContent": "text_content", "testId": "test_id", "isOnline": "is_online",
    }
    updates = {field_map[k]: v for k, v in body.items() if k in field_map}
    if not updates:
        return json_response({"error": "No fields"}, 400)
    set_clause = ", ".join(f"{k}=%s" for k in updates)
    with connection.cursor() as cursor:
        cursor.execute(
            f'''UPDATE lessons SET {set_clause} WHERE id=%s
               RETURNING id, module_id, title, description, duration_min, "order",
                         is_locked, video_url, text_content, test_id, is_online''',
            list(updates.values()) + [lesson_id],
        )
        r = cursor.fetchone()
    if not r:
        return json_response({"error": "Lesson not found"}, 404)
    # Clear cached AI content if text changed
    if "textContent" in body or "videoUrl" in body:
        with connection.cursor() as cursor:
            cursor.execute("DELETE FROM lesson_ai_content WHERE lesson_id=%s", [lesson_id])
    log_action(request, "update_lesson", f"{r[2]} tahrirlandi")
    return json_response({
        "id": r[0], "moduleId": r[1], "title": r[2], "description": r[3],
        "durationMin": r[4], "order": r[5], "isLocked": r[6], "videoUrl": r[7],
        "textContent": r[8], "testId": r[9], "isOnline": r[10],
    })
 
 
@csrf_exempt
@require_http_methods(["DELETE"])
@require_auth
@require_role("admin")
def delete_lesson(request, lesson_id):
    with connection.cursor() as cursor:
        cursor.execute("DELETE FROM lessons WHERE id=%s RETURNING id, title", [lesson_id])
        row = cursor.fetchone()
        if not row:
            return json_response({"error": "Lesson not found"}, 404)
    log_action(request, "delete_lesson", row[1])
    return HttpResponse(status=204)
 
 
# ── COMPLETE LESSON ───────────────────────────────────────────────
 
@csrf_exempt
@require_http_methods(["POST"])
@require_auth
@require_role("student")
def complete_lesson(request, lesson_id):
    with connection.cursor() as cursor:
        cursor.execute("SELECT id FROM students WHERE user_id=%s", [request.user_obj["id"]])
        sr = cursor.fetchone()
    if not sr:
        return json_response({"error": "Student topilmadi"}, 404)
    student_id = sr[0]
 
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT id FROM lesson_progress WHERE student_id=%s AND lesson_id=%s",
            [student_id, lesson_id],
        )
        if cursor.fetchone():
            return json_response({"alreadyCompleted": True, "xpEarned": 0})
 
    with connection.cursor() as cursor:
        cursor.execute(
            "INSERT INTO lesson_progress (student_id, lesson_id) VALUES (%s,%s) ON CONFLICT DO NOTHING",
            [student_id, lesson_id],
        )
 
    # Add 10 XP for completing a lesson
    xp_earned = 10
    try:
        with connection.cursor() as cursor:
            cursor.execute(
                """INSERT INTO student_xp (student_id, xp, updated_at)
                   VALUES (%s, %s, NOW())
                   ON CONFLICT (student_id) DO UPDATE SET xp = student_xp.xp + EXCLUDED.xp, updated_at = NOW()""",
                [student_id, xp_earned],
            )
    except Exception:
        pass
 
    # Check if lesson has a testId (linked test) OR should generate AI quiz
    with connection.cursor() as cursor:
        cursor.execute("SELECT test_id, title FROM lessons WHERE id=%s", [lesson_id])
        lesson_row = cursor.fetchone()
    has_test = lesson_row and lesson_row[0]

    log_action(
        request, "complete_lesson",
        f"{lesson_row[1] if lesson_row else lesson_id} yakunlandi (+{xp_earned} XP)",
    )
 
    return json_response({
        "alreadyCompleted": False,
        "xpEarned": xp_earned,
        "hasLinkedTest": bool(has_test),
        "testId": lesson_row[0] if has_test else None,
    })
 
 
# ── AI CONTENT FOR LESSON ─────────────────────────────────────────
 
@csrf_exempt
@require_http_methods(["GET"])
@require_auth
def get_lesson_ai(request, lesson_id):
    """Return AI summary + quiz. Generates on first call (cached in DB)."""
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT id, title, description, text_content FROM lessons WHERE id=%s", [lesson_id]
        )
        lesson = cursor.fetchone()
    if not lesson:
        return json_response({"error": "Lesson not found"}, 404)
 
    # Return cached content if exists
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT summary, quiz FROM lesson_ai_content WHERE lesson_id=%s", [lesson_id]
        )
        cached = cursor.fetchone()
    if cached:
        return json_response({
            "lessonId": lesson_id,
            "summary": cached[0],
            "quiz": cached[1] or [],
            "generated": False,
        })
 
    # Generate
    _, title, description, text_content = lesson
    import os
    if not os.environ.get("GEMINI_API_KEY"):
        return json_response({"lessonId": lesson_id, "summary": None, "quiz": [], "generated": False})
 
    summary = generate_lesson_summary(title or "", description or "", text_content or "")
    quiz = generate_lesson_quiz(title or "", text_content or "", num_questions=10)
 
    if summary or quiz:
        quiz_json = _json.dumps(quiz)
        with connection.cursor() as cursor:
            cursor.execute(
                """INSERT INTO lesson_ai_content (lesson_id, summary, quiz)
                   VALUES (%s, %s, %s::jsonb)
                   ON CONFLICT (lesson_id) DO UPDATE
                   SET summary=EXCLUDED.summary, quiz=EXCLUDED.quiz, generated_at=NOW()""",
                [lesson_id, summary or None, quiz_json],
            )
 
    return json_response({
        "lessonId": lesson_id,
        "summary": summary or None,
        "quiz": quiz,
        "generated": True,
    })
 
 
# ── SUBMIT AI QUIZ ────────────────────────────────────────────────
 
@csrf_exempt
@require_http_methods(["POST"])
@require_auth
@require_role("student")
def submit_lesson_quiz(request, lesson_id):
    try:
        body = _json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
 
    answers = body.get("answers", [])
 
    with connection.cursor() as cursor:
        cursor.execute("SELECT id FROM students WHERE user_id=%s", [request.user_obj["id"]])
        sr = cursor.fetchone()
    if not sr:
        return json_response({"error": "Student topilmadi"}, 404)
    student_id = sr[0]
 
    # Check previous submission
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT score, total_questions, xp_earned FROM lesson_quiz_submissions WHERE student_id=%s AND lesson_id=%s",
            [student_id, lesson_id],
        )
        existing = cursor.fetchone()
    if existing:
        return json_response({
            "alreadySubmitted": True,
            "score": existing[0], "totalQuestions": existing[1], "xpEarned": existing[2],
            "percentage": round(existing[0] / existing[1] * 100) if existing[1] else 0,
        })
 
    # Get quiz
    with connection.cursor() as cursor:
        cursor.execute("SELECT quiz FROM lesson_ai_content WHERE lesson_id=%s", [lesson_id])
        row = cursor.fetchone()
    if not row or not row[0]:
        return json_response({"error": "Quiz topilmadi"}, 404)
 
    quiz = row[0] if isinstance(row[0], list) else []
    total = len(quiz)
    if total == 0:
        return json_response({"error": "Savollar topilmadi"}, 404)
 
    score = sum(
        1 for i, q in enumerate(quiz)
        if i < len(answers) and answers[i] == q.get("correctIndex")
    )
    xp_earned = score * 10
 
    with connection.cursor() as cursor:
        cursor.execute(
            """INSERT INTO lesson_quiz_submissions (lesson_id, student_id, score, total_questions, xp_earned)
               VALUES (%s,%s,%s,%s,%s)
               ON CONFLICT (lesson_id, student_id) DO NOTHING""",
            [lesson_id, student_id, score, total, xp_earned],
        )
 
    # Add XP
    try:
        with connection.cursor() as cursor:
            cursor.execute(
                """INSERT INTO student_xp (student_id, xp, updated_at) VALUES (%s,%s,NOW())
                   ON CONFLICT (student_id) DO UPDATE SET xp=student_xp.xp+EXCLUDED.xp, updated_at=NOW()""",
                [student_id, xp_earned],
            )
    except Exception:
        pass

    log_action(request, "submit_lesson_quiz",
               f"dars {lesson_id} testi: {score}/{total} (+{xp_earned} XP)")

    return json_response({
        "alreadySubmitted": False,
        "score": score, "totalQuestions": total,
        "xpEarned": xp_earned,
        "percentage": round(score / total * 100) if total else 0,
    })
 