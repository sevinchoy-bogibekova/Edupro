from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from django.db import connection
from api.utils import require_auth, require_role, fetchall_dict, json_response


@csrf_exempt
@require_http_methods(["GET"])
@require_auth
@require_role("admin")
def list_audit_logs(request):
    conditions = []
    params = []
    if request.GET.get("action"):
        conditions.append("al.action=%s")
        params.append(request.GET["action"])
    if request.GET.get("role"):
        conditions.append("al.role=%s")
        params.append(request.GET["role"])
    if request.GET.get("search"):
        conditions.append("al.details ILIKE %s")
        params.append(f"%{request.GET['search']}%")

    where = " WHERE " + " AND ".join(conditions) if conditions else ""
    sql = f"""
        SELECT al.id, al.user_id,
               u.first_name as user_first_name, u.last_name as user_last_name,
               al.role, al.action, al.details, al.ip_address, al.created_at
        FROM audit_logs al
        LEFT JOIN users u ON u.id=al.user_id
        {where}
        ORDER BY al.created_at DESC LIMIT 500
    """
    with connection.cursor() as cursor:
        cursor.execute(sql, params)
        rows = fetchall_dict(cursor)

    return json_response([
        {
            "id": r["id"], "userId": r["user_id"],
            "userName": f"{r['user_first_name']} {r['user_last_name']}" if r.get("user_first_name") else None,
            "role": r["role"], "action": r["action"],
            "details": r["details"], "ipAddress": r["ip_address"],
            "createdAt": r["created_at"],
        }
        for r in rows
    ])
