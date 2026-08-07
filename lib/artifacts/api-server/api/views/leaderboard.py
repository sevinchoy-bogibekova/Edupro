from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from django.db import connection
from api.utils import require_auth, json_response


def student_rankings():
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT st.id, u.first_name, u.last_name, u.photo_url,
                      g.name as group_name,
                      COALESCE(xp.xp, 0) as xp,
                      (SELECT COUNT(*) FROM attendance a
                       WHERE a.student_id=st.id AND a.status IN ('present','late')) as attend_count,
                      (SELECT COUNT(*) FROM homework_submissions hs
                       WHERE hs.student_id=st.id AND hs.status='completed') as hw_done,
                      (SELECT ROUND(AVG(gr.value)::numeric, 1) FROM grades gr WHERE gr.student_id=st.id) as avg_grade
               FROM students st
               JOIN users u ON u.id=st.user_id
               LEFT JOIN groups g ON g.id=st.group_id
               LEFT JOIN student_xp xp ON xp.student_id=st.id
               ORDER BY xp DESC, avg_grade DESC NULLS LAST""",
        )
        rows = cursor.fetchall()
    return [
        {
            "rank": i + 1, "studentId": r[0],
            "firstName": r[1], "lastName": r[2], "photoUrl": r[3],
            "groupName": r[4], "xp": r[5] or 0,
            "attendanceCount": r[6] or 0, "homeworkDone": r[7] or 0,
            "avgGrade": float(r[8]) if r[8] else None,
        }
        for i, r in enumerate(rows)
    ]


def teacher_rankings():
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT t.id, u.first_name, u.last_name, u.photo_url, s.name as subject_name,
                      (SELECT COUNT(*) FROM groups g WHERE g.teacher_id=t.id) as group_count,
                      (SELECT COUNT(*) FROM homework h WHERE h.teacher_id=t.id) as hw_count
               FROM teachers t
               JOIN users u ON u.id=t.user_id
               LEFT JOIN subjects s ON s.id=t.subject_id
               ORDER BY group_count DESC, hw_count DESC"""
        )
        rows = cursor.fetchall()
    return [
        {
            "rank": i + 1, "teacherId": r[0],
            "firstName": r[1], "lastName": r[2], "photoUrl": r[3],
            "subjectName": r[4], "groupCount": r[5] or 0, "hwCount": r[6] or 0,
        }
        for i, r in enumerate(rows)
    ]


@csrf_exempt
@require_http_methods(["GET"])
@require_auth
def leaderboard_students(request):
    return json_response(student_rankings())


@csrf_exempt
@require_http_methods(["GET"])
@require_auth
def leaderboard_teachers(request):
    return json_response(teacher_rankings())


@csrf_exempt
@require_http_methods(["GET"])
@require_auth
def leaderboard_group(request):
    user = request.user_obj
    with connection.cursor() as cursor:
        cursor.execute("SELECT group_id FROM students WHERE user_id=%s", [user["id"]])
        sr = cursor.fetchone()
    if not sr or not sr[0]:
        return json_response([])
    group_id = sr[0]

    with connection.cursor() as cursor:
        cursor.execute("SELECT id FROM students WHERE group_id=%s", [group_id])
        group_student_ids = {r[0] for r in cursor.fetchall()}

    all_rankings = student_rankings()
    filtered = [r for r in all_rankings if r["studentId"] in group_student_ids]
    reranked = [{**r, "rank": i + 1} for i, r in enumerate(filtered)]
    return json_response(reranked)
