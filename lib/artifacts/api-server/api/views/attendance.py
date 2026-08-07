import json
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from django.db import connection, transaction
from django.http import HttpResponse
from api.utils import require_auth, require_role, log_action, fetchall_dict, json_response, get_int_param, BadQueryParam
 
 
def att_view_query(where="", params=None):
    sql = """
        SELECT a.id, a.group_id, a.student_id,
               u.first_name as student_first_name, u.last_name as student_last_name,
               a.date, a.status
        FROM attendance a
        INNER JOIN students st ON st.id=a.student_id
        INNER JOIN users u ON u.id=st.user_id
    """
    if where:
        sql += " WHERE " + where
    sql += " ORDER BY a.date DESC"
    with connection.cursor() as cursor:
        cursor.execute(sql, params or [])
        return fetchall_dict(cursor)
 
 
def to_view(row):
    return {
        "id": row["id"], "groupId": row["group_id"], "studentId": row["student_id"],
        "studentName": f"{row['student_first_name']} {row['student_last_name']}",
        "date": row["date"], "status": row["status"],
    }
 
 
@csrf_exempt
@require_http_methods(["GET"])
@require_auth
def list_attendance(request):
    conditions = []
    params = []
    try:
        if (v := get_int_param(request, "groupId")) is not None:
            conditions.append("a.group_id=%s")
            params.append(v)
        if (v := get_int_param(request, "studentId")) is not None:
            conditions.append("a.student_id=%s")
            params.append(v)
    except BadQueryParam as e:
        return json_response({"error": str(e)}, 400)
    if request.GET.get("date"):
        conditions.append("a.date=%s")
        params.append(request.GET["date"])
    where = " AND ".join(conditions)
    rows = att_view_query(where, params)
    return json_response([to_view(r) for r in rows])
 
 
@csrf_exempt
@require_http_methods(["POST"])
@require_auth
@require_role("admin", "teacher")
def bulk_attendance(request):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
 
    group_id = body.get("groupId")
    date = body.get("date")
    records = body.get("records", [])
    # Always use the authenticated user — never trust client-supplied markedBy
    marked_by = request.user_obj["id"]
 
    if not group_id or not date or not records:
        return json_response({"error": "groupId, date, records majburiy"}, 400)
 
    # Validate every record before touching the DB
    for i, rec in enumerate(records):
        if not isinstance(rec.get("studentId"), int):
            return json_response({"error": f"records[{i}].studentId butun son bo'lishi shart"}, 400)
        if rec.get("status") not in ("present", "absent", "late", "excused"):
            return json_response({"error": f"records[{i}].status noto'g'ri: {rec.get('status')}"}, 400)
 
    try:
        with transaction.atomic():
            with connection.cursor() as cursor:
                cursor.execute(
                    "DELETE FROM attendance WHERE group_id=%s AND date=%s", [group_id, date]
                )
                for rec in records:
                    cursor.execute(
                        """INSERT INTO attendance (group_id, student_id, date, status, marked_by)
                           VALUES (%s,%s,%s,%s,%s)""",
                        [group_id, rec["studentId"], date, rec["status"], marked_by],
                    )
    except Exception as e:
        return json_response({"error": f"Saqlashda xatolik: {str(e)}"}, 500)
 
    log_action(request, "mark_attendance", f"group {group_id} on {date}")
 
    # Notify parents of absent/late students
    absent_ids = [r["studentId"] for r in records if r["status"] in ("absent", "late")]
    if absent_ids:
        try:
            with connection.cursor() as cursor:
                placeholders = ",".join(["%s"] * len(absent_ids))
                cursor.execute(
                    f"SELECT id, parent_id FROM students WHERE id IN ({placeholders})",
                    absent_ids,
                )
                students = cursor.fetchall()
            for sid, pid in students:
                if pid:
                    with connection.cursor() as cursor:
                        cursor.execute("SELECT user_id FROM parents WHERE id=%s", [pid])
                        pr = cursor.fetchone()
                    if pr:
                        rec_status = next((r["status"] for r in records if r["studentId"] == sid), "absent")
                        label = "Kechikib keldi" if rec_status == "late" else "Kelmadi"
                        with connection.cursor() as cursor:
                            cursor.execute(
                                """INSERT INTO notifications (user_id, title, message, type)
                                   VALUES (%s,%s,%s,'attendance')""",
                                [pr[0], "Davomat", f"O'quvchingiz {date} da: {label}"],
                            )
        except Exception:
            pass  # Notification failure should not roll back attendance
 
    where = "a.group_id=%s AND a.date=%s"
    rows = att_view_query(where, [group_id, date])
    return json_response([to_view(r) for r in rows], 201)
 
 
@csrf_exempt
@require_http_methods(["PATCH"])
@require_auth
@require_role("admin", "teacher")
def update_attendance(request, pk):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
 
    status = body.get("status")
    if not status:
        return json_response({"error": "status majburiy"}, 400)
 
    with connection.cursor() as cursor:
        cursor.execute(
            "UPDATE attendance SET status=%s WHERE id=%s RETURNING id", [status, pk]
        )
        row = cursor.fetchone()
    if not row:
        return json_response({"error": "Attendance not found"}, 404)
 
    log_action(request, "update_attendance", str(pk))
    rows = att_view_query("a.id=%s", [pk])
    return json_response(to_view(rows[0]))
 
 
@csrf_exempt
@require_http_methods(["DELETE"])
@require_auth
@require_role("admin", "teacher")
def delete_attendance(request, pk):
    with connection.cursor() as cursor:
        cursor.execute("DELETE FROM attendance WHERE id=%s RETURNING id", [pk])
        row = cursor.fetchone()
    if not row:
        return json_response({"error": "Attendance not found"}, 404)
    log_action(request, "delete_attendance", str(pk))
    return HttpResponse(status=204)
 