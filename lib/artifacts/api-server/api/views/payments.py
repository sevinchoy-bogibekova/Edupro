import json
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from django.db import connection
from django.http import HttpResponse
from api.utils import require_auth, require_role, log_action, fetchall_dict, json_response, get_int_param, BadQueryParam


# To'lov holatlari:
#   paid      - to'liq to'langan
#   partial   - qisman to'langan
#   unpaid    - to'lanmagan (qarzdor)
#   exempt    - bu oyda to'lov qilishi shart emas (to'lovdan ozod)
#   deferred  - to'lov keyingi oyga qoldirildi
VALID_STATUSES = ("paid", "partial", "unpaid", "exempt", "deferred")
NON_DEBT_STATUSES = ("paid", "exempt", "deferred")


def payment_view_query(where="", params=None):
    sql = """
        SELECT p.id, p.student_id, u.first_name, u.last_name,
               st.group_id, g.name as group_name, p.amount, p.paid_amount,
               p.status, p.month, p.paid_date, p.created_at
        FROM payments p
        JOIN students st ON st.id=p.student_id
        JOIN users u ON u.id=st.user_id
        LEFT JOIN groups g ON g.id=st.group_id
    """
    if where:
        sql += " WHERE " + where
    sql += " ORDER BY p.created_at DESC"
    with connection.cursor() as cursor:
        cursor.execute(sql, params or [])
        return fetchall_dict(cursor)


def normalize_payment(amount, paid_amount, status):
    """To'lov summalarini izchil holatga keltiradi.

    Eski yozuvlarda status='paid' bo'lsa-da paid_amount=NULL bo'lishi mumkin.
    Bunday holatda to'langan summa jami summaga teng deb olinadi — shunda
    o'quvchi profilidagi "To'langan" va "Qoldiq" ko'rsatkichlari to'g'ri
    chiqadi. Ma'lumotlar bazasi sxemasi o'zgarmaydi.
    """
    amount = int(amount or 0)
    paid = int(paid_amount or 0)
    if status == "paid":
        paid = amount
    elif status in ("unpaid", "exempt", "deferred"):
        paid = paid if paid else 0
    elif status == "partial":
        paid = max(0, min(paid, amount))
    return amount, paid


def to_view(row):
    amount, paid = normalize_payment(row["amount"], row["paid_amount"], row["status"])
    remaining = max(0, amount - paid)
    return {
        "id": row["id"], "studentId": row["student_id"],
        "studentName": f"{row['first_name']} {row['last_name']}",
        "groupId": row["group_id"], "groupName": row["group_name"],
        "amount": amount, "paidAmount": paid, "remaining": remaining,
        "status": row["status"], "month": row["month"],
        "paidDate": row["paid_date"], "createdAt": row["created_at"],
        "isDebtor": row["status"] not in NON_DEBT_STATUSES and remaining > 0,
    }


@csrf_exempt
@require_http_methods(["GET"])
@require_auth
def list_payments(request):
    conditions = []
    params = []
    try:
        if (v := get_int_param(request, "studentId")) is not None:
            conditions.append("p.student_id=%s")
            params.append(v)
    except BadQueryParam as e:
        return json_response({"error": str(e)}, 400)
    try:
        if (v := get_int_param(request, "groupId")) is not None:
            conditions.append("st.group_id=%s")
            params.append(v)
    except BadQueryParam as e:
        return json_response({"error": str(e)}, 400)
    if request.GET.get("status"):
        conditions.append("p.status=%s")
        params.append(request.GET["status"])
    if request.GET.get("month"):
        conditions.append("p.month=%s")
        params.append(request.GET["month"])
    where = " AND ".join(conditions)
    rows = payment_view_query(where, params)
    return json_response([to_view(r) for r in rows])


@csrf_exempt
@require_http_methods(["GET"])
@require_auth
@require_role("admin", "receptionist")
def group_payment_summary(request):
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT g.id, g.name, COUNT(DISTINCT st.id)::int AS student_count,
                      COUNT(DISTINCT p.student_id) FILTER (
                          WHERE p.status='paid'
                             OR (p.status='partial' AND COALESCE(p.paid_amount,0) >= p.amount)
                      )::int AS paid_students,
                      COUNT(DISTINCT p.student_id) FILTER (
                          WHERE p.status IN ('unpaid','partial')
                            AND p.amount > COALESCE(p.paid_amount,0)
                      )::int AS debtor_students,
                      COUNT(p.id)::int AS payment_count
               FROM groups g
               LEFT JOIN students st ON st.group_id=g.id
               LEFT JOIN payments p ON p.student_id=st.id
               GROUP BY g.id, g.name ORDER BY g.name"""
        )
        return json_response([
            {"groupId": r[0], "groupName": r[1], "studentCount": r[2],
             "paidStudents": r[3], "debtorStudents": r[4], "paymentCount": r[5]}
            for r in cursor.fetchall()
        ])


@csrf_exempt
@require_http_methods(["GET"])
@require_auth
@require_role("admin", "receptionist")
def list_debtors(request):
    """Qarzdorlarni o'quvchi bo'yicha jamlangan holda qaytaradi.

    Har bir o'quvchi uchun ism, guruh, jami qarz, to'langan summa va
    qaysi oylar uchun qarzdorligi ko'rsatiladi.
    """
    conditions = ["p.status IN ('unpaid','partial')"]
    params = []
    try:
        if (v := get_int_param(request, "groupId")) is not None:
            conditions.append("st.group_id=%s")
            params.append(v)
    except BadQueryParam as e:
        return json_response({"error": str(e)}, 400)

    rows = payment_view_query(" AND ".join(conditions), params)

    grouped = {}
    for row in rows:
        amount, paid = normalize_payment(row["amount"], row["paid_amount"], row["status"])
        remaining = max(0, amount - paid)
        if remaining <= 0:
            continue
        sid = row["student_id"]
        item = grouped.get(sid)
        if not item:
            item = {
                "studentId": sid,
                "studentName": f"{row['first_name']} {row['last_name']}",
                "groupId": row["group_id"],
                "groupName": row["group_name"],
                "amount": 0,
                "paidAmount": 0,
                "remaining": 0,
                "debt": 0,
                "months": [],
                "paymentIds": [],
            }
            grouped[sid] = item
        item["amount"] += amount
        item["paidAmount"] += paid
        item["remaining"] += remaining
        item["debt"] += remaining
        item["paymentIds"].append(row["id"])
        item["months"].append({
            "id": row["id"],
            "month": row["month"],
            "amount": amount,
            "paidAmount": paid,
            "remaining": remaining,
            "status": row["status"],
        })

    result = list(grouped.values())
    for item in result:
        item["months"].sort(key=lambda m: m["month"])
        item["status"] = "partial" if item["paidAmount"] > 0 else "unpaid"
        item["month"] = item["months"][0]["month"] if item["months"] else None

    result.sort(key=lambda x: (-x["debt"], x["studentName"]))
    return json_response(result)


def _validate_status(value):
    return value if value in VALID_STATUSES else "unpaid"


def _payment_state(amount, paid_amount, status):
    """Kiritilgan qiymatlardan izchil (status, paid_amount) yasaydi."""
    amount = int(amount or 0)
    paid = int(paid_amount or 0)
    status = _validate_status(status)
    if status == "paid":
        return "paid", amount
    if status == "partial":
        paid = max(0, min(paid, amount))
        if paid <= 0:
            return "unpaid", 0
        if paid >= amount:
            return "paid", amount
        return "partial", paid
    # unpaid / exempt / deferred
    return status, 0


def _student_label(student_id):
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT u.first_name, u.last_name FROM students st
               JOIN users u ON u.id=st.user_id WHERE st.id=%s""",
            [student_id],
        )
        row = cursor.fetchone()
    return f"{row[0]} {row[1]}" if row else str(student_id)


@csrf_exempt
@require_http_methods(["POST"])
@require_auth
@require_role("admin", "receptionist")
def create_payment(request):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)

    for f in ["studentId", "amount", "month"]:
        if body.get(f) is None:
            return json_response({"error": f"{f} majburiy"}, 400)

    amount = int(body["amount"])
    if amount <= 0:
        return json_response({"error": "Summa 0 dan katta bo'lishi kerak"}, 400)

    status, paid_amount = _payment_state(
        amount, body.get("paidAmount"), body.get("status", "unpaid")
    )

    with connection.cursor() as cursor:
        cursor.execute(
            """INSERT INTO payments (student_id, amount, paid_amount, status, month, paid_date)
               VALUES (%s,%s,%s,%s,%s,%s) RETURNING id""",
            [body["studentId"], amount, paid_amount, status, body["month"], body.get("paidDate")],
        )
        pay_id = cursor.fetchone()[0]

    log_action(
        request, "create_payment",
        f"{_student_label(body['studentId'])} — {body['month']} — {amount} so'm ({status})",
    )
    rows = payment_view_query("p.id=%s", [pay_id])
    return json_response(to_view(rows[0]), 201)


@csrf_exempt
@require_http_methods(["PATCH"])
@require_auth
@require_role("admin", "receptionist")
def update_payment(request, pk):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)

    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT student_id, amount, paid_amount, status, month FROM payments WHERE id=%s",
            [pk],
        )
        current = cursor.fetchone()
    if not current:
        return json_response({"error": "Payment not found"}, 404)

    student_id, cur_amount, cur_paid, cur_status, cur_month = current
    amount = int(body.get("amount", cur_amount) or 0)
    status = body.get("status", cur_status)
    paid_input = body.get("paidAmount", cur_paid)
    status, paid_amount = _payment_state(amount, paid_input, status)

    updates = {
        "amount": amount,
        "paid_amount": paid_amount,
        "status": status,
    }
    if "month" in body:
        updates["month"] = body["month"]
    if "paidDate" in body:
        updates["paid_date"] = body["paidDate"]

    set_clause = ", ".join(f"{k}=%s" for k in updates)
    with connection.cursor() as cursor:
        cursor.execute(
            f"UPDATE payments SET {set_clause} WHERE id=%s RETURNING id",
            list(updates.values()) + [pk],
        )
        row = cursor.fetchone()
    if not row:
        return json_response({"error": "Payment not found"}, 404)

    month = updates.get("month", cur_month)
    log_action(
        request, "update_payment",
        f"{_student_label(student_id)} — {month} — {amount} so'm ({status})",
    )
    rows = payment_view_query("p.id=%s", [pk])
    return json_response(to_view(rows[0]))


@csrf_exempt
@require_http_methods(["DELETE"])
@require_auth
@require_role("admin", "receptionist")
def delete_payment(request, pk):
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT p.student_id, p.amount, p.month, u.first_name, u.last_name
               FROM payments p
               JOIN students st ON st.id=p.student_id
               JOIN users u ON u.id=st.user_id
               WHERE p.id=%s""",
            [pk],
        )
        info = cursor.fetchone()
        cursor.execute("DELETE FROM payments WHERE id=%s RETURNING id", [pk])
        row = cursor.fetchone()
    if not row:
        return json_response({"error": "Payment not found"}, 404)
    if info:
        log_action(
            request, "delete_payment",
            f"{info[3]} {info[4]} — {info[2]} — {info[1]} so'm o'chirildi",
        )
    else:
        log_action(request, "delete_payment", str(pk))
    return HttpResponse(status=204)
