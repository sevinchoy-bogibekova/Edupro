
import json
import secrets
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from django.db import connection
from django.db.utils import IntegrityError
from django.http import HttpResponse
from api.utils import (
    require_auth, require_role, log_action, describe_fields, fetchall_dict,
    fetchone_dict, hash_password, json_response, center_scope,
)


def center_condition(request, column, params, allow_unassigned=False):
    """Markaz administratori uchun guruh filtri."""
    center_id = center_scope(request)
    if center_id is None:
        return None
    if allow_unassigned:
        params.extend([center_id, center_id])
        return f"({column}=%s OR {column} IS NULL)"
    params.append(center_id)
    return f"{column}=%s"
 
 
def group_view_query(where="", params=None):
    sql = """
        SELECT g.id, g.name, g.teacher_id, g.subject_id, s.name as subject_name,
               g.start_date, g.end_date, g.start_time, g.end_time,
               g.schedule_days, g.schedule_type, g.active,
               g.center_id, c.name as center_name,
               u.first_name as teacher_first_name, u.last_name as teacher_last_name,
               (SELECT COUNT(*) FROM students st WHERE st.group_id=g.id) as student_count
        FROM groups g
        LEFT JOIN subjects s ON s.id = g.subject_id
        LEFT JOIN centers c ON c.id = g.center_id
        LEFT JOIN teachers t ON t.id = g.teacher_id
        LEFT JOIN users u ON u.id = t.user_id
    """
    if where:
        sql += " WHERE " + where
    sql += " ORDER BY g.name"
    with connection.cursor() as cursor:
        cursor.execute(sql, params or [])
        return fetchall_dict(cursor)
 
 
def row_to_view(row):
    teacher_name = None
    if row.get("teacher_first_name"):
        teacher_name = f"{row['teacher_first_name']} {row['teacher_last_name']}"
    return {
        "id": row["id"], "name": row["name"],
        "teacherId": row["teacher_id"], "teacherName": teacher_name,
        "subjectId": row["subject_id"], "subjectName": row["subject_name"],
        "startDate": row["start_date"], "endDate": row["end_date"],
        "startTime": row["start_time"], "endTime": row["end_time"],
        "scheduleDays": row["schedule_days"], "scheduleType": row["schedule_type"],
        "active": row["active"],
        "studentCount": row["student_count"],
        "centerId": row["center_id"], "centerName": row["center_name"],
    }
 
 
@csrf_exempt
@require_http_methods(["GET"])
@require_auth
def list_groups(request):
    conditions = []
    params = []
    if request.GET.get("teacherId"):
        try:
            conditions.append("g.teacher_id=%s")
            params.append(int(request.GET["teacherId"]))
        except (TypeError, ValueError):
            pass
    cond = center_condition(request, "g.center_id", params)
    if cond:
        conditions.append(cond)
    where = " AND ".join(conditions)
    rows = group_view_query(where, params)
    return json_response([row_to_view(r) for r in rows])
 
 
@csrf_exempt
@require_http_methods(["GET"])
@require_auth
def get_group(request, pk):
    params = []
    cond = center_condition(request, "g.center_id", params)
    where = "g.id=%s" + (f" AND {cond}" if cond else "")
    rows = group_view_query(where, [pk] + params)
    if not rows:
        return json_response({"error": "Group not found"}, 404)
    view = row_to_view(rows[0])
 
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT st.id, u.first_name, u.last_name, u.photo_url, u.username
               FROM students st JOIN users u ON u.id=st.user_id
               WHERE st.group_id=%s ORDER BY u.last_name""",
            [pk],
        )
        students = [
            {"id": r[0], "firstName": r[1], "lastName": r[2],
             "photoUrl": r[3], "username": r[4]}
            for r in cursor.fetchall()
        ]
    view["students"] = students
    return json_response(view)
 
 
@csrf_exempt
@require_http_methods(["POST"])
@require_auth
@require_role("admin")
def create_group(request):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
 
    if not body.get("name"):
        return json_response({"error": "name majburiy"}, 400)

    start_date = (str(body.get("startDate") or "")).strip()
    if not start_date:
        return json_response({"error": "Boshlanish sanasi kiritilishi shart"}, 400)
 
    with connection.cursor() as cursor:
        cursor.execute(
            """INSERT INTO groups (name, teacher_id, subject_id, start_date, end_date,
               start_time, end_time, schedule_days, schedule_type, active, center_id)
               VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,
                       COALESCE(%s, (SELECT id FROM centers
                                     ORDER BY is_active DESC, id LIMIT 1))) RETURNING id""",
            [body["name"], body.get("teacherId"), body.get("subjectId"),
             start_date, body.get("endDate") or None,
             body.get("startTime"), body.get("endTime"),
              body.get("scheduleDays"), body.get("scheduleType", "offline"),
              bool(body.get("active", False)),
              center_scope(request) or body.get("centerId") or None],
        )
        group_id = cursor.fetchone()[0]
 
    log_action(request, "create_group",
               f"{body['name']} guruhi qo'shildi (boshlanish: {start_date})")
    rows = group_view_query("g.id=%s", [group_id])
    return json_response(row_to_view(rows[0]), 201)
 
 
@csrf_exempt
@require_http_methods(["PATCH"])
@require_auth
@require_role("admin")
def update_group(request, pk):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
 
    field_map = {
        "name": "name", "teacherId": "teacher_id", "subjectId": "subject_id",
        "startDate": "start_date", "endDate": "end_date",
        "startTime": "start_time", "endTime": "end_time",
        "scheduleDays": "schedule_days", "scheduleType": "schedule_type",
        "active": "active", "centerId": "center_id",
    }
    updates = {field_map[k]: v for k, v in body.items() if k in field_map}
    scope = center_scope(request)
    if scope is not None:
        updates["center_id"] = scope
    if not updates:
        return json_response({"error": "No fields to update"}, 400)

    if scope is not None:
        with connection.cursor() as cursor:
            cursor.execute(
                "SELECT 1 FROM groups WHERE id=%s AND center_id=%s", [pk, scope]
            )
            if not cursor.fetchone():
                return json_response({"error": "Group not found"}, 404)
 
    set_clause = ", ".join(f"{k}=%s" for k in updates)
    with connection.cursor() as cursor:
        cursor.execute(
            f"UPDATE groups SET {set_clause} WHERE id=%s RETURNING id",
            list(updates.values()) + [pk],
        )
        row = cursor.fetchone()
 
    if not row:
        return json_response({"error": "Group not found"}, 404)
 
    rows = group_view_query("g.id=%s", [pk])
    log_action(request, "update_group", f"{updates.get('name') or rows[0]['name']} guruhi tahrirlandi (maydonlar: {describe_fields(updates)})")
    return json_response(row_to_view(rows[0]))
 
 
@csrf_exempt
@require_http_methods(["DELETE"])
@require_auth
@require_role("admin")
def delete_group(request, pk):
    scope = center_scope(request)
    try:
        with connection.cursor() as cursor:
            if scope is not None:
                cursor.execute(
                    "DELETE FROM groups WHERE id=%s AND center_id=%s RETURNING name",
                    [pk, scope],
                )
            else:
                cursor.execute("DELETE FROM groups WHERE id=%s RETURNING name", [pk])
            row = cursor.fetchone()
    except IntegrityError:
        return json_response(
            {"error": "Bu guruhni o'chirib bo'lmaydi — unga o'quvchilar yoki darslar (imtihon, uy vazifa) biriktirilgan."},
            400,
        )
    if not row:
        return json_response({"error": "Group not found"}, 404)
    log_action(request, "delete_group", f"{row[0]} guruhi o'chirildi")
    return HttpResponse(status=204)


@csrf_exempt
@require_http_methods(["POST"])
@require_auth
@require_role("admin", "receptionist")
def activate_group(request, pk):
    scope = center_scope(request)
    with connection.cursor() as cursor:
        if scope is not None:
            cursor.execute(
                "SELECT name, (SELECT COUNT(*) FROM students WHERE group_id=groups.id) "
                "FROM groups WHERE id=%s AND center_id=%s",
                [pk, scope],
            )
        else:
            cursor.execute(
                "SELECT name, (SELECT COUNT(*) FROM students WHERE group_id=groups.id) "
                "FROM groups WHERE id=%s",
                [pk],
            )
        row = cursor.fetchone()
        if not row:
            return json_response({"error": "Group not found"}, 404)
        if row[1] < 1:
            return json_response({"error": "Guruhni faollashtirish uchun kamida 1 nafar o'quvchi kerak"}, 400)
        cursor.execute("UPDATE groups SET active=TRUE WHERE id=%s", [pk])

    # Generate / reset credentials for every student in this group
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT st.id, u.id AS user_id, u.first_name, u.last_name
               FROM students st JOIN users u ON u.id = st.user_id
               WHERE st.group_id = %s ORDER BY u.last_name""",
            [pk],
        )
        students = fetchall_dict(cursor)

    credentials = []
    for st in students:
        first = (st["first_name"] or "").lower().strip().replace(" ", "")
        last  = (st["last_name"]  or "").lower().strip().replace(" ", "")
        base_username = f"{first}.{last}" if first and last else f"student_{secrets.token_hex(4)}"

        # Ensure username is unique
        username = base_username
        suffix = 1
        while True:
            with connection.cursor() as cursor:
                cursor.execute(
                    "SELECT id FROM users WHERE LOWER(username)=LOWER(%s) AND id!=%s",
                    [username, st["user_id"]],
                )
                if not cursor.fetchone():
                    break
            username = f"{base_username}{suffix}"
            suffix += 1

        # Readable password: Firstname + random 3-digit number
        password = f"{(st['first_name'] or 'Student').capitalize()}@{secrets.randbelow(900) + 100}"
        pw_hash  = hash_password(password)

        with connection.cursor() as cursor:
            cursor.execute(
                "UPDATE users SET username=%s, password_hash=%s WHERE id=%s",
                [username, pw_hash, st["user_id"]],
            )

        credentials.append({
            "studentId": st["id"],
            "firstName": st["first_name"],
            "lastName":  st["last_name"],
            "username":  username,
            "password":  password,
        })

    log_action(request, "activate_group", f"{row[0]} guruhi faollashtirildi")
    rows = group_view_query("g.id=%s", [pk])
    result = row_to_view(rows[0])
    result["credentials"] = credentials
    return json_response(result)
 