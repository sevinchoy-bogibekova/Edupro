
import json
import secrets
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from django.db import connection, transaction
from django.db.utils import IntegrityError
from django.http import HttpResponse
from api.utils import require_auth, require_role, log_action, fetchall_dict, hash_password, json_response
 
 
def student_base_query(where="", params=None):
    sql = """
        SELECT st.id, st.user_id, u.first_name, u.last_name, u.phone, u.photo_url,
               u.username, st.birth_date, st.address, st.parent_id, st.group_id,
               g.name as group_name
        FROM students st
        INNER JOIN users u ON u.id = st.user_id
        LEFT JOIN groups g ON g.id = st.group_id
    """
    if where:
        sql += " WHERE " + where
    sql += " ORDER BY u.last_name"
    with connection.cursor() as cursor:
        cursor.execute(sql, params or [])
        return fetchall_dict(cursor)
 
 
def row_to_view(row, parent_name=None):
    return {
        "id": row["id"], "userId": row["user_id"],
        "firstName": row["first_name"], "lastName": row["last_name"],
        "phone": row["phone"], "photoUrl": row["photo_url"],
        "username": row["username"], "birthDate": row["birth_date"],
        "address": row["address"], "parentId": row["parent_id"],
        "groupId": row["group_id"], "groupName": row["group_name"],
        "parentName": parent_name,
    }
 
 
def get_parent_name(parent_id):
    if not parent_id:
        return None
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT u.first_name, u.last_name FROM parents p JOIN users u ON u.id=p.user_id WHERE p.id=%s",
            [parent_id],
        )
        row = cursor.fetchone()
    return f"{row[0]} {row[1]}" if row else None
 
 
def attendance_rate(student_id):
    with connection.cursor() as cursor:
        cursor.execute("SELECT status FROM attendance WHERE student_id=%s", [student_id])
        rows = cursor.fetchall()
    if not rows:
        return 0
    present = sum(1 for r in rows if r[0] in ("present", "late"))
    return round(present / len(rows) * 100)
 
 
def avg_grade(student_id):
    with connection.cursor() as cursor:
        cursor.execute("SELECT value FROM grades WHERE student_id=%s", [student_id])
        rows = cursor.fetchall()
    if not rows:
        return None
    return round(sum(r[0] for r in rows) / len(rows), 1)
 
 
@csrf_exempt
@require_http_methods(["GET"])
@require_auth
def list_students(request):
    conditions = []
    params = []
    if request.GET.get("groupId"):
        conditions.append("st.group_id=%s")
        params.append(int(request.GET["groupId"]))
    if request.GET.get("parentId"):
        conditions.append("st.parent_id=%s")
        params.append(int(request.GET["parentId"]))
 
    where = " AND ".join(conditions)
    rows = student_base_query(where, params)
    result = []
    for r in rows:
        pname = get_parent_name(r["parent_id"])
        result.append(row_to_view(r, pname))
    return json_response(result)
 
 
@csrf_exempt
@require_http_methods(["GET"])
@require_auth
def get_student(request, pk):
    rows = student_base_query("st.id=%s", [pk])
    if not rows:
        return json_response({"error": "Student not found"}, 404)
    r = rows[0]
    pname = get_parent_name(r["parent_id"])
    view = row_to_view(r, pname)
    view["avgGrade"] = avg_grade(pk)
    view["attendanceRate"] = attendance_rate(pk)
    return json_response(view)
 
 
@csrf_exempt
@require_http_methods(["POST"])
@require_auth
@require_role("admin", "receptionist")
def create_student(request):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
 
    for f in ["firstName", "lastName"]:
        if not body.get(f):
            return json_response({"error": f"{f} majburiy"}, 400)

    username = body.get("username")
    password = body.get("password")
    if request.user_obj["role"] == "receptionist":
        # Reception staff should only need to enter the learner's details.
        # Credentials are still created so the learner can use the LMS later.
        if not username:
            username = f"student_{str(body['firstName']).strip().lower()}_{str(body['lastName']).strip().lower()}_{secrets.token_hex(3)}"
        if not password:
            password = secrets.token_urlsafe(8)
    elif not username or not password:
        return json_response({"error": "username va password majburiy"}, 400)
 
    pw_hash = hash_password(password)
    try:
        with transaction.atomic():
            with connection.cursor() as cursor:
                group_id = body.get("groupId")
                if body.get("groupName") and not group_id:
                    cursor.execute(
                        """INSERT INTO groups (name, active)
                           VALUES (%s, FALSE)
                           ON CONFLICT DO NOTHING
                           RETURNING id""",
                        [body["groupName"].strip()],
                    )
                    created = cursor.fetchone()
                    if created:
                        group_id = created[0]
                    else:
                        cursor.execute("SELECT id FROM groups WHERE name=%s", [body["groupName"].strip()])
                        existing = cursor.fetchone()
                        group_id = existing[0] if existing else None
                cursor.execute(
                    """INSERT INTO users (username, password_hash, role, first_name, last_name, phone)
                       VALUES (%s,%s,'student',%s,%s,%s) RETURNING id""",
                    [username, pw_hash, body["firstName"], body["lastName"], body.get("phone")],
                )
                user_id = cursor.fetchone()[0]
                cursor.execute(
                    """INSERT INTO students (user_id, parent_id, group_id, birth_date, address)
                       VALUES (%s,%s,%s,%s,%s) RETURNING id""",
                    [user_id, body.get("parentId"), group_id,
                     body.get("birthDate"), body.get("address")],
                )
                student_id = cursor.fetchone()[0]
    except IntegrityError:
        return json_response({"error": "Bu username allaqachon band"}, 400)
    except Exception as e:
        return json_response({"error": f"Saqlashda xatolik: {str(e)}"}, 500)
 
    log_action(request, "create_student", f"{body['firstName']} {body['lastName']}")
    rows = student_base_query("st.id=%s", [student_id])
    pname = get_parent_name(rows[0]["parent_id"]) if rows else None
    return json_response(row_to_view(rows[0], pname), 201)
 
 
@csrf_exempt
@require_http_methods(["PATCH"])
@require_auth
@require_role("admin", "receptionist")
def update_student(request, pk):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
 
    with connection.cursor() as cursor:
        cursor.execute("SELECT user_id FROM students WHERE id=%s", [pk])
        row = cursor.fetchone()
    if not row:
        return json_response({"error": "Student not found"}, 404)
    user_id = row[0]
 
    user_fields = {}
    if "firstName" in body: user_fields["first_name"] = body["firstName"]
    if "lastName" in body: user_fields["last_name"] = body["lastName"]
    if "phone" in body: user_fields["phone"] = body["phone"]
 
    student_fields = {}
    if "parentId" in body: student_fields["parent_id"] = body["parentId"]
    if "groupId" in body: student_fields["group_id"] = body["groupId"]
    if "birthDate" in body: student_fields["birth_date"] = body["birthDate"]
    if "address" in body: student_fields["address"] = body["address"]
 
    with connection.cursor() as cursor:
        if user_fields:
            set_clause = ", ".join(f"{k}=%s" for k in user_fields)
            cursor.execute(f"UPDATE users SET {set_clause} WHERE id=%s",
                           list(user_fields.values()) + [user_id])
        if student_fields:
            set_clause = ", ".join(f"{k}=%s" for k in student_fields)
            cursor.execute(f"UPDATE students SET {set_clause} WHERE id=%s",
                           list(student_fields.values()) + [pk])
 
    log_action(request, "update_student", str(pk))
    rows = student_base_query("st.id=%s", [pk])
    pname = get_parent_name(rows[0]["parent_id"]) if rows else None
    return json_response(row_to_view(rows[0], pname))
 
 
@csrf_exempt
@require_http_methods(["DELETE"])
@require_auth
@require_role("admin")
def delete_student(request, pk):
    with connection.cursor() as cursor:
        cursor.execute("SELECT user_id FROM students WHERE id=%s", [pk])
        row = cursor.fetchone()
    if not row:
        return json_response({"error": "Student not found"}, 404)
    user_id = row[0]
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
            {"error": "Bu o'quvchini o'chirib bo'lmadi — kutilmagan bog'liqlik topildi."},
            400,
        )
    log_action(request, "delete_student", str(pk))
    return HttpResponse(status=204)
 