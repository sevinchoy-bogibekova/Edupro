
import json
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from django.db import connection, transaction
from django.db.utils import IntegrityError
from django.http import HttpResponse
from api.utils import (
    require_auth, require_role, log_action, describe_fields, fetchall_dict,
    fetchone_dict, hash_password, json_response, center_scope, unique_username,
)


def teacher_scope_where(request, params):
    center_id = center_scope(request)
    if center_id is None:
        return None
    params.extend([center_id, center_id])
    return ("(u.center_id=%s OR EXISTS (SELECT 1 FROM groups g2 "
            "WHERE g2.teacher_id=t.id AND g2.center_id=%s))")
 
 
def teacher_view_query(where="", params=None):
    sql = """
        SELECT t.id, t.user_id, u.first_name, u.last_name, u.phone, u.photo_url,
               u.username, u.email, u.is_active,
               t.subject_id, s.name as subject_name, t.experience_years
        FROM teachers t
        INNER JOIN users u ON u.id = t.user_id
        LEFT JOIN subjects s ON s.id = t.subject_id
    """
    if where:
        sql += " WHERE " + where
    sql += " ORDER BY u.last_name"
    with connection.cursor() as cursor:
        cursor.execute(sql, params or [])
        return fetchall_dict(cursor)
 
 
def row_to_view(row):
    return {
        "id": row["id"],
        "userId": row["user_id"],
        "firstName": row["first_name"],
        "lastName": row["last_name"],
        "phone": row["phone"],
        "photoUrl": row["photo_url"],
        "username": row["username"],
        "email": row["email"],
        "isActive": row["is_active"],
        "subjectId": row["subject_id"],
        "subjectName": row["subject_name"],
        "experienceYears": row["experience_years"],
    }
 
 
@csrf_exempt
@require_http_methods(["GET"])
@require_auth
def list_teachers(request):
    params = []
    cond = teacher_scope_where(request, params)
    rows = teacher_view_query(cond or "", params)
    return json_response([row_to_view(r) for r in rows])
 
 
@csrf_exempt
@require_http_methods(["GET"])
@require_auth
def get_teacher(request, pk):
    params = []
    cond = teacher_scope_where(request, params)
    where = "t.id=%s" + (f" AND {cond}" if cond else "")
    rows = teacher_view_query(where, [pk] + params)
    if not rows:
        return json_response({"error": "Teacher not found"}, 404)
    return json_response(row_to_view(rows[0]))
 
 
@csrf_exempt
@require_http_methods(["POST"])
@require_auth
@require_role("admin")
def create_teacher(request):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
 
    required = ["firstName", "lastName", "username", "password"]
    for f in required:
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
                            phone, email, center_id)
                       VALUES (%s,%s,'teacher',%s,%s,%s,%s,%s) RETURNING id""",
                    [username, pw_hash, body["firstName"], body["lastName"],
                     body.get("phone"), body.get("email"), center_id],
                )
                user_id = cursor.fetchone()[0]
                cursor.execute(
                    "INSERT INTO teachers (user_id, subject_id, experience_years) VALUES (%s,%s,%s) RETURNING id",
                    [user_id, body.get("subjectId"), body.get("experienceYears")],
                )
                teacher_id = cursor.fetchone()[0]
    except IntegrityError:
        return json_response({"error": "Bu username allaqachon band"}, 400)
    except Exception as e:
        return json_response({"error": f"Saqlashda xatolik: {str(e)}"}, 500)
 
    log_action(request, "create_teacher", f"{body['firstName']} {body['lastName']}")
    rows = teacher_view_query("t.id=%s", [teacher_id])
    return json_response(row_to_view(rows[0]), 201)
 
 
@csrf_exempt
@require_http_methods(["PATCH"])
@require_auth
@require_role("admin")
def update_teacher(request, pk):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
 
    params = []
    cond = teacher_scope_where(request, params)
    where = "t.id=%s" + (f" AND {cond}" if cond else "")
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT t.user_id FROM teachers t JOIN users u ON u.id=t.user_id "
            "WHERE " + where,
            [pk] + params,
        )
        row = cursor.fetchone()
    if not row:
        return json_response({"error": "Teacher not found"}, 404)
    user_id = row[0]
 
    user_fields = {}
    if "firstName" in body: user_fields["first_name"] = body["firstName"]
    if "lastName" in body: user_fields["last_name"] = body["lastName"]
    if "phone" in body: user_fields["phone"] = body["phone"]
    if "email" in body: user_fields["email"] = body["email"]
 
    teacher_fields = {}
    if "subjectId" in body: teacher_fields["subject_id"] = body["subjectId"]
    if "experienceYears" in body: teacher_fields["experience_years"] = body["experienceYears"]
 
    with connection.cursor() as cursor:
        if user_fields:
            set_clause = ", ".join(f"{k}=%s" for k in user_fields)
            cursor.execute(f"UPDATE users SET {set_clause} WHERE id=%s",
                           list(user_fields.values()) + [user_id])
        if teacher_fields:
            set_clause = ", ".join(f"{k}=%s" for k in teacher_fields)
            cursor.execute(f"UPDATE teachers SET {set_clause} WHERE id=%s",
                           list(teacher_fields.values()) + [pk])
 
    rows = teacher_view_query("t.id=%s", [pk])
    name = f"{rows[0]['first_name']} {rows[0]['last_name']}" if rows else str(pk)
    changed = list(user_fields) + list(teacher_fields)
    log_action(
        request, "update_teacher",
        f"{name} tahrirlandi" + (f" (maydonlar: {describe_fields(changed)})" if changed else ""),
    )
    return json_response(row_to_view(rows[0]))
 
 
@csrf_exempt
@require_http_methods(["DELETE"])
@require_auth
@require_role("admin")
def delete_teacher(request, pk):
    params = []
    cond = teacher_scope_where(request, params)
    where = "t.id=%s" + (f" AND {cond}" if cond else "")
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT t.user_id, u.first_name, u.last_name FROM teachers t
               JOIN users u ON u.id=t.user_id
               WHERE """ + where,
            [pk] + params,
        )
        row = cursor.fetchone()
    if not row:
        return json_response({"error": "Teacher not found"}, 404)
    user_id, first_name, last_name = row
    try:
        with transaction.atomic():
            with connection.cursor() as cursor:
                # groups.teacher_id has no ON DELETE rule (RESTRICT), so free those
                # groups up first — the teacher is simply unassigned, group itself stays.
                cursor.execute("UPDATE groups SET teacher_id=NULL WHERE teacher_id=%s", [pk])
            with connection.cursor() as cursor:
                # audit_logs.user_id has no ON DELETE rule either — detach old log
                # entries instead of blocking the delete; the log text itself stays.
                cursor.execute("UPDATE audit_logs SET user_id=NULL WHERE user_id=%s", [user_id])
            with connection.cursor() as cursor:
                # Cascades: complaints, homework, and tests created by this teacher
                # are deleted automatically by the DB (ON DELETE CASCADE in schema).
                cursor.execute("DELETE FROM users WHERE id=%s", [user_id])
    except IntegrityError:
        return json_response(
            {"error": "Bu o'qituvchini o'chirib bo'lmadi — kutilmagan bog'liqlik topildi."},
            400,
        )
    log_action(request, "delete_teacher", f"{first_name} {last_name} o'chirildi")
    return HttpResponse(status=204)
 