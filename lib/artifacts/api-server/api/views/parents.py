
import json
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from django.db import connection, transaction
from django.db.utils import IntegrityError
from django.http import HttpResponse
from api.utils import (
    require_auth, require_role, log_action, fetchall_dict, hash_password,
    json_response, center_scope,
)


PARENT_SCOPE = (
    "(u.center_id=%s OR EXISTS (SELECT 1 FROM students s "
    "LEFT JOIN groups g ON g.id=s.group_id "
    "WHERE s.parent_id=p.id AND COALESCE(s.center_id, g.center_id)=%s))"
)


def parent_view(pk, scope=None):
    where = "p.id=%s"
    params = [pk]
    if scope is not None:
        where += " AND " + PARENT_SCOPE
        params.extend([scope, scope])
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT p.id, p.user_id, u.first_name, u.last_name, u.phone, u.username,
                      (SELECT COUNT(*) FROM students s WHERE s.parent_id=p.id) as student_count
               FROM parents p
               INNER JOIN users u ON u.id=p.user_id
               WHERE """ + where,
            params,
        )
        row = cursor.fetchone()
    if not row:
        return None
    return {
        "id": row[0], "userId": row[1], "firstName": row[2], "lastName": row[3],
        "phone": row[4], "username": row[5], "studentCount": row[6],
    }
 
 
@csrf_exempt
@require_http_methods(["GET"])
@require_auth
def list_parents(request):
    scope = center_scope(request)
    where = f" WHERE {PARENT_SCOPE}" if scope is not None else ""
    params = [scope, scope] if scope is not None else []
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT p.id, p.user_id, u.first_name, u.last_name, u.phone, u.username,
                      (SELECT COUNT(*) FROM students s WHERE s.parent_id=p.id) as student_count
               FROM parents p
               INNER JOIN users u ON u.id=p.user_id
               """ + where + """
               ORDER BY u.last_name""",
            params,
        )
        rows = fetchall_dict(cursor)
    result = [
        {
            "id": r["id"], "userId": r["user_id"],
            "firstName": r["first_name"], "lastName": r["last_name"],
            "phone": r["phone"], "username": r["username"],
            "studentCount": r["student_count"],
        }
        for r in rows
    ]
    return json_response(result)
 
 
@csrf_exempt
@require_http_methods(["GET"])
@require_auth
def get_parent(request, pk):
    data = parent_view(pk, center_scope(request))
    if not data:
        return json_response({"error": "Parent not found"}, 404)
    return json_response(data)
 
 
@csrf_exempt
@require_http_methods(["POST"])
@require_auth
@require_role("admin")
def create_parent(request):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
 
    for f in ["firstName", "lastName", "username", "password"]:
        if not body.get(f):
            return json_response({"error": f"{f} majburiy"}, 400)
 
    pw_hash = hash_password(body["password"])
    center_id = center_scope(request)
    username = str(body["username"]).strip().lower()
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT 1 FROM users WHERE LOWER(username)=LOWER(%s)", [username]
        )
        if cursor.fetchone():
            return json_response({"error": "Bu login band, boshqasini tanlang"}, 409)
    try:
        with transaction.atomic():
            with connection.cursor() as cursor:
                cursor.execute(
                    """INSERT INTO users
                           (username, password_hash, role, first_name, last_name,
                            phone, center_id)
                       VALUES (%s,%s,'parent',%s,%s,%s,%s) RETURNING id""",
                    [username, pw_hash, body["firstName"], body["lastName"],
                     body.get("phone"), center_id],
                )
                user_id = cursor.fetchone()[0]
                cursor.execute("INSERT INTO parents (user_id) VALUES (%s) RETURNING id", [user_id])
                parent_id = cursor.fetchone()[0]
    except IntegrityError:
        return json_response({"error": "Bu username allaqachon band"}, 400)
    except Exception as e:
        return json_response({"error": f"Saqlashda xatolik: {str(e)}"}, 500)
 
    log_action(request, "create_parent", f"{body['firstName']} {body['lastName']}")
    return json_response(parent_view(parent_id), 201)
 
 
@csrf_exempt
@require_http_methods(["PATCH"])
@require_auth
@require_role("admin")
def update_parent(request, pk):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
 
    scope = center_scope(request)
    where = "p.id=%s" + (f" AND {PARENT_SCOPE}" if scope is not None else "")
    params = [pk] + ([scope, scope] if scope is not None else [])
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT p.user_id, u.first_name, u.last_name FROM parents p
               JOIN users u ON u.id=p.user_id
               WHERE """ + where,
            params,
        )
        row = cursor.fetchone()
    if not row:
        return json_response({"error": "Parent not found"}, 404)
    user_id, first_name, last_name = row

    fields = {}
    if "firstName" in body: fields["first_name"] = body["firstName"]
    if "lastName" in body: fields["last_name"] = body["lastName"]
    if "phone" in body: fields["phone"] = body["phone"]
 
    if fields:
        set_clause = ", ".join(f"{k}=%s" for k in fields)
        with connection.cursor() as cursor:
            cursor.execute(f"UPDATE users SET {set_clause} WHERE id=%s",
                           list(fields.values()) + [user_id])
 
    log_action(request, "update_parent", f"{first_name} {last_name} tahrirlandi")
    return json_response(parent_view(pk))
 
 
@csrf_exempt
@require_http_methods(["DELETE"])
@require_auth
@require_role("admin")
def delete_parent(request, pk):
    scope = center_scope(request)
    where = "p.id=%s" + (f" AND {PARENT_SCOPE}" if scope is not None else "")
    params = [pk] + ([scope, scope] if scope is not None else [])
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT p.user_id, u.first_name, u.last_name FROM parents p
               JOIN users u ON u.id=p.user_id
               WHERE """ + where,
            params,
        )
        row = cursor.fetchone()
    if not row:
        return json_response({"error": "Parent not found"}, 404)
    user_id, first_name, last_name = row
    try:
        with transaction.atomic():
            with connection.cursor() as cursor:
                # audit_logs.user_id has no ON DELETE rule — detach old log entries
                # instead of blocking the delete; the log text itself stays.
                cursor.execute("UPDATE audit_logs SET user_id=NULL WHERE user_id=%s", [user_id])
            with connection.cursor() as cursor:
                cursor.execute("DELETE FROM users WHERE id=%s", [user_id])
    except IntegrityError:
        return json_response(
            {"error": "Bu ota-onani o'chirib bo'lmadi — kutilmagan bog'liqlik topildi."},
            400,
        )
    log_action(request, "delete_parent", f"{first_name} {last_name} o'chirildi")
    return HttpResponse(status=204)
 