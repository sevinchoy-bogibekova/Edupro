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
    if request.GET.get("userId"):
        try:
            conditions.append("al.user_id=%s")
            params.append(int(request.GET["userId"]))
        except (TypeError, ValueError):
            pass
    if request.GET.get("search"):
        conditions.append("(al.details ILIKE %s OR al.action ILIKE %s)")
        term = f"%{request.GET['search']}%"
        params.extend([term, term])
    if request.GET.get("from"):
        conditions.append("al.created_at >= %s")
        params.append(request.GET["from"])
    if request.GET.get("to"):
        conditions.append("al.created_at < (%s::date + INTERVAL '1 day')")
        params.append(request.GET["to"])

    where = " WHERE " + " AND ".join(conditions) if conditions else ""
    try:
        limit = max(1, min(int(request.GET.get("limit", 500)), 2000))
    except (TypeError, ValueError):
        limit = 500

    sql = f"""
        SELECT al.id, al.user_id,
               u.first_name as user_first_name, u.last_name as user_last_name,
               al.role, al.action, al.details, al.ip_address, al.created_at
        FROM audit_logs al
        LEFT JOIN users u ON u.id=al.user_id
        {where}
        ORDER BY al.created_at DESC LIMIT %s
    """
    params.append(limit)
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
