import json
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from django.db import connection
from django.http import HttpResponse
from api.utils import require_auth, require_role, log_action, fetchall_dict, json_response, get_int_param, BadQueryParam
 
 
def payment_view_query(where="", params=None):
    sql = """
        SELECT p.id, p.student_id, u.first_name, u.last_name,
               g.name as group_name, p.amount, p.paid_amount,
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
 
 
def to_view(row):
    return {
        "id": row["id"], "studentId": row["student_id"],
        "studentName": f"{row['first_name']} {row['last_name']}",
        "groupName": row["group_name"],
        "amount": row["amount"], "paidAmount": row["paid_amount"],
        "status": row["status"], "month": row["month"],
        "paidDate": row["paid_date"], "createdAt": row["created_at"],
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
                       COUNT(DISTINCT p.student_id) FILTER (WHERE p.status='paid')::int AS paid_students,
                      COUNT(p.id)::int AS payment_count
               FROM groups g
               LEFT JOIN students st ON st.group_id=g.id
               LEFT JOIN payments p ON p.student_id=st.id
               GROUP BY g.id, g.name ORDER BY g.name"""
        )
        return json_response([
            {"groupId": r[0], "groupName": r[1], "studentCount": r[2],
             "paidStudents": r[3], "paymentCount": r[4]}
            for r in cursor.fetchall()
        ])
 
 
@csrf_exempt
@require_http_methods(["GET"])
@require_auth
@require_role("admin", "receptionist")
def list_debtors(request):
    rows = payment_view_query("p.status IN ('unpaid','partial')", [])
    return json_response([to_view(r) for r in rows])
 
 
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
 
    with connection.cursor() as cursor:
        cursor.execute(
            """INSERT INTO payments (student_id, amount, paid_amount, status, month, paid_date)
               VALUES (%s,%s,%s,%s,%s,%s) RETURNING id""",
            [body["studentId"], body["amount"], body.get("paidAmount"),
             body.get("status", "unpaid"), body["month"], body.get("paidDate")],
        )
        pay_id = cursor.fetchone()[0]
 
    log_action(request, "create_payment", str(pay_id))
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
 
    field_map = {
        "amount": "amount", "paidAmount": "paid_amount",
        "status": "status", "month": "month", "paidDate": "paid_date",
    }
    updates = {field_map[k]: v for k, v in body.items() if k in field_map}
    if not updates:
        return json_response({"error": "No fields to update"}, 400)
 
    set_clause = ", ".join(f"{k}=%s" for k in updates)
    with connection.cursor() as cursor:
        cursor.execute(
            f"UPDATE payments SET {set_clause} WHERE id=%s RETURNING id",
            list(updates.values()) + [pk],
        )
        row = cursor.fetchone()
    if not row:
        return json_response({"error": "Payment not found"}, 404)
 
    log_action(request, "update_payment", str(pk))
    rows = payment_view_query("p.id=%s", [pk])
    return json_response(to_view(rows[0]))
 
 
@csrf_exempt
@require_http_methods(["DELETE"])
@require_auth
@require_role("admin", "receptionist")
def delete_payment(request, pk):
    with connection.cursor() as cursor:
        cursor.execute("DELETE FROM payments WHERE id=%s RETURNING id", [pk])
        row = cursor.fetchone()
    if not row:
        return json_response({"error": "Payment not found"}, 404)
    log_action(request, "delete_payment", str(pk))
    return HttpResponse(status=204)
 