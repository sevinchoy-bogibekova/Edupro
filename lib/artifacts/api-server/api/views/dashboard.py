
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from django.db import connection
from datetime import date
from api.utils import (
    require_auth, require_role, fetchall_dict, json_response, center_scope,
)
 
 
@csrf_exempt
@require_http_methods(["GET"])
@require_auth
@require_role("admin")
def admin_dashboard(request):
    center_id = center_scope(request)

    def scope(expr):
        if center_id is None:
            return "", []
        return f" WHERE {expr}=%s", [center_id]

    with connection.cursor() as cursor:
        where, params = scope("COALESCE(st.center_id, g.center_id)")
        cursor.execute(
            "SELECT COUNT(*)::int FROM students st "
            "LEFT JOIN groups g ON g.id=st.group_id" + where,
            params,
        )
        total_students = cursor.fetchone()[0]

        where, params = scope("u.center_id")
        cursor.execute(
            "SELECT COUNT(*)::int FROM teachers t "
            "JOIN users u ON u.id=t.user_id" + where,
            params,
        )
        total_teachers = cursor.fetchone()[0]

        parent_cond = " AND st.parent_id IS NOT NULL"
        params = []
        if center_id is not None:
            parent_cond += " AND COALESCE(st.center_id, g.center_id)=%s"
            params.append(center_id)
        cursor.execute(
            "SELECT COUNT(DISTINCT st.parent_id)::int FROM students st "
            "LEFT JOIN groups g ON g.id=st.group_id WHERE TRUE" + parent_cond,
            params,
        )
        total_parents = cursor.fetchone()[0]

        where, params = scope("g.center_id")
        cursor.execute("SELECT COUNT(*)::int FROM groups g" + where, params)
        total_groups = cursor.fetchone()[0]
 
        today = str(date.today())
        att_cond = ""
        att_params = [today]
        if center_id is not None:
            att_cond = " AND COALESCE(st.center_id, g.center_id)=%s"
            att_params.append(center_id)
        cursor.execute(
            "SELECT a.status FROM attendance a "
            "JOIN students st ON st.id=a.student_id "
            "LEFT JOIN groups g ON g.id=st.group_id "
            "WHERE a.date=%s" + att_cond,
            att_params,
        )
        today_att = cursor.fetchall()
        if today_att:
            present = sum(1 for r in today_att if r[0] in ("present", "late"))
            today_rate = round(present / len(today_att) * 100)
        else:
            today_rate = 0
 
        where, params = scope("COALESCE(st.center_id, g.center_id)")
        cursor.execute(
            "SELECT p.status FROM payments p "
            "JOIN students st ON st.id=p.student_id "
            "LEFT JOIN groups g ON g.id=st.group_id" + where,
            params,
        )
        payments = cursor.fetchall()
        payment_stats = {
            "paid": sum(1 for p in payments if p[0] == "paid"),
            "unpaid": sum(1 for p in payments if p[0] == "unpaid"),
            "partial": sum(1 for p in payments if p[0] == "partial"),
        }
 
        activity_cond = (
            "COALESCE(al.role, u.role::text) <> 'owner' "
            "AND (al.user_id IS NULL OR u.role <> 'owner')"
        )
        act_params = []
        if center_id is not None:
            activity_cond += " AND u.center_id=%s"
            act_params.append(center_id)
        cursor.execute(
            """SELECT al.id, al.user_id, u.first_name, u.last_name,
                      al.role, al.action, al.details, al.ip_address, al.created_at
               FROM audit_logs al
               LEFT JOIN users u ON u.id=al.user_id
               WHERE """ + activity_cond + """
               ORDER BY al.created_at DESC LIMIT 20""",
            act_params,
        )
        activity_rows = cursor.fetchall()
 
    recent_activity = [
        {
            "id": r[0], "userId": r[1],
            "userName": f"{r[2]} {r[3]}" if r[2] else None,
            "role": r[4], "action": r[5], "details": r[6],
            "ipAddress": r[7], "createdAt": r[8],
        }
        for r in activity_rows
    ]
 
    return json_response({
        "totalStudents": total_students,
        "totalTeachers": total_teachers,
        "totalParents": total_parents,
        "totalGroups": total_groups,
        "todayAttendanceRate": today_rate,
        "paymentStats": payment_stats,
        "recentActivity": recent_activity,
    })


@csrf_exempt
@require_http_methods(["GET"])
@require_auth
@require_role("receptionist")
def receptionist_dashboard(request):
    with connection.cursor() as cursor:
        cursor.execute("SELECT COUNT(*)::int FROM students")
        total_students = cursor.fetchone()[0]
        cursor.execute("SELECT COUNT(*)::int FROM groups WHERE active=TRUE")
        active_groups = cursor.fetchone()[0]
        cursor.execute("SELECT COUNT(*)::int FROM groups WHERE active=FALSE")
        inactive_groups = cursor.fetchone()[0]
        cursor.execute(
            """SELECT g.id, g.name, COALESCE(s.name, g.name) AS subject_name,
                      g.active, COUNT(st.id)::int AS student_count,
                       COUNT(DISTINCT p.student_id) FILTER (
                         WHERE p.status='paid'
                            OR (p.status='partial' AND COALESCE(p.paid_amount,0) >= p.amount)
                       )::int AS paid_count
               FROM groups g
               LEFT JOIN subjects s ON s.id=g.subject_id
               LEFT JOIN students st ON st.group_id=g.id
               LEFT JOIN payments p ON p.student_id=st.id
               GROUP BY g.id, g.name, s.name, g.active
               ORDER BY g.name"""
        )
        groups = [
            {"id": r[0], "name": r[1], "subjectName": r[2], "active": r[3],
             "studentCount": r[4], "paidCount": r[5]}
            for r in cursor.fetchall()
        ]
        cursor.execute(
            """SELECT COALESCE(s.name, g.name) AS subject_name, COUNT(st.id)::int
               FROM groups g LEFT JOIN subjects s ON s.id=g.subject_id
               LEFT JOIN students st ON st.group_id=g.id
               GROUP BY COALESCE(s.name, g.name) ORDER BY subject_name"""
        )
        subjects = [{"name": r[0], "studentCount": r[1]} for r in cursor.fetchall()]
    return json_response({
        "totalStudents": total_students, "activeGroups": active_groups,
        "inactiveGroups": inactive_groups, "groups": groups, "subjects": subjects,
    })
 
 
@csrf_exempt
@require_http_methods(["GET"])
@require_auth
@require_role("teacher")
def teacher_dashboard(request):
    with connection.cursor() as cursor:
        cursor.execute("SELECT id FROM teachers WHERE user_id=%s", [request.user_obj["id"]])
        tr = cursor.fetchone()
    if not tr:
        return json_response({"groups": [], "pendingSubmissions": 0, "upcomingExams": [], "recentComplaints": []})
    teacher_id = tr[0]
 
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT g.id, g.name, g.teacher_id, g.subject_id, s.name as subject_name,
                      g.start_date, g.end_date,
                      (SELECT COUNT(*)::int FROM students st WHERE st.group_id=g.id) as student_count
               FROM groups g LEFT JOIN subjects s ON s.id=g.subject_id
               WHERE g.teacher_id=%s""",
            [teacher_id],
        )
        groups = cursor.fetchall()
 
        cursor.execute(
            """SELECT COUNT(*)::int FROM homework_submissions hs
               JOIN homework h ON h.id=hs.homework_id
               WHERE h.teacher_id=%s AND hs.status='completed' AND hs.grade IS NULL""",
            [teacher_id],
        )
        pending = cursor.fetchone()[0]
 
        cursor.execute(
            """SELECT e.id, e.title, e.exam_date, g.name as group_name
               FROM exams e JOIN groups g ON g.id=e.group_id
               WHERE g.teacher_id=%s AND e.exam_date >= %s
               ORDER BY e.exam_date LIMIT 5""",
            [teacher_id, str(date.today())],
        )
        upcoming_exams = [
            {"id": r[0], "title": r[1], "examDate": r[2], "groupName": r[3]}
            for r in cursor.fetchall()
        ]
 
        cursor.execute(
            "SELECT id, student_id, text, created_at FROM complaints WHERE teacher_id=%s ORDER BY created_at DESC LIMIT 5",
            [teacher_id],
        )
        complaints = [
            {"id": r[0], "studentId": r[1], "text": r[2], "createdAt": r[3]}
            for r in cursor.fetchall()
        ]
 
    return json_response({
        "groups": [
            {"id": r[0], "name": r[1], "teacherId": r[2], "subjectId": r[3],
             "subjectName": r[4], "startDate": r[5], "endDate": r[6], "studentCount": r[7]}
            for r in groups
        ],
        "pendingSubmissions": pending,
        "upcomingExams": upcoming_exams,
        "recentComplaints": complaints,
    })
 
 
@csrf_exempt
@require_http_methods(["GET"])
@require_auth
@require_role("student")
def student_dashboard(request):
    with connection.cursor() as cursor:
        cursor.execute("SELECT id, group_id FROM students WHERE user_id=%s", [request.user_obj["id"]])
        sr = cursor.fetchone()
    if not sr:
        return json_response({
            "attendanceRate": 0, "avgGrade": None, "totalLessons": 0,
            "upcomingExams": [], "upcomingHomework": [], "recentGrades": [],
        })
    student_id, group_id = sr[0], sr[1]
 
    with connection.cursor() as cursor:
        cursor.execute("SELECT status FROM attendance WHERE student_id=%s", [student_id])
        att = cursor.fetchall()
        if att:
            present = sum(1 for r in att if r[0] in ("present", "late"))
            att_rate = round(present / len(att) * 100)
        else:
            att_rate = 0
 
        cursor.execute("SELECT value FROM grades WHERE student_id=%s", [student_id])
        grades = cursor.fetchall()
        avg_grade = round(sum(r[0] for r in grades) / len(grades), 1) if grades else None
 
        cursor.execute(
            """SELECT g.id, s.name as subject_name, g.date, g.value
               FROM grades g LEFT JOIN subjects s ON s.id=g.subject_id
               WHERE g.student_id=%s ORDER BY g.date DESC LIMIT 5""",
            [student_id],
        )
        recent_grades = [
            {"id": r[0], "subjectName": r[1], "date": r[2], "value": r[3]}
            for r in cursor.fetchall()
        ]
 
        total_lessons = 0
        if group_id:
            cursor.execute(
                """SELECT COUNT(l.id) FROM lessons l
                   JOIN course_modules cm ON cm.id=l.module_id
                   JOIN course_groups cg ON cg.course_id=cm.course_id
                    WHERE cg.group_id=%s AND EXISTS (
                      SELECT 1 FROM groups active_group
                      WHERE active_group.id=%s AND active_group.active=TRUE
                    )""",
                [group_id, group_id],
            )
            row = cursor.fetchone()
            total_lessons = row[0] if row else 0
 
        cursor.execute(
            """SELECT e.id, e.title, e.exam_date, s.name as subject_name
               FROM exams e LEFT JOIN subjects s ON s.id=e.subject_id
               WHERE e.group_id=%s AND e.exam_date >= %s ORDER BY e.exam_date LIMIT 5""",
            [group_id, str(date.today())],
        )
        upcoming_exams = [
            {"id": r[0], "title": r[1], "examDate": r[2], "subjectName": r[3]}
            for r in cursor.fetchall()
        ]
 
        cursor.execute(
            """SELECT h.id, h.title, h.due_date, s.name as subject_name
               FROM homework h LEFT JOIN subjects s ON s.id=h.subject_id
               WHERE h.group_id=%s AND h.due_date >= %s
                 AND h.id NOT IN (
                   SELECT homework_id FROM homework_submissions WHERE student_id=%s
                 )
               ORDER BY h.due_date LIMIT 5""",
            [group_id, str(date.today()), student_id],
        )
        upcoming_hw = [
            {"id": r[0], "title": r[1], "dueDate": r[2], "subjectName": r[3]}
            for r in cursor.fetchall()
        ]
 
    return json_response({
        "attendanceRate": att_rate, "avgGrade": avg_grade, "totalLessons": total_lessons,
        "upcomingExams": upcoming_exams, "upcomingHomework": upcoming_hw, "recentGrades": recent_grades,
    })
 
 
 
@csrf_exempt
@require_http_methods(["GET"])
@require_auth
@require_role("parent")
def parent_dashboard(request):
    with connection.cursor() as cursor:
        cursor.execute("SELECT id FROM parents WHERE user_id=%s", [request.user_obj["id"]])
        pr = cursor.fetchone()
    if not pr:
        return json_response({"children": [], "notifications": []})
    parent_id = pr[0]
 
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT st.id, u.first_name, u.last_name, g.name as group_name
               FROM students st JOIN users u ON u.id=st.user_id
               LEFT JOIN groups g ON g.id=st.group_id
               WHERE st.parent_id=%s""",
            [parent_id],
        )
        children_rows = cursor.fetchall()
 
    children = []
    for c in children_rows:
        sid = c[0]
        with connection.cursor() as cursor:
            cursor.execute("SELECT status FROM attendance WHERE student_id=%s", [sid])
            att = cursor.fetchall()
            att_rate = 0
            if att:
                present = sum(1 for r in att if r[0] in ("present", "late"))
                att_rate = round(present / len(att) * 100)
 
            cursor.execute("SELECT value FROM grades WHERE student_id=%s", [sid])
            grades = cursor.fetchall()
            avg = round(sum(r[0] for r in grades) / len(grades), 1) if grades else None
 
            cursor.execute(
                "SELECT status FROM payments WHERE student_id=%s ORDER BY created_at DESC LIMIT 1", [sid]
            )
            pay = cursor.fetchone()
 
        children.append({
            "id": c[0], "firstName": c[1], "lastName": c[2], "groupName": c[3],
            "attendanceRate": att_rate, "avgGrade": avg,
            "paymentStatus": pay[0] if pay else None,
        })
 
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT id, title, message, type, is_read, created_at FROM notifications WHERE user_id=%s ORDER BY created_at DESC LIMIT 10",
            [request.user_obj["id"]],
        )
        notifs = [
            {"id": r[0], "title": r[1], "message": r[2], "type": r[3], "isRead": r[4], "createdAt": r[5]}
            for r in cursor.fetchall()
        ]
 
    return json_response({"children": children, "notifications": notifs})
 