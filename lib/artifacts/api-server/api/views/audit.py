from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from django.db import connection
from api.utils import require_auth, require_role, fetchall_dict, json_response


# Tizimga kirish bilan bog'liq amallar — "Kirishlar tarixi" bo'limida
# ko'rsatiladi va "Amallar tarixi" ro'yxatidan chiqarib tashlanadi.
LOGIN_ACTIONS = ("login", "failed_login", "logout")

# Amal turkumlari. `split_part` ishlatilgani uchun `_` belgisini
# LIKE bilan escape qilish kerak emas.
CATEGORY_SQL = {
    "create": "split_part(al.action,'_',1) IN ('create','import','mark','send')",
    "update": "split_part(al.action,'_',1) IN ('update','activate','grade')",
    "delete": "split_part(al.action,'_',1) = 'delete'",
    "login": "al.action IN ('login','failed_login','logout')",
    "actions": "al.action NOT IN ('login','failed_login','logout')",
}


def _filters(request, include_category=True):
    """Query-string'dan WHERE shartlari va parametrlarni yig'adi."""
    conditions = []
    params = []

    # Sayt egasining amallari hech bir markaz administratoriga ko'rinmaydi.
    # Faqat owner o'zi ularni ko'ra oladi.
    user = getattr(request, "user_obj", None) or {}
    if user.get("role") != "owner":
        conditions.append("COALESCE(al.role, u.role::text) <> 'owner'")
        conditions.append("(al.user_id IS NULL OR u.role <> 'owner')")

    if request.GET.get("action"):
        conditions.append("al.action=%s")
        params.append(request.GET["action"])

    if request.GET.get("role"):
        conditions.append("COALESCE(al.role, u.role::text)=%s")
        params.append(request.GET["role"])

    if request.GET.get("userId"):
        try:
            conditions.append("al.user_id=%s")
            params.append(int(request.GET["userId"]))
        except (TypeError, ValueError):
            pass

    search = (request.GET.get("search") or "").strip()
    if search:
        conditions.append(
            "(al.details ILIKE %s OR al.action ILIKE %s"
            " OR u.first_name ILIKE %s OR u.last_name ILIKE %s"
            " OR CONCAT(u.first_name, ' ', u.last_name) ILIKE %s)"
        )
        term = f"%{search}%"
        params.extend([term, term, term, term, term])

    if request.GET.get("from"):
        conditions.append("al.created_at >= %s")
        params.append(request.GET["from"])

    if request.GET.get("to"):
        conditions.append("al.created_at < (%s::date + INTERVAL '1 day')")
        params.append(request.GET["to"])

    category = (request.GET.get("category") or "").strip()
    if include_category and category in CATEGORY_SQL:
        conditions.append(CATEGORY_SQL[category])

    where = " WHERE " + " AND ".join(conditions) if conditions else ""
    return where, params


@csrf_exempt
@require_http_methods(["GET"])
@require_auth
@require_role("admin")
def list_audit_logs(request):
    where, params = _filters(request)

    try:
        limit = max(1, min(int(request.GET.get("limit", 500)), 2000))
    except (TypeError, ValueError):
        limit = 500

    sql = f"""
        SELECT al.id, al.user_id,
               u.first_name as user_first_name, u.last_name as user_last_name,
               COALESCE(al.role, u.role::text) as role,
               al.action, al.details, al.ip_address, al.user_agent, al.created_at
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
            "userName": f"{r['user_first_name']} {r['user_last_name']}".strip()
                        if r.get("user_first_name") else None,
            "role": r["role"], "action": r["action"],
            "details": r["details"], "ipAddress": r["ip_address"],
            "userAgent": r["user_agent"],
            "createdAt": r["created_at"],
        }
        for r in rows
    ])


@csrf_exempt
@require_http_methods(["GET"])
@require_auth
@require_role("admin")
def audit_stats(request):
    """Joriy filtrlar bo'yicha turkumlar kesimidagi umumiy sonlar.

    Kartochkalar bosilganda ro'yxat filtrlanadi, lekin raqamlar
    filtrga bog'liq bo'lib qolmasligi uchun alohida hisoblanadi.
    """
    where, params = _filters(request, include_category=False)

    sql = f"""
        SELECT
            COUNT(*),
            COUNT(*) FILTER (WHERE {CATEGORY_SQL['create']}),
            COUNT(*) FILTER (WHERE {CATEGORY_SQL['update']}),
            COUNT(*) FILTER (WHERE {CATEGORY_SQL['delete']}),
            COUNT(*) FILTER (WHERE al.action='login'),
            COUNT(*) FILTER (WHERE al.action='failed_login'),
            COUNT(*) FILTER (WHERE al.action='logout')
        FROM audit_logs al
        LEFT JOIN users u ON u.id=al.user_id
        {where}
    """
    with connection.cursor() as cursor:
        cursor.execute(sql, params)
        total, creates, updates, deletes, logins, failed, logouts = cursor.fetchone()

    return json_response({
        "total": total,
        "creates": creates,
        "updates": updates,
        "deletes": deletes,
        "logins": logins,
        "failedLogins": failed,
        "logouts": logouts,
        # "Amallar tarixi" bo'limidagi yozuvlar soni (kirish/chiqishlarsiz)
        "actions": total - logins - failed - logouts,
    })
