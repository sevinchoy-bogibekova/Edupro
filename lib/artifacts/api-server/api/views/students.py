
import json
import re
import secrets
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from django.db import connection, transaction
from django.db.utils import IntegrityError
from django.http import HttpResponse
from api.utils import (
    require_auth, require_role, log_action, describe_fields, fetchall_dict,
    hash_password, json_response, center_scope,
)
from api import spreadsheet


CENTER_EXPR = "COALESCE(st.center_id, g.center_id)"


def scoped_where(request, base_where="", params=None, allow_unassigned=False):
    """Markaz administratori uchun WHERE shartini markaz bilan cheklaydi."""
    conditions = []
    params = list(params or [])
    if base_where:
        conditions.append(base_where)
    center_id = center_scope(request)
    if center_id is not None:
        if allow_unassigned:
            conditions.append(f"({CENTER_EXPR}=%s OR {CENTER_EXPR} IS NULL)")
            params.extend([center_id, center_id])
        else:
            conditions.append(f"{CENTER_EXPR}=%s")
            params.append(center_id)
    return " AND ".join(conditions), params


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


def find_or_create_group(cursor, name, teacher_id=None, subject_id=None,
                         center_id=None):
    """Guruhni topadi, bo'lmasa nofaol holatda yaratadi.

    Markaz berilgan bo'lsa, avval shu markaz (yoki markazsiz) guruhlar
    orasidan qidiradi — boshqa markazning guruhiga qo'shilib ketmaydi.
    """
    name = (name or "").strip()
    if not name:
        return None
    if center_id:
        cursor.execute(
            """SELECT id FROM groups
               WHERE LOWER(name)=LOWER(%s)
                 AND (center_id=%s OR center_id IS NULL)
               ORDER BY center_id NULLS LAST, id LIMIT 1""",
            [name, center_id],
        )
    else:
        cursor.execute(
            "SELECT id FROM groups WHERE LOWER(name)=LOWER(%s) ORDER BY id LIMIT 1",
            [name],
        )
    row = cursor.fetchone()
    if row:
        group_id = row[0]
        if center_id:
            cursor.execute(
                "UPDATE groups SET center_id=%s WHERE id=%s AND center_id IS NULL",
                [center_id, group_id],
            )
        return group_id
    cursor.execute(
        """INSERT INTO groups (name, teacher_id, subject_id, active, center_id)
           VALUES (%s,%s,%s,FALSE,%s) RETURNING id""",
        [name, teacher_id, subject_id, center_id],
    )
    return cursor.fetchone()[0]


def _slug(value):
    value = re.sub(r"[^a-z0-9]+", "_", (value or "").lower()).strip("_")
    return value or "ota_ona"


def find_or_create_parent(cursor, full_name, phone=None):
    """Ota-ona ismini qabul qilib, akkaunt yaratadi (yoki mavjudini qaytaradi).

    Qaytaradi: (parent_id, credentials|None)
    `credentials` faqat yangi akkaunt yaratilganda to'ldiriladi —
    admin panelda bir marta ko'rsatish uchun.
    """
    parts = [p for p in re.split(r"\s+", (full_name or "").strip()) if p]
    if not parts:
        return None, None

    first_name = parts[0]
    last_name = " ".join(parts[1:]) if len(parts) > 1 else "—"

    cursor.execute(
        """SELECT p.id FROM parents p JOIN users u ON u.id=p.user_id
           WHERE LOWER(u.first_name)=LOWER(%s) AND LOWER(u.last_name)=LOWER(%s)
           ORDER BY p.id LIMIT 1""",
        [first_name, last_name],
    )
    row = cursor.fetchone()
    if row:
        return row[0], None

    base = f"parent_{_slug(first_name)}_{_slug(last_name)}"
    username = f"{base}_{secrets.token_hex(2)}"
    password = secrets.token_urlsafe(6)

    cursor.execute(
        """INSERT INTO users (username, password_hash, role, first_name, last_name, phone)
           VALUES (%s,%s,'parent',%s,%s,%s) RETURNING id""",
        [username, hash_password(password), first_name, last_name, phone],
    )
    user_id = cursor.fetchone()[0]
    cursor.execute("INSERT INTO parents (user_id) VALUES (%s) RETURNING id", [user_id])
    parent_id = cursor.fetchone()[0]
    return parent_id, {"username": username, "password": password}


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

    where, params = scoped_where(request, " AND ".join(conditions), params)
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
    where, params = scoped_where(request, "st.id=%s", [pk])
    rows = student_base_query(where, params)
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

    username = (body.get("username") or "").strip() or None
    password = body.get("password") or None
    if not username:
        username = (
            f"student_{str(body['firstName']).strip().lower()}_"
            f"{str(body['lastName']).strip().lower()}_{secrets.token_hex(3)}"
        )
    if not password:
        password = secrets.token_urlsafe(8)

    pw_hash = hash_password(password)
    parent_credentials = None
    center_id = center_scope(request) or (body.get("centerId") or None)
    try:
        with transaction.atomic():
            with connection.cursor() as cursor:
                group_id = body.get("groupId")
                if not group_id and body.get("groupName"):
                    group_id = find_or_create_group(
                        cursor, body["groupName"], center_id=center_id
                    )

                parent_id = body.get("parentId") or None
                parent_name = (body.get("parentName") or "").strip()
                if not parent_id and parent_name:
                    parent_id, parent_credentials = find_or_create_parent(
                        cursor, parent_name, (body.get("parentPhone") or "").strip() or None
                    )
                if parent_id and center_id:
                    cursor.execute(
                        """UPDATE users SET center_id=%s
                           WHERE center_id IS NULL AND id=(
                               SELECT user_id FROM parents WHERE id=%s)""",
                        [center_id, parent_id],
                    )

                cursor.execute(
                    """INSERT INTO users
                           (username, password_hash, role, first_name, last_name,
                            phone, center_id)
                       VALUES (%s,%s,'student',%s,%s,%s,%s) RETURNING id""",
                    [username, pw_hash, body["firstName"], body["lastName"],
                     body.get("phone"), center_id],
                )
                user_id = cursor.fetchone()[0]
                cursor.execute(
                    """INSERT INTO students (user_id, parent_id, group_id, birth_date, address, center_id)
                       VALUES (%s,%s,%s,%s,%s,
                               COALESCE(%s, (SELECT id FROM centers
                                             ORDER BY is_active DESC, id LIMIT 1))) RETURNING id""",
                    [user_id, parent_id, group_id,
                     (body.get("birthDate") or None),
                     ((body.get("address") or "").strip() or None),
                     center_id],
                )
                student_id = cursor.fetchone()[0]
    except IntegrityError:
        return json_response({"error": "Bu username allaqachon band"}, 400)
    except Exception as e:
        return json_response({"error": f"Saqlashda xatolik: {str(e)}"}, 500)

    log_action(
        request, "create_student",
        f"{body['firstName']} {body['lastName']} qo'shildi"
        + (f" (ota-ona: {body['parentName'].strip()})" if body.get("parentName") else ""),
    )
    rows = student_base_query("st.id=%s", [student_id])
    pname = get_parent_name(rows[0]["parent_id"]) if rows else None
    view = row_to_view(rows[0], pname)
    if parent_credentials:
        view["parentCredentials"] = parent_credentials
    return json_response(view, 201)


@csrf_exempt
@require_http_methods(["PATCH"])
@require_auth
@require_role("admin", "receptionist")
def update_student(request, pk):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)

    where, params = scoped_where(request, "st.id=%s", [pk])
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT st.user_id FROM students st "
            "LEFT JOIN groups g ON g.id=st.group_id WHERE " + where,
            params,
        )
        row = cursor.fetchone()
    if not row:
        return json_response({"error": "Student not found"}, 404)
    user_id = row[0]

    user_fields = {}
    if "firstName" in body: user_fields["first_name"] = body["firstName"]
    if "lastName" in body: user_fields["last_name"] = body["lastName"]
    if "phone" in body: user_fields["phone"] = body["phone"]

    student_fields = {}
    parent_credentials = None
    parent_name = (body.get("parentName") or "").strip()
    if not body.get("parentId") and parent_name:
        with connection.cursor() as cursor:
            new_parent_id, parent_credentials = find_or_create_parent(
                cursor, parent_name, (body.get("parentPhone") or "").strip() or None
            )
        body["parentId"] = new_parent_id

    scope = center_scope(request)
    if "parentId" in body: student_fields["parent_id"] = body["parentId"]
    if "groupId" in body:
        if body["groupId"] and scope is not None:
            with connection.cursor() as cursor:
                cursor.execute(
                    "SELECT 1 FROM groups WHERE id=%s AND (center_id=%s OR center_id IS NULL)",
                    [body["groupId"], scope],
                )
                if not cursor.fetchone():
                    return json_response({"error": "Bu guruh boshqa markazga tegishli"}, 403)
        student_fields["group_id"] = body["groupId"]
    if "birthDate" in body: student_fields["birth_date"] = body["birthDate"] or None
    if "address" in body: student_fields["address"] = (body["address"] or "").strip() or None
    if scope is not None:
        student_fields["center_id"] = scope
    elif "centerId" in body:
        student_fields["center_id"] = body["centerId"] or None

    with connection.cursor() as cursor:
        if user_fields:
            set_clause = ", ".join(f"{k}=%s" for k in user_fields)
            cursor.execute(f"UPDATE users SET {set_clause} WHERE id=%s",
                           list(user_fields.values()) + [user_id])
        if student_fields:
            set_clause = ", ".join(f"{k}=%s" for k in student_fields)
            cursor.execute(f"UPDATE students SET {set_clause} WHERE id=%s",
                           list(student_fields.values()) + [pk])

    rows = student_base_query("st.id=%s", [pk])
    name = f"{rows[0]['first_name']} {rows[0]['last_name']}" if rows else str(pk)
    changed = list(set(list(user_fields) + list(student_fields)))
    log_action(
        request, "update_student",
        f"{name} tahrirlandi" + (f" (maydonlar: {describe_fields(changed)})" if changed else ""),
    )
    pname = get_parent_name(rows[0]["parent_id"]) if rows else None
    view = row_to_view(rows[0], pname)
    if parent_credentials:
        view["parentCredentials"] = parent_credentials
    return json_response(view)


@csrf_exempt
@require_http_methods(["DELETE"])
@require_auth
@require_role("admin", "receptionist")
def delete_student(request, pk):
    where, params = scoped_where(request, "st.id=%s", [pk])
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT st.user_id, u.first_name, u.last_name FROM students st
               JOIN users u ON u.id=st.user_id
               LEFT JOIN groups g ON g.id=st.group_id
               WHERE """ + where,
            params,
        )
        row = cursor.fetchone()
    if not row:
        return json_response({"error": "Student not found"}, 404)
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
            {"error": "Bu o'quvchini o'chirib bo'lmadi — kutilmagan bog'liqlik topildi."},
            400,
        )
    log_action(request, "delete_student", f"{first_name} {last_name} o'chirildi")
    return HttpResponse(status=204)


# ─── Excel import / export ──────────────────────────────────────────────


@csrf_exempt
@require_http_methods(["GET"])
@require_auth
@require_role("admin", "receptionist")
def export_students(request):
    where, params = scoped_where(request)
    rows = student_base_query(where, params)
    data = [["ID", "Ism", "Familiya", "Telefon", "Guruh", "Ota-ona",
             "Tug'ilgan sana", "Manzil", "Login"]]
    for r in rows:
        pname = get_parent_name(r["parent_id"])
        data.append([
            r["id"], r["first_name"], r["last_name"], r["phone"] or "",
            r["group_name"] or "", pname or "", r["birth_date"] or "",
            r["address"] or "", r["username"] or "",
        ])
    content = spreadsheet.rows_to_xlsx(data)
    response = HttpResponse(
        content,
        content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )
    response["Content-Disposition"] = 'attachment; filename="oquvchilar.xlsx"'
    return response


def _norm(value):
    return "".join(
        ch for ch in str(value or "").strip().lower()
        if ch.isalnum()
    )


FIRST_KEYS = {"ism", "ismi", "firstname", "first"}
LAST_KEYS = {"familiya", "familiyasi", "lastname", "last", "surname"}
PHONE_KEYS = {"telefon", "phone", "tel", "telefonraqam"}
GROUP_KEYS = {"guruh", "guruhnomi", "group", "groupname", "fan", "fannomi"}
PARENT_KEYS = {"otaona", "otaonasi", "parent", "parentname"}
BIRTH_KEYS = {"tugilgansana", "tugilgan", "birthdate", "birthday", "dob"}
ADDRESS_KEYS = {"manzil", "address"}
USERNAME_KEYS = {"login", "username", "foydalanuvchinomi"}
PASSWORD_KEYS = {"parol", "password"}


def _build_column_map(header):
    mapping = {}
    for i, cell in enumerate(header):
        key = _norm(cell)
        if key in FIRST_KEYS: mapping["first"] = i
        elif key in LAST_KEYS: mapping["last"] = i
        elif key in PHONE_KEYS: mapping["phone"] = i
        elif key in GROUP_KEYS: mapping["group"] = i
        elif key in PARENT_KEYS: mapping["parent"] = i
        elif key in BIRTH_KEYS: mapping["birth"] = i
        elif key in ADDRESS_KEYS: mapping["address"] = i
        elif key in USERNAME_KEYS: mapping["username"] = i
        elif key in PASSWORD_KEYS: mapping["password"] = i
    return mapping


@csrf_exempt
@require_http_methods(["POST"])
@require_auth
@require_role("admin", "receptionist")
def import_students(request):
    upload = request.FILES.get("file")
    if not upload:
        return json_response({"error": "Fayl yuklanmadi"}, 400)

    try:
        table = spreadsheet.read_table(upload)
    except Exception as e:
        return json_response({"error": f"Faylni o'qishda xatolik: {str(e)}"}, 400)
    if not table:
        return json_response({"error": "Fayl bo'sh yoki format qo'llab-quvvatlanmaydi"}, 400)

    # Sarlavha qatorini aniqlash
    mapping = _build_column_map(table[0])
    start = 0
    if mapping.get("first") is not None and mapping.get("last") is not None:
        start = 1
    else:
        mapping = {"first": 0, "last": 1, "phone": 2, "group": 3,
                   "birth": 4, "address": 5, "username": 6, "password": 7}

    def cell(row, key):
        idx = mapping.get(key)
        if idx is None or idx >= len(row):
            return ""
        return str(row[idx] or "").strip()

    center_id = center_scope(request)
    if center_id is None:
        try:
            center_id = int(request.POST.get("centerId")) if request.POST.get("centerId") else None
        except (TypeError, ValueError):
            center_id = None

    created = 0
    errors = []
    for line_no, row in enumerate(table[start:], start=start + 1):
        first = cell(row, "first")
        last = cell(row, "last")
        if not first and not last:
            continue
        if not first or not last:
            errors.append(f"{line_no}-qator: ism va familiya to'liq emas")
            continue

        username = cell(row, "username")
        password = cell(row, "password")
        if not username:
            username = (
                f"student_{first.lower()}_{last.lower()}_{secrets.token_hex(3)}"
            )
        if not password:
            password = secrets.token_urlsafe(8)

        try:
            with transaction.atomic():
                with connection.cursor() as cursor:
                    group_name = cell(row, "group")
                    group_id = (
                        find_or_create_group(cursor, group_name, center_id=center_id)
                        if group_name else None
                    )
                    cursor.execute(
                        """INSERT INTO users
                               (username, password_hash, role, first_name, last_name,
                                phone, center_id)
                           VALUES (%s,%s,'student',%s,%s,%s,%s) RETURNING id""",
                        [username, hash_password(password), first, last,
                         cell(row, "phone"), center_id],
                    )
                    user_id = cursor.fetchone()[0]
                    birth = spreadsheet.excel_date(cell(row, "birth")) or (cell(row, "birth") or None)
                    cursor.execute(
                        """INSERT INTO students
                               (user_id, group_id, birth_date, address, center_id)
                           VALUES (%s,%s,%s,%s,%s)""",
                        [user_id, group_id, birth,
                         cell(row, "address") or None, center_id],
                    )
            created += 1
        except IntegrityError:
            errors.append(f"{line_no}-qator: '{username}' login allaqachon band")
        except Exception as e:
            errors.append(f"{line_no}-qator: {str(e)}")

    log_action(
        request, "import_students",
        f"{created} ta o'quvchi import qilindi" + (f", {len(errors)} xato" if errors else ""),
    )
    return json_response({
        "created": created,
        "failed": len(errors),
        "errors": errors[:20],
    })
