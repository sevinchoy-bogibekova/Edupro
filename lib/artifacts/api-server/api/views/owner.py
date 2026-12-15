import json
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from django.db import connection
from api.utils import (
    require_auth, require_role, fetchall_dict, json_response, log_action,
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
               c.monthly_fee, c.notes, c.is_active, c.created_at,
               (SELECT COUNT(*) FROM students st
                  LEFT JOIN groups g ON g.id=st.group_id
                 WHERE COALESCE(st.center_id, g.center_id)=c.id)::int AS student_count,
               (SELECT COUNT(*) FROM groups g WHERE g.center_id=c.id)::int AS group_count,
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
        "notes": row["notes"],
        "isActive": row["is_active"],
        "createdAt": row["created_at"],
        "studentCount": row["student_count"],
        "groupCount": row["group_count"],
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
                  WHERE COALESCE(st.center_id, g.center_id) IS NULL)::int
            """
        )
        row = cursor.fetchone()
    keys = [
        "totalRevenue", "monthRevenue", "totalExpected", "totalDebt",
        "paymentCount", "totalCenters", "activeCenters", "totalStudents",
        "activeGroups", "unassignedStudents",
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
    except (TypeError, ValueError):
        return json_response({"error": "Oylik to'lov son bo'lishi kerak"}, 400)
    if monthly_fee < 0:
        return json_response({"error": "Oylik to'lov manfiy bo'lishi mumkin emas"}, 400)

    with connection.cursor() as cursor:
        cursor.execute(
            """INSERT INTO centers (name, address, phone, director_name, monthly_fee, notes, is_active)
               VALUES (%s,%s,%s,%s,%s,%s,%s) RETURNING id""",
            [
                name,
                (body.get("address") or "").strip() or None,
                (body.get("phone") or "").strip() or None,
                (body.get("directorName") or "").strip() or None,
                monthly_fee,
                (body.get("notes") or "").strip() or None,
                bool(body.get("isActive", True)),
            ],
        )
        center_id = cursor.fetchone()[0]

    log_action(request, "create_center", f"Yangi o'quv markaz: {name}")
    rows = center_stats_query("c.id=%s", [center_id])
    return json_response(center_to_view(rows[0]), 201)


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
                """SELECT st.id, u.first_name, u.last_name, g.name
                   FROM students st JOIN users u ON u.id=st.user_id
                   LEFT JOIN groups g ON g.id=st.group_id
                   WHERE st.center_id=%s ORDER BY u.last_name""",
                [pk],
            )
            view["students"] = [
                {"id": r[0], "firstName": r[1], "lastName": r[2], "groupName": r[3]}
                for r in cursor.fetchall()
            ]
            cursor.execute(
                "SELECT id, name, active FROM groups WHERE center_id=%s ORDER BY name",
                [pk],
            )
            view["groups"] = [
                {"id": r[0], "name": r[1], "active": r[2]} for r in cursor.fetchall()
            ]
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
            cursor.execute("DELETE FROM centers WHERE id=%s", [pk])
        log_action(request, "delete_center", f"Markaz o'chirildi: {current['name']}")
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
        "notes": body.get("notes", current["notes"]),
        "is_active": body.get("isActive", current["is_active"]),
    }
    fields["name"] = (str(fields["name"]) or "").strip()
    if not fields["name"]:
        return json_response({"error": "Markaz nomi majburiy"}, 400)
    try:
        fields["monthly_fee"] = int(fields["monthly_fee"] or 0)
    except (TypeError, ValueError):
        return json_response({"error": "Oylik to'lov son bo'lishi kerak"}, 400)
    if fields["monthly_fee"] < 0:
        return json_response({"error": "Oylik to'lov manfiy bo'lishi mumkin emas"}, 400)

    with connection.cursor() as cursor:
        cursor.execute(
            """UPDATE centers SET name=%s, address=%s, phone=%s, director_name=%s,
                      monthly_fee=%s, notes=%s, is_active=%s
               WHERE id=%s""",
            [
                fields["name"], fields["address"] or None, fields["phone"] or None,
                fields["director_name"] or None, fields["monthly_fee"],
                fields["notes"] or None, bool(fields["is_active"]), pk,
            ],
        )

    log_action(request, "update_center", f"Markaz yangilandi: {fields['name']}")
    return json_response(center_to_view(center_stats_query("c.id=%s", [pk])[0]))


@csrf_exempt
@require_http_methods(["GET"])
@require_auth
@require_role("owner", "admin", "receptionist")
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
@require_role("owner", "admin")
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
