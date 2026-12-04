import json
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from django.db import connection, transaction
from django.db.utils import IntegrityError
from django.http import HttpResponse
from api.utils import require_auth, require_role, log_action, fetchall_dict, fetchone_dict, json_response
 
 
@csrf_exempt
@require_http_methods(["GET"])
@require_auth
def list_subjects(request):
    with connection.cursor() as cursor:
        cursor.execute("SELECT id, name FROM subjects ORDER BY name")
        rows = fetchall_dict(cursor)
    return json_response(rows)
 
 
@csrf_exempt
@require_http_methods(["POST"])
@require_auth
@require_role("admin")
def create_subject(request):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
    name = body.get("name", "").strip()
    if not name:
        return json_response({"error": "name majburiy"}, 400)
    with connection.cursor() as cursor:
        cursor.execute("INSERT INTO subjects (name) VALUES (%s) RETURNING id, name", [name])
        row = cursor.fetchone()
    log_action(request, "create_subject", name)
    return json_response({"id": row[0], "name": row[1]}, 201)
 
 
@csrf_exempt
@require_http_methods(["GET"])
@require_auth
def get_subject(request, pk):
    with connection.cursor() as cursor:
        cursor.execute("SELECT id, name FROM subjects WHERE id=%s", [pk])
        row = cursor.fetchone()
    if not row:
        return json_response({"error": "Subject not found"}, 404)
    return json_response({"id": row[0], "name": row[1]})
 
 
@csrf_exempt
@require_http_methods(["PATCH"])
@require_auth
@require_role("admin")
def update_subject(request, pk):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)
    name = body.get("name", "").strip()
    if not name:
        return json_response({"error": "name majburiy"}, 400)
    with connection.cursor() as cursor:
        cursor.execute(
            "UPDATE subjects SET name=%s WHERE id=%s RETURNING id, name", [name, pk]
        )
        row = cursor.fetchone()
    if not row:
        return json_response({"error": "Subject not found"}, 404)
    log_action(request, "update_subject", f"{row[1]} nomi o'zgartirildi")
    return json_response({"id": row[0], "name": row[1]})
 
 
@csrf_exempt
@require_http_methods(["DELETE"])
@require_auth
@require_role("admin")
def delete_subject(request, pk):
    try:
        with transaction.atomic():
            with connection.cursor() as cursor:
                # Optional references — just unassign them.
                cursor.execute("UPDATE teachers SET subject_id=NULL WHERE subject_id=%s", [pk])
                cursor.execute("UPDATE groups SET subject_id=NULL WHERE subject_id=%s", [pk])
                cursor.execute("UPDATE exams SET subject_id=NULL WHERE subject_id=%s", [pk])
                cursor.execute("UPDATE homework SET subject_id=NULL WHERE subject_id=%s", [pk])
                # grades.subject_id is NOT NULL with no ON DELETE rule, so a subject
                # with grades can't be unassigned — it must be deleted outright.
                # This permanently removes those grade records. Confirmed intentional.
                cursor.execute("DELETE FROM grades WHERE subject_id=%s", [pk])
            with connection.cursor() as cursor:
                cursor.execute("DELETE FROM subjects WHERE id=%s RETURNING id, name", [pk])
                row = cursor.fetchone()
    except IntegrityError:
        return json_response(
            {"error": "Bu fanni o'chirib bo'lmadi — kutilmagan bog'liqlik topildi."},
            400,
        )
    if not row:
        return json_response({"error": "Subject not found"}, 404)
    log_action(request, "delete_subject", f"{row[1]} fani o'chirildi")
    return HttpResponse(status=204)
 