import json
import os
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from django.db import connection, transaction
from api import ai
from api.utils import (
    require_auth, require_role, fetchall_dict, json_response, log_action,
    hash_password, unique_username, generate_password, slugify,
)

# To'lov "to'langan" summasini bir xilda hisoblash (payments.py bilan mos).
PAID_NORM = """
    CASE WHEN p.status='paid' THEN p.amount
         WHEN p.status='partial' THEN LEAST(GREATEST(COALESCE(p.paid_amount,0),0), p.amount)
         ELSE 0 END
"""

CENTER_JOIN = """
    JOIN students st ON st.id=p.student_id
    LEFT JOIN groups g ON g.id=st.group_id
"""

PAY_CTE = f"""
    pay AS (
        SELECT p.id, p.student_id, p.amount, p.paid_amount, p.status, p.month,
               p.paid_date, p.created_at,
               COALESCE(st.center_id, g.center_id) AS center_id,
               {PAID_NORM} AS paid_norm
        FROM payments p
        {CENTER_JOIN}
    )
"""


def center_stats_query(where="", params=None):
    sql = f"""
        WITH {PAY_CTE}
        SELECT c.id, c.name, c.address, c.phone, c.director_name,
               c.monthly_fee, c.subscription_fee, c.notes, c.is_active, c.created_at,
               (SELECT COUNT(*) FROM students st
                  LEFT JOIN groups g ON g.id=st.group_id
                 WHERE COALESCE(st.center_id, g.center_id)=c.id)::int AS student_count,
               (SELECT COUNT(*) FROM groups g WHERE g.center_id=c.id)::int AS group_count,
               (SELECT COUNT(DISTINCT t.id) FROM teachers t
                  JOIN users u ON u.id=t.user_id
                 WHERE u.center_id=c.id
                    OR EXISTS (SELECT 1 FROM groups g
                                WHERE g.teacher_id=t.id AND g.center_id=c.id))::int
                 AS teacher_count,
               (SELECT COUNT(DISTINCT g.subject_id) FROM groups g
                 WHERE g.center_id=c.id AND g.subject_id IS NOT NULL)::int AS subject_count,
               (SELECT COUNT(*) FROM users u WHERE u.center_id=c.id)::int AS account_count,
               COALESCE((SELECT ROUND(AVG(gr.value)::numeric, 1)
                           FROM grades gr
                           JOIN students st ON st.id=gr.student_id
                           LEFT JOIN groups g ON g.id=st.group_id
                          WHERE COALESCE(st.center_id, g.center_id)=c.id), 0)::float AS avg_grade,
               COALESCE((SELECT ROUND(
                           100.0 * COUNT(*) FILTER (WHERE a.status IN ('present','late'))
                           / NULLIF(COUNT(*), 0), 0)
                           FROM attendance a
                           JOIN students st ON st.id=a.student_id
                           LEFT JOIN groups g ON g.id=st.group_id
                          WHERE COALESCE(st.center_id, g.center_id)=c.id), 0)::int AS attendance_rate,
               COALESCE((SELECT SUM(paid_norm) FROM pay WHERE center_id=c.id), 0)::bigint AS revenue,
               COALESCE((SELECT SUM(paid_norm) FROM pay
                          WHERE center_id=c.id AND month=to_char(now(), 'YYYY-MM')), 0)::bigint AS month_revenue,
               COALESCE((SELECT SUM(amount) FROM pay WHERE center_id=c.id), 0)::bigint AS expected,
               COALESCE((SELECT SUM(CASE WHEN status IN ('unpaid','partial')
                                          AND amount > paid_norm
                                         THEN amount - paid_norm ELSE 0 END)
                           FROM pay WHERE center_id=c.id), 0)::bigint AS debt,
               (SELECT COUNT(*) FROM pay WHERE center_id=c.id)::int AS payment_count,
               (SELECT MAX(paid_date) FROM pay WHERE center_id=c.id) AS last_payment_date
        FROM centers c
    """
    if where:
        sql += " WHERE " + where
    sql += " ORDER BY c.name"
    with connection.cursor() as cursor:
        cursor.execute(sql, params or [])
        return fetchall_dict(cursor)


def center_to_view(row):
    return {
        "id": row["id"],
        "name": row["name"],
        "address": row["address"],
        "phone": row["phone"],
        "directorName": row["director_name"],
        "monthlyFee": row["monthly_fee"],
        "subscriptionFee": row["subscription_fee"],
        "notes": row["notes"],
        "isActive": row["is_active"],
        "createdAt": row["created_at"],
        "studentCount": row["student_count"],
        "groupCount": row["group_count"],
        "teacherCount": row["teacher_count"],
        "subjectCount": row["subject_count"],
        "accountCount": row["account_count"],
        "avgGrade": row["avg_grade"],
        "attendanceRate": row["attendance_rate"],
        "revenue": row["revenue"],
        "monthRevenue": row["month_revenue"],
        "expected": row["expected"],
        "debt": row["debt"],
        "paymentCount": row["payment_count"],
        "lastPaymentDate": row["last_payment_date"],
    }


def _totals():
    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            WITH {PAY_CTE}
            SELECT
                COALESCE((SELECT SUM(paid_norm) FROM pay), 0)::bigint,
                COALESCE((SELECT SUM(paid_norm) FROM pay
                           WHERE month=to_char(now(), 'YYYY-MM')), 0)::bigint,
                COALESCE((SELECT SUM(amount) FROM pay), 0)::bigint,
                COALESCE((SELECT SUM(CASE WHEN status IN ('unpaid','partial')
                                           AND amount > paid_norm
                                          THEN amount - paid_norm ELSE 0 END)
                            FROM pay), 0)::bigint,
                (SELECT COUNT(*) FROM pay)::int,
                (SELECT COUNT(*) FROM centers)::int,
                (SELECT COUNT(*) FROM centers WHERE is_active)::int,
                (SELECT COUNT(*) FROM students)::int,
                (SELECT COUNT(*) FROM groups WHERE active)::int,
                (SELECT COUNT(*) FROM students st
                   LEFT JOIN groups g ON g.id=st.group_id
                  WHERE COALESCE(st.center_id, g.center_id) IS NULL)::int,
                COALESCE((SELECT SUM(subscription_fee) FROM centers
                           WHERE is_active), 0)::bigint,
                (SELECT COUNT(*) FROM users WHERE role='teacher')::int,
                (SELECT COUNT(DISTINCT subject_id) FROM groups
                  WHERE subject_id IS NOT NULL)::int,
                COALESCE((SELECT ROUND(AVG(value)::numeric, 1) FROM grades), 0)::float,
                COALESCE((SELECT ROUND(
                            100.0 * COUNT(*) FILTER (WHERE status IN ('present','late'))
                            / NULLIF(COUNT(*), 0), 0)
                            FROM attendance), 0)::int
            """
        )
        row = cursor.fetchone()
    keys = [
        "totalRevenue", "monthRevenue", "totalExpected", "totalDebt",
        "paymentCount", "totalCenters", "activeCenters", "totalStudents",
        "activeGroups", "unassignedStudents", "monthlySubscription",
        "totalTeachers", "totalSubjects", "avgGrade", "attendanceRate",
    ]
    return dict(zip(keys, row))


def _trend(months=6):
    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            WITH {PAY_CTE}
            SELECT to_char(m.month, 'YYYY-MM') AS month,
                   COALESCE(SUM(pay.paid_norm), 0)::bigint AS revenue,
                   COALESCE(SUM(pay.amount), 0)::bigint AS expected,
                   COUNT(pay.id)::int AS payment_count
            FROM generate_series(
                     date_trunc('month', now()) - (%s - 1) * interval '1 month',
                     date_trunc('month', now()),
                     interval '1 month'
                 ) AS m(month)
            LEFT JOIN pay ON pay.month = to_char(m.month, 'YYYY-MM')
            GROUP BY m.month
            ORDER BY m.month
            """,
            [months],
        )
        return [
            {"month": r[0], "revenue": r[1], "expected": r[2], "paymentCount": r[3]}
            for r in cursor.fetchall()
        ]


def center_admin_row(center_id):
    """Markazning administrator hisobi (agar mavjud bo'lsa)."""
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT id, username, first_name, last_name, last_login
               FROM users WHERE role='admin' AND center_id=%s
               ORDER BY id LIMIT 1""",
            [center_id],
        )
        return cursor.fetchone()


def create_center_admin(cursor, center_id, first_name, last_name,
                        username=None, password=None):
    """Markaz uchun takrorlanmas login/parol bilan admin yaratadi.

    Qaytaradi: (username, password, user_id)
    """
    password = password or generate_password()
    if username:
        username = username.strip().lower()
        cursor.execute(
            "SELECT 1 FROM users WHERE LOWER(username)=LOWER(%s)", [username]
        )
        if cursor.fetchone():
            raise ValueError("Bu login allaqachon band")
    else:
        cursor.execute("SELECT name FROM centers WHERE id=%s", [center_id])
        row = cursor.fetchone()
        base = slugify((row[0] if row else "markaz") + "_admin", "markaz_admin")
        username = unique_username(cursor, base)

    cursor.execute(
        """INSERT INTO users
               (username, password_hash, role, first_name, last_name, center_id)
           VALUES (%s,%s,'admin',%s,%s,%s) RETURNING id""",
        [username, hash_password(password), first_name, last_name, center_id],
    )
    return username, password, cursor.fetchone()[0]


def _recent_payments(limit=10):
    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            WITH {PAY_CTE}
            SELECT pay.id, u.first_name, u.last_name, g.name AS group_name,
                   c.name AS center_name, pay.amount, pay.paid_norm, pay.status,
                   pay.month, pay.paid_date
            FROM pay
            JOIN students st ON st.id=pay.student_id
            JOIN users u ON u.id=st.user_id
            LEFT JOIN groups g ON g.id=st.group_id
            LEFT JOIN centers c ON c.id=pay.center_id
            ORDER BY pay.created_at DESC
            LIMIT %s
            """,
            [limit],
        )
        return [
            {
                "id": r[0],
                "studentName": f"{r[1]} {r[2]}",
                "groupName": r[3],
                "centerName": r[4] or "Belgilanmagan",
                "amount": r[5],
                "paidAmount": r[6],
                "status": r[7],
                "month": r[8],
                "paidDate": r[9],
            }
            for r in cursor.fetchall()
        ]


@csrf_exempt
@require_http_methods(["GET"])
@require_auth
@require_role("owner")
def overview(request):
    centers = [center_to_view(r) for r in center_stats_query()]
    return json_response({
        "kpis": _totals(),
        "centers": centers,
        "trend": _trend(),
        "recentPayments": _recent_payments(),
    })


@csrf_exempt
@require_http_methods(["GET", "POST"])
@require_auth
@require_role("owner")
def centers(request):
    if request.method == "GET":
        return json_response([center_to_view(r) for r in center_stats_query()])

    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)

    name = (body.get("name") or "").strip()
    if not name:
        return json_response({"error": "Markaz nomi majburiy"}, 400)

    try:
        monthly_fee = int(body.get("monthlyFee") or 0)
        subscription_fee = int(body.get("subscriptionFee") or 0)
    except (TypeError, ValueError):
        return json_response({"error": "To'lov summasi son bo'lishi kerak"}, 400)
    if monthly_fee < 0 or subscription_fee < 0:
        return json_response({"error": "To'lov summasi manfiy bo'lishi mumkin emas"}, 400)

    admin_first = (body.get("adminFirstName") or "").strip()
    admin_last = (body.get("adminLastName") or "").strip()
    admin_username = (body.get("adminUsername") or "").strip()
    admin_password = body.get("adminPassword") or ""
    if admin_password and len(admin_password) < 8:
        return json_response({"error": "Admin paroli kamida 8 belgidan iborat bo'lishi kerak"}, 400)

    credentials = None
    try:
        with transaction.atomic():
            with connection.cursor() as cursor:
                cursor.execute(
                    """INSERT INTO centers
                           (name, address, phone, director_name, monthly_fee,
                            subscription_fee, notes, is_active)
                       VALUES (%s,%s,%s,%s,%s,%s,%s,%s) RETURNING id""",
                    [
                        name,
                        (body.get("address") or "").strip() or None,
                        (body.get("phone") or "").strip() or None,
                        (body.get("directorName") or "").strip() or None,
                        monthly_fee,
                        subscription_fee,
                        (body.get("notes") or "").strip() or None,
                        bool(body.get("isActive", True)),
                    ],
                )
                center_id = cursor.fetchone()[0]

                # Har bir yangi markaz uchun administrator hisobi yaratiladi.
                username, password, admin_id = create_center_admin(
                    cursor, center_id,
                    admin_first or "Markaz",
                    admin_last or "Administratori",
                    admin_username or None,
                    admin_password or None,
                )
                credentials = {
                    "userId": admin_id,
                    "username": username,
                    "password": password,
                }
    except ValueError as e:
        return json_response({"error": str(e)}, 409)

    log_action(request, "create_center",
               f"Yangi o'quv markaz: {name} (admin: {credentials['username']})")
    rows = center_stats_query("c.id=%s", [center_id])
    result = center_to_view(rows[0])
    result["adminCredentials"] = credentials
    return json_response(result, 201)


@csrf_exempt
@require_http_methods(["GET", "PATCH", "DELETE"])
@require_auth
@require_role("owner")
def center_detail(request, pk):
    if request.method == "GET":
        rows = center_stats_query("c.id=%s", [pk])
        if not rows:
            return json_response({"error": "Markaz topilmadi"}, 404)
        view = center_to_view(rows[0])
        with connection.cursor() as cursor:
            cursor.execute(
                """SELECT st.id, u.first_name, u.last_name, u.username, g.name
                   FROM students st JOIN users u ON u.id=st.user_id
                   LEFT JOIN groups g ON g.id=st.group_id
                   WHERE COALESCE(st.center_id, g.center_id)=%s
                   ORDER BY u.last_name""",
                [pk],
            )
            view["students"] = [
                {"id": r[0], "firstName": r[1], "lastName": r[2],
                 "username": r[3], "groupName": r[4]}
                for r in cursor.fetchall()
            ]
            cursor.execute(
                """SELECT g.id, g.name, g.active, g.start_date, g.start_time,
                          s.name, u.first_name, u.last_name,
                          (SELECT COUNT(*) FROM students st WHERE st.group_id=g.id)::int
                   FROM groups g
                   LEFT JOIN subjects s ON s.id=g.subject_id
                   LEFT JOIN teachers t ON t.id=g.teacher_id
                   LEFT JOIN users u ON u.id=t.user_id
                   WHERE g.center_id=%s ORDER BY g.name""",
                [pk],
            )
            view["groups"] = [
                {"id": r[0], "name": r[1], "active": r[2],
                 "startDate": r[3], "startTime": r[4],
                 "subjectName": r[5],
                 "teacherName": f"{r[6]} {r[7]}" if r[6] else None,
                 "studentCount": r[8]}
                for r in cursor.fetchall()
            ]
            cursor.execute(
                """SELECT t.id, u.first_name, u.last_name, u.username, s.name,
                          (SELECT COUNT(*) FROM groups g
                            WHERE g.teacher_id=t.id AND g.center_id=%s)::int,
                          (SELECT COUNT(*) FROM students st
                             JOIN groups g ON g.id=st.group_id
                            WHERE g.teacher_id=t.id AND g.center_id=%s)::int
                   FROM teachers t
                   JOIN users u ON u.id=t.user_id
                   LEFT JOIN subjects s ON s.id=t.subject_id
                   WHERE u.center_id=%s
                      OR EXISTS (SELECT 1 FROM groups g
                                  WHERE g.teacher_id=t.id AND g.center_id=%s)
                   ORDER BY u.last_name""",
                [pk, pk, pk, pk],
            )
            view["teachers"] = [
                {"id": r[0], "firstName": r[1], "lastName": r[2],
                 "username": r[3], "subjectName": r[4],
                 "groupCount": r[5], "studentCount": r[6]}
                for r in cursor.fetchall()
            ]
            cursor.execute(
                """SELECT s.id, s.name, COUNT(DISTINCT g.id)::int,
                          COUNT(DISTINCT st.id)::int,
                          COALESCE(ROUND(AVG(gr.value)::numeric, 1), 0)::float
                   FROM subjects s
                   JOIN groups g ON g.subject_id=s.id AND g.center_id=%s
                   LEFT JOIN students st ON st.group_id=g.id
                   LEFT JOIN grades gr ON gr.student_id=st.id AND gr.subject_id=s.id
                   GROUP BY s.id, s.name ORDER BY s.name""",
                [pk],
            )
            view["subjects"] = [
                {"id": r[0], "name": r[1], "groupCount": r[2],
                 "studentCount": r[3], "avgGrade": r[4]}
                for r in cursor.fetchall()
            ]
            cursor.execute(
                f"""WITH {PAY_CTE}
                    SELECT month, COALESCE(SUM(paid_norm),0)::bigint,
                           COALESCE(SUM(amount),0)::bigint
                    FROM pay WHERE center_id=%s
                    GROUP BY month ORDER BY month DESC LIMIT 6""",
                [pk],
            )
            view["paymentTrend"] = [
                {"month": r[0], "revenue": r[1], "expected": r[2]}
                for r in reversed(cursor.fetchall())
            ]
            cursor.execute(
                f"""WITH {PAY_CTE}
                    SELECT pay.id, u.first_name, u.last_name, g.name,
                           pay.amount, pay.paid_norm, pay.status, pay.month,
                           pay.paid_date
                    FROM pay
                    JOIN students st ON st.id=pay.student_id
                    JOIN users u ON u.id=st.user_id
                    LEFT JOIN groups g ON g.id=st.group_id
                    WHERE pay.center_id=%s
                    ORDER BY pay.created_at DESC LIMIT 10""",
                [pk],
            )
            view["recentPayments"] = [
                {"id": r[0], "studentName": f"{r[1]} {r[2]}",
                 "groupName": r[3], "amount": r[4], "paidAmount": r[5],
                 "status": r[6], "month": r[7], "paidDate": r[8]}
                for r in cursor.fetchall()
            ]
            cursor.execute(
                "SELECT role, COUNT(*)::int FROM users WHERE center_id=%s GROUP BY role",
                [pk],
            )
            view["accountRoles"] = {r[0]: r[1] for r in cursor.fetchall()}
            admin = center_admin_row(pk)
            view["admin"] = (
                {"id": admin[0], "username": admin[1],
                 "firstName": admin[2], "lastName": admin[3],
                 "lastLogin": admin[4]}
                if admin else None
            )
        return json_response(view)

    rows = center_stats_query("c.id=%s", [pk])
    if not rows:
        return json_response({"error": "Markaz topilmadi"}, 404)
    current = rows[0]

    if request.method == "DELETE":
        if current["student_count"] or current["group_count"]:
            return json_response(
                {"error": "Markazda o'quvchilar yoki guruhlar bor. Avval ularni boshqa markazga o'tkazing."},
                400,
            )
        with connection.cursor() as cursor:
            # Markazga bog'langan hisoblar o'chirilmaydi (audit tarixi uchun),
            # lekin bloklanadi — aks holda ular markazsiz "global" hisobga
            # aylanib, boshqa markazlar ma'lumotini ko'rishlari mumkin edi.
            cursor.execute(
                "UPDATE users SET is_active=FALSE, center_id=NULL WHERE center_id=%s",
                [pk],
            )
            cursor.execute("DELETE FROM centers WHERE id=%s", [pk])
        log_action(
            request, "delete_center",
            f"Markaz o'chirildi: {current['name']} (hisoblari bloklandi)",
        )
        return json_response({"ok": True})

    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)

    fields = {
        "name": body.get("name", current["name"]),
        "address": body.get("address", current["address"]),
        "phone": body.get("phone", current["phone"]),
        "director_name": body.get("directorName", current["director_name"]),
        "monthly_fee": body.get("monthlyFee", current["monthly_fee"]),
        "subscription_fee": body.get("subscriptionFee", current["subscription_fee"]),
        "notes": body.get("notes", current["notes"]),
        "is_active": body.get("isActive", current["is_active"]),
    }
    fields["name"] = (str(fields["name"]) or "").strip()
    if not fields["name"]:
        return json_response({"error": "Markaz nomi majburiy"}, 400)
    try:
        fields["monthly_fee"] = int(fields["monthly_fee"] or 0)
        fields["subscription_fee"] = int(fields["subscription_fee"] or 0)
    except (TypeError, ValueError):
        return json_response({"error": "To'lov summasi son bo'lishi kerak"}, 400)
    if fields["monthly_fee"] < 0 or fields["subscription_fee"] < 0:
        return json_response({"error": "To'lov summasi manfiy bo'lishi mumkin emas"}, 400)

    with connection.cursor() as cursor:
        cursor.execute(
            """UPDATE centers SET name=%s, address=%s, phone=%s, director_name=%s,
                      monthly_fee=%s, subscription_fee=%s, notes=%s, is_active=%s
               WHERE id=%s""",
            [
                fields["name"], fields["address"] or None, fields["phone"] or None,
                fields["director_name"] or None, fields["monthly_fee"],
                fields["subscription_fee"],
                fields["notes"] or None, bool(fields["is_active"]), pk,
            ],
        )

    log_action(request, "update_center", f"Markaz yangilandi: {fields['name']}")
    return json_response(center_to_view(center_stats_query("c.id=%s", [pk])[0]))


@csrf_exempt
@require_http_methods(["POST"])
@require_auth
@require_role("owner")
def center_admin(request, pk):
    """Markaz administratori hisobini yaratadi yoki parolini yangilaydi."""
    rows = center_stats_query("c.id=%s", [pk])
    if not rows:
        return json_response({"error": "Markaz topilmadi"}, 404)

    try:
        body = json.loads(request.body) if request.body else {}
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)

    first_name = (body.get("firstName") or "").strip()
    last_name = (body.get("lastName") or "").strip()
    username_in = (body.get("username") or "").strip()
    password_in = body.get("password") or ""
    if password_in and len(password_in) < 8:
        return json_response({"error": "Parol kamida 8 belgidan iborat bo'lishi kerak"}, 400)

    existing = center_admin_row(pk)
    try:
        with transaction.atomic():
            with connection.cursor() as cursor:
                if existing:
                    user_id = existing[0]
                    password = password_in or generate_password()
                    username = existing[1]
                    if username_in and username_in.lower() != existing[1].lower():
                        cursor.execute(
                            "SELECT 1 FROM users WHERE LOWER(username)=LOWER(%s) AND id<>%s",
                            [username_in, user_id],
                        )
                        if cursor.fetchone():
                            return json_response({"error": "Bu login allaqachon band"}, 409)
                        username = username_in.lower()
                    cursor.execute(
                        """UPDATE users SET password_hash=%s, username=%s,
                                  first_name=COALESCE(NULLIF(%s,''), first_name),
                                  last_name=COALESCE(NULLIF(%s,''), last_name)
                           WHERE id=%s""",
                        [hash_password(password), username,
                         first_name, last_name, user_id],
                    )
                    created = False
                else:
                    username, password, user_id = create_center_admin(
                        cursor, pk,
                        first_name or "Markaz",
                        last_name or "Administratori",
                        username_in or None,
                        password_in or None,
                    )
                    created = True
    except ValueError as e:
        return json_response({"error": str(e)}, 409)

    log_action(
        request,
        "center_admin_credentials",
        f"{rows[0]['name']} administratori: {username} "
        f"({'yaratildi' if created else 'parol yangilandi'})",
    )
    return json_response({
        "userId": user_id, "username": username, "password": password,
        "created": created,
    }, 201 if created else 200)


@csrf_exempt
@require_http_methods(["GET"])
@require_auth
@require_role("owner")
def owner_students(request):
    """Markaz bo'yicha o'quvchilar ro'yxati (taqsimlash uchun)."""
    conditions = []
    params = []
    center = request.GET.get("centerId")
    if center == "none":
        conditions.append("st.center_id IS NULL")
    elif center:
        try:
            conditions.append("st.center_id=%s")
            params.append(int(center))
        except (TypeError, ValueError):
            return json_response({"error": "centerId noto'g'ri"}, 400)

    where = (" WHERE " + " AND ".join(conditions)) if conditions else ""
    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            SELECT st.id, u.first_name, u.last_name, g.name AS group_name,
                   st.center_id, c.name AS center_name, c2.name AS group_center_name
            FROM students st
            JOIN users u ON u.id=st.user_id
            LEFT JOIN groups g ON g.id=st.group_id
            LEFT JOIN centers c ON c.id=st.center_id
            LEFT JOIN centers c2 ON c2.id=g.center_id
            {where}
            ORDER BY u.last_name
            """,
            params,
        )
        rows = cursor.fetchall()
    return json_response([
        {
            "id": r[0], "firstName": r[1], "lastName": r[2],
            "groupName": r[3], "centerId": r[4],
            "centerName": r[5],
            "effectiveCenterName": r[5] or r[6],
        }
        for r in rows
    ])


@csrf_exempt
@require_http_methods(["PATCH"])
@require_auth
@require_role("owner")
def assign_student_center(request, pk):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)

    center_id = body.get("centerId")
    if center_id in ("", None):
        center_id = None
    else:
        try:
            center_id = int(center_id)
        except (TypeError, ValueError):
            return json_response({"error": "centerId noto'g'ri"}, 400)
        with connection.cursor() as cursor:
            cursor.execute("SELECT name FROM centers WHERE id=%s", [center_id])
            row = cursor.fetchone()
        if not row:
            return json_response({"error": "Markaz topilmadi"}, 404)
        center_name = row[0]

    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT u.first_name, u.last_name FROM students st
               JOIN users u ON u.id=st.user_id WHERE st.id=%s""",
            [pk],
        )
        row = cursor.fetchone()
        if not row:
            return json_response({"error": "O'quvchi topilmadi"}, 404)
        cursor.execute(
            "UPDATE students SET center_id=%s WHERE id=%s", [center_id, pk]
        )

    label = f"{row[0]} {row[1]}"
    target = center_name if center_id else "belgilanmagan"
    log_action(request, "assign_student_center", f"{label} → {target}")
    return json_response({"ok": True, "centerId": center_id})


@csrf_exempt
@require_http_methods(["GET"])
@require_auth
@require_role("owner")
def owner_payments(request):
    conditions = []
    params = []
    center = request.GET.get("centerId")
    if center == "none":
        conditions.append("COALESCE(st.center_id, g.center_id) IS NULL")
    elif center:
        try:
            conditions.append("COALESCE(st.center_id, g.center_id)=%s")
            params.append(int(center))
        except (TypeError, ValueError):
            return json_response({"error": "centerId noto'g'ri"}, 400)
    if request.GET.get("month"):
        conditions.append("p.month=%s")
        params.append(request.GET["month"])
    if request.GET.get("status"):
        conditions.append("p.status=%s")
        params.append(request.GET["status"])

    where = (" WHERE " + " AND ".join(conditions)) if conditions else ""
    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            SELECT p.id, u.first_name, u.last_name, g.name AS group_name,
                   c.name AS center_name, p.amount,
                   {PAID_NORM} AS paid_norm, p.status, p.month, p.paid_date, p.created_at
            FROM payments p
            {CENTER_JOIN}
            JOIN users u ON u.id=st.user_id
            LEFT JOIN centers c ON c.id=COALESCE(st.center_id, g.center_id)
            {where}
            ORDER BY p.created_at DESC
            """,
            params,
        )
        rows = cursor.fetchall()

    return json_response([
        {
            "id": r[0], "studentName": f"{r[1]} {r[2]}",
            "groupName": r[3], "centerName": r[4] or "Belgilanmagan",
            "amount": r[5], "paidAmount": r[6], "remaining": max(0, r[5] - r[6]),
            "status": r[7], "month": r[8], "paidDate": r[9], "createdAt": r[10],
        }
        for r in rows
    ])


# ── SAYT EGASI: AI (Gemini) sozlamalari ───────────────────────────

def _env_file_path():
    """Loyiha ildizidagi .env faylini yuqoriga qarab qidiradi."""
    current = os.path.dirname(os.path.abspath(__file__))
    for _ in range(8):
        candidate = os.path.join(current, ".env")
        if os.path.isfile(candidate):
            return candidate
        parent = os.path.dirname(current)
        if parent == current:
            break
        current = parent
    return None


def _update_env_file(path, updates):
    """Berilgan kalitlarni .env faylida yangilaydi (qolganlarini saqlaydi)."""
    lines = []
    if os.path.isfile(path):
        with open(path, encoding="utf-8") as f:
            lines = f.read().splitlines()
    remaining = dict(updates)
    new_lines = []
    for line in lines:
        stripped = line.strip()
        if stripped and not stripped.startswith("#") and "=" in stripped:
            key = stripped.partition("=")[0].strip()
            if key in remaining:
                new_lines.append(f"{key}={remaining.pop(key)}")
                continue
        new_lines.append(line)
    for key, value in remaining.items():
        new_lines.append(f"{key}={value}")
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(new_lines) + "\n")
    os.replace(tmp, path)


def _key_preview(key):
    if not key:
        return None
    if len(key) <= 8:
        return "••••"
    return f"{key[:4]}••••{key[-4:]}"


@csrf_exempt
@require_http_methods(["GET"])
@require_auth
@require_role("owner")
def ai_settings(request):
    key = os.environ.get("GEMINI_API_KEY", "")
    # Gemini API kalitlari odatda "AIza" bilan boshlanadi; boshqa
    # ko'rinishdagi kalit (masalan OAuth token) Google tomonidan rad etiladi.
    looks_valid = key.startswith("AIza")
    return json_response({
        "configured": bool(key),
        "keyPreview": _key_preview(key),
        "looksValid": looks_valid,
        "model": os.environ.get("GEMINI_MODEL", "gemini-2.5-flash"),
    })


@csrf_exempt
@require_http_methods(["PUT", "POST"])
@require_auth
@require_role("owner")
def update_ai_settings(request):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)

    api_key = str(body.get("apiKey") or "").strip()
    model = str(body.get("model") or os.environ.get("GEMINI_MODEL") or "gemini-2.5-flash").strip()
    if len(api_key) < 20:
        return json_response(
            {"error": "API kalit juda qisqa. AI Studio'dan to'liq kalitni nusxalang."}, 400
        )
    if model and not model.startswith("gemini-"):
        model = f"gemini-{model}"
    if len(model) > 80 or any(c.isspace() for c in model):
        return json_response({"error": "Model nomi noto'g'ri"}, 400)

    old_key = os.environ.get("GEMINI_API_KEY")
    old_model = os.environ.get("GEMINI_MODEL")
    old_invalid = ai._GEMINI_KEY_INVALID

    # Avval kalitni Google'da sinab ko'ramiz — yaroqsiz kalit saqlanmaydi.
    os.environ["GEMINI_API_KEY"] = api_key
    os.environ["GEMINI_MODEL"] = model
    ai._GEMINI_KEY_INVALID = False
    try:
        test_result = ai.call_gemini(
            "Reply with the single word OK", max_tokens=20, max_retries=1
        )
    except Exception:
        test_result = ""
    if not test_result:
        err = ai.LAST_ERROR or {}
        status = err.get("status")
        # Eski holatni tiklaymiz
        if old_key is None:
            os.environ.pop("GEMINI_API_KEY", None)
        else:
            os.environ["GEMINI_API_KEY"] = old_key
        if old_model is None:
            os.environ.pop("GEMINI_MODEL", None)
        else:
            os.environ["GEMINI_MODEL"] = old_model
        ai._GEMINI_KEY_INVALID = old_invalid
        if status == 429:
            msg = "Google limiti tugagan. Bir oz kutib qayta urinib ko'ring."
        elif status == 404:
            msg = "Bunday model nomi topilmadi. Masalan: gemini-2.5-flash"
        elif status in (400, 401, 403):
            msg = "Kalit noto'g'ri yoki faol emas. AI Studio'dan yangi kalit oling."
        else:
            msg = "Kalitni tekshirib bo'lmadi. Internet aloqasini tekshirib, qayta urinib ko'ring."
        return json_response({"error": msg}, 400)

    env_path = _env_file_path()
    if not env_path:
        return json_response({"error": ".env fayli topilmadi"}, 500)
    try:
        _update_env_file(env_path, {
            "GEMINI_API_KEY": api_key,
            "GEMINI_MODEL": model,
        })
    except Exception as e:
        return json_response({"error": f".env faylini saqlab bo'lmadi: {e}"}, 500)

    log_action(request, "update_ai_settings", f"Gemini kaliti yangilandi (model={model})")
    return json_response({
        "ok": True,
        "configured": True,
        "keyPreview": _key_preview(api_key),
        "looksValid": True,
        "model": model,
    })


@csrf_exempt
@require_http_methods(["POST"])
@require_auth
@require_role("owner")
def test_ai_settings(request):
    """Hozir saqlangan Gemini kaliti va modelini Google'da sinab ko'radi."""
    key = os.environ.get("GEMINI_API_KEY", "")
    model = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash")
    if not key:
        return json_response({"ok": False, "error": "Gemini kaliti hali kiritilmagan."}, 400)

    old_invalid = ai._GEMINI_KEY_INVALID
    ai._GEMINI_KEY_INVALID = False
    try:
        result = ai.call_gemini(
            "Reply with the single word OK", max_tokens=20, max_retries=1
        )
    except Exception:
        result = ""
    err = ai.LAST_ERROR or {}
    status = err.get("status")

    if not result:
        if status in (400, 401, 403):
            ai._GEMINI_KEY_INVALID = True
            msg = "Kalit noto'g'ri yoki faol emas. AI Studio'dan yangi kalit oling."
        elif status == 404:
            ai._GEMINI_KEY_INVALID = old_invalid
            msg = "Bunday model nomi topilmadi. Model maydoniga gemini-2.5-flash yozib qayta saqlang."
        elif status == 429:
            ai._GEMINI_KEY_INVALID = old_invalid
            msg = "Google limiti tugagan. Bir oz kutib qayta urinib ko'ring."
        else:
            ai._GEMINI_KEY_INVALID = old_invalid
            msg = "Kalitni tekshirib bo'lmadi. Internet aloqasini tekshirib, qayta urinib ko'ring."
        return json_response({"ok": False, "error": msg, "model": model}, 400)

    ai._GEMINI_KEY_INVALID = False
    return json_response({
        "ok": True,
        "message": "Kalit ishlayapti — Gemini javob berdi.",
        "model": model,
    })
