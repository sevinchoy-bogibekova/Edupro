from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from django.db import connection
from api.utils import require_auth, json_response


def _num(value, default=0.0):
    """Decimal/None qiymatni xavfsiz float ga aylantiradi."""
    if value is None:
        return default
    return round(float(value), 1)


def student_rankings():
    """O'quvchilar reytingi: baho (70%) + davomat (30%)."""
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT st.id, u.first_name, u.last_name, u.photo_url,
                      g.name as group_name,
                      (SELECT AVG(gr.value) FROM grades gr WHERE gr.student_id=st.id) as avg_grade,
                      (SELECT COUNT(*) FROM attendance a WHERE a.student_id=st.id) as total_att,
                      (SELECT COUNT(*) FROM attendance a
                       WHERE a.student_id=st.id AND a.status IN ('present','late')) as present_att
               FROM students st
               JOIN users u ON u.id=st.user_id
               LEFT JOIN groups g ON g.id=st.group_id"""
        )
        rows = cursor.fetchall()

    result = []
    for r in rows:
        avg_grade = _num(r[5])
        total_att = r[6] or 0
        present_att = r[7] or 0
        attendance_rate = round(present_att * 100.0 / total_att, 1) if total_att else 0.0
        score = round(avg_grade * 0.7 + attendance_rate * 0.3, 1)
        result.append({
            "studentId": r[0],
            "firstName": r[1] or "",
            "lastName": r[2] or "",
            "photoUrl": r[3],
            "groupName": r[4],
            "avgGrade": avg_grade,
            "attendanceRate": attendance_rate,
            "score": score,
            "rank": 0,
        })

    result.sort(key=lambda x: (x["score"], x["avgGrade"]), reverse=True)
    for i, item in enumerate(result):
        item["rank"] = i + 1
    return result


def teacher_rankings():
    """O'qituvchilar reytingi: guruhlaridagi o'quvchilarning o'rtacha bahosi."""
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT t.id, u.first_name, u.last_name, u.photo_url,
                      s.name as subject_name,
                      t.experience_years,
                      (SELECT COUNT(*) FROM groups g WHERE g.teacher_id=t.id) as group_count,
                      (SELECT AVG(gr.value)
                         FROM grades gr
                         JOIN students st ON st.id=gr.student_id
                         JOIN groups g ON g.id=st.group_id
                        WHERE g.teacher_id=t.id) as avg_student_score
               FROM teachers t
               JOIN users u ON u.id=t.user_id
               LEFT JOIN subjects s ON s.id=t.subject_id"""
        )
        rows = cursor.fetchall()

    result = []
    for r in rows:
        result.append({
            "teacherId": r[0],
            "firstName": r[1] or "",
            "lastName": r[2] or "",
            "photoUrl": r[3],
            "subjectName": r[4],
            "experienceYears": r[5],
            "groupCount": r[6] or 0,
            "avgStudentScore": _num(r[7]),
            "rank": 0,
        })

    result.sort(key=lambda x: (x["avgStudentScore"], x["groupCount"]), reverse=True)
    for i, item in enumerate(result):
        item["rank"] = i + 1
    return result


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
        # O'quvchi bo'lmagan foydalanuvchi (ota-ona, admin) uchun bo'sh ro'yxat
        return json_response([])
    group_id = sr[0]

    with connection.cursor() as cursor:
        cursor.execute("SELECT id FROM students WHERE group_id=%s", [group_id])
        group_student_ids = {r[0] for r in cursor.fetchall()}

    filtered = [r for r in student_rankings() if r["studentId"] in group_student_ids]
    for i, item in enumerate(filtered):
        item["rank"] = i + 1
    return json_response(filtered)
