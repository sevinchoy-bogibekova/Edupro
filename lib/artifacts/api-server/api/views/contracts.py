import json
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from django.db import connection
from django.http import HttpResponse
from api.utils import require_auth, require_role, log_action, fetchall_dict, json_response, get_int_param, BadQueryParam
 
 
def contract_view_query(where="", params=None):
    sql = """
        SELECT c.id, c.student_id, u.first_name, u.last_name,
               c.contract_number, c.amount, c.signed_at, c.status, c.notes, c.created_at
        FROM contracts c
        JOIN students st ON st.id=c.student_id
        JOIN users u ON u.id=st.user_id
    """
    if where:
        sql += " WHERE " + where
    sql += " ORDER BY c.created_at DESC"
    with connection.cursor() as cursor:
        cursor.execute(sql, params or [])
        return fetchall_dict(cursor)
 
 
def to_view(row):
    return {
        "id": row["id"], "studentId": row["student_id"],
        "studentName": f"{row['first_name']} {row['last_name']}",
        "contractNumber": row["contract_number"], "amount": row["amount"],
        "signedAt": row["signed_at"], "status": row["status"],
        "notes": row["notes"], "createdAt": row["created_at"],
    }
 
 
@csrf_exempt
@require_http_methods(["GET"])
@require_auth
def list_contracts(request):
    user = request.user_obj
    conditions = []
    params = []
 
    if user["role"] == "student":
        with connection.cursor() as cursor:
            cursor.execute("SELECT id FROM students WHERE user_id=%s", [user["id"]])
            sr = cursor.fetchone()
        if sr:
            conditions.append("c.student_id=%s")
            params.append(sr[0])
        else:
            return json_response([])
    else:
        try:
            v = get_int_param(request, "studentId")
        except BadQueryParam as e:
            return json_response({"error": str(e)}, 400)
        if v is not None:
            conditions.append("c.student_id=%s")
            params.append(v)
 
    where = " AND ".join(conditions)
    rows = contract_view_query(where, params)
    return json_response([to_view(r) for r in rows])
 
 
@csrf_exempt
@require_http_methods(["POST"])
@require_auth
@require_role("admin")
def create_contract(request):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
    for f in ["studentId", "contractNumber", "amount"]:
        if body.get(f) is None:
            return json_response({"error": f"{f} majburiy"}, 400)
    with connection.cursor() as cursor:
        cursor.execute(
            """INSERT INTO contracts (student_id, contract_number, amount, signed_at, status, notes)
               VALUES (%s,%s,%s,%s,%s,%s) RETURNING id""",
            [body["studentId"], body["contractNumber"], body["amount"],
             body.get("signedAt"), body.get("status", "active"), body.get("notes")],
        )
        cid = cursor.fetchone()[0]
    log_action(request, "create_contract", body["contractNumber"])
    rows = contract_view_query("c.id=%s", [cid])
    return json_response(to_view(rows[0]), 201)
 
 
@csrf_exempt
@require_http_methods(["PATCH"])
@require_auth
@require_role("admin")
def update_contract(request, pk):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
    field_map = {
        "contractNumber": "contract_number", "amount": "amount",
        "signedAt": "signed_at", "status": "status", "notes": "notes",
    }
    updates = {field_map[k]: v for k, v in body.items() if k in field_map}
    if not updates:
        return json_response({"error": "No fields to update"}, 400)
    set_clause = ", ".join(f"{k}=%s" for k in updates)
    with connection.cursor() as cursor:
        cursor.execute(
            f"UPDATE contracts SET {set_clause} WHERE id=%s RETURNING id",
            list(updates.values()) + [pk],
        )
        row = cursor.fetchone()
    if not row:
        return json_response({"error": "Contract not found"}, 404)
    log_action(request, "update_contract", str(pk))
    rows = contract_view_query("c.id=%s", [pk])
    return json_response(to_view(rows[0]))
 
 
@csrf_exempt
@require_http_methods(["DELETE"])
@require_auth
@require_role("admin")
def delete_contract(request, pk):
    with connection.cursor() as cursor:
        cursor.execute("DELETE FROM contracts WHERE id=%s RETURNING id", [pk])
        row = cursor.fetchone()
    if not row:
        return json_response({"error": "Contract not found"}, 404)
    log_action(request, "delete_contract", str(pk))
    return HttpResponse(status=204)
 