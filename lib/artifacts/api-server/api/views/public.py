from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from django.db import connection
from api.utils import fetchall_dict, json_response


@csrf_exempt
@require_http_methods(["GET"])
def public_stats(request):
    with connection.cursor() as cursor:
        cursor.execute("SELECT COUNT(*)::int FROM students")
        total_students = cursor.fetchone()[0]
        cursor.execute("SELECT COUNT(*)::int FROM teachers")
        total_teachers = cursor.fetchone()[0]
        cursor.execute("SELECT COUNT(*)::int FROM groups")
        total_groups = cursor.fetchone()[0]
        cursor.execute("SELECT COUNT(DISTINCT (group_id, date))::int FROM attendance")
        lessons_held = cursor.fetchone()[0]
        cursor.execute("SELECT COUNT(*)::int FROM exams")
        exams_held = cursor.fetchone()[0]
        cursor.execute("SELECT COUNT(*)::int FROM groups WHERE end_date IS NOT NULL AND end_date < NOW()")
        total_graduates = cursor.fetchone()[0]

    return json_response({
        "totalStudents": total_students, "totalTeachers": total_teachers,
        "totalGroups": total_groups, "totalGraduates": total_graduates,
        "lessonsHeld": lessons_held, "examsHeld": exams_held,
    })


@csrf_exempt
@require_http_methods(["GET"])
def public_top_students(request):
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT st.id, u.first_name, u.last_name, COALESCE(xp.xp, 0) as xp
               FROM students st JOIN users u ON u.id=st.user_id
               LEFT JOIN student_xp xp ON xp.student_id=st.id
               ORDER BY xp DESC LIMIT 10"""
        )
        rows = cursor.fetchall()
    return json_response([
        {"rank": i+1, "studentId": r[0], "firstName": r[1], "lastName": r[2], "xp": r[3], "score": float(r[3])}
        for i, r in enumerate(rows)
    ])


@csrf_exempt
@require_http_methods(["GET"])
def public_top_teachers(request):
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT t.id, u.first_name, u.last_name, s.name as subject_name,
                      (SELECT COUNT(*)::int FROM groups g WHERE g.teacher_id=t.id) as group_count
               FROM teachers t JOIN users u ON u.id=t.user_id
               LEFT JOIN subjects s ON s.id=t.subject_id
               ORDER BY group_count DESC LIMIT 10"""
        )
        rows = cursor.fetchall()
    return json_response([
        {"rank": i+1, "teacherId": r[0], "firstName": r[1], "lastName": r[2],
         "subjectName": r[3], "groupCount": r[4]}
        for i, r in enumerate(rows)
    ])


@csrf_exempt
@require_http_methods(["GET"])
def public_news(request):
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT id, title, content, image_url, created_at FROM news ORDER BY created_at DESC LIMIT 6"
        )
        rows = cursor.fetchall()
    return json_response([
        {"id": r[0], "title": r[1], "content": r[2], "imageUrl": r[3], "createdAt": r[4]}
        for r in rows
    ])


@csrf_exempt
@require_http_methods(["GET"])
def public_events(request):
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT id, title, description, event_date, location, created_at FROM events ORDER BY event_date LIMIT 6"
        )
        rows = cursor.fetchall()
    return json_response([
        {"id": r[0], "title": r[1], "description": r[2], "eventDate": r[3],
         "location": r[4], "createdAt": r[5]}
        for r in rows
    ])
