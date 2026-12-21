


import json
import os
import re
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from django.db import connection
from django.http import HttpResponse
from api.utils import require_auth, require_role, log_action, fetchall_dict, json_response
from api import ai
from api import spreadsheet
from api.ai import generate_lesson_quiz


def test_base_query(where="", params=None):
    sql = """
        SELECT t.id, t.group_id, g.name as group_name,
               t.subject_id, s.name as subject_name,
               t.teacher_id, tu.first_name as teacher_first_name,
               tu.last_name as teacher_last_name,
               t.created_by, cu.first_name as creator_first_name,
               cu.last_name as creator_last_name,
               t.title, t.questions, t.created_at
        FROM tests t
        LEFT JOIN groups g ON g.id=t.group_id
        LEFT JOIN subjects s ON s.id=t.subject_id
        LEFT JOIN teachers te ON te.id=t.teacher_id
        LEFT JOIN users tu ON tu.id=te.user_id
        LEFT JOIN users cu ON cu.id=t.created_by
    """
    if where:
        sql += " WHERE " + where
    sql += " ORDER BY t.created_at DESC"
    with connection.cursor() as cursor:
        cursor.execute(sql, params or [])
        return fetchall_dict(cursor)


def _load_questions(raw):
    """jsonb ustuni psycopg orqali ba'zan matn sifatida qaytadi."""
    if isinstance(raw, str):
        try:
            raw = json.loads(raw)
        except Exception:
            return []
    return raw if isinstance(raw, list) else []


def _teacher_name(row):
    if row.get("teacher_first_name"):
        return f"{row['teacher_first_name']} {row['teacher_last_name']}"
    return None


def _serialize_test(row, include_questions=True):
    questions = _load_questions(row["questions"])
    creator_name = None
    if row.get("creator_first_name"):
        creator_name = f"{row['creator_first_name']} {row['creator_last_name'] or ''}".strip()
    teacher_name = _teacher_name(row)
    data = {
        "id": row["id"], "groupId": row["group_id"], "groupName": row["group_name"],
        # group_id bo'lmasa test barcha guruhlarga ko'rinadi.
        "scope": "all" if row["group_id"] is None else "group",
        "subjectId": row["subject_id"], "subjectName": row["subject_name"],
        "teacherId": row["teacher_id"], "teacherName": teacher_name,
        "createdById": row.get("created_by"), "createdByName": creator_name,
        "authorName": teacher_name or creator_name,
        "title": row["title"], "createdAt": row["created_at"],
    }
    if include_questions:
        data["questions"] = questions
    else:
        data["questionCount"] = len(questions)
    return data


def _clean_questions(raw):
    """Savollarni tekshirib, to'g'ri formatga keltiradi."""
    if isinstance(raw, str):
        try:
            raw = json.loads(raw)
        except Exception:
            return []
    if not isinstance(raw, list):
        return []

    cleaned = []
    for item in raw:
        if not isinstance(item, dict):
            continue
        text = str(item.get("question") or "").strip()
        if not text:
            continue
        options = item.get("options") or []
        if isinstance(options, dict):
            options = [options.get(k, "") for k in ("A", "B", "C", "D")]
        options = [str(o or "").strip() for o in options][:4]
        while len(options) < 4:
            options.append("")
        if not any(options):
            continue
        try:
            correct = int(item.get("correctIndex", 0) or 0)
        except (TypeError, ValueError):
            correct = 0
        correct = max(0, min(correct, 3))
        cleaned.append({"question": text, "options": options, "correctIndex": correct})
    return cleaned


def resolve_teacher_id(request, body):
    """Test muallifini aniqlaydi.

    `tests.teacher_id` ustuni NOT NULL, shuning uchun o'qituvchi
    ko'rsatilmagan bo'lsa ham mavjud o'qituvchini topamiz: avval so'rov
    yuborgan o'qituvchi, keyin guruhning mas'ul o'qituvchisi, oxirida
    bazadagi birinchi o'qituvchi.
    """
    with connection.cursor() as cursor:
        raw_id = body.get("teacherId")
        if raw_id:
            try:
                cursor.execute("SELECT id FROM teachers WHERE id=%s", [int(raw_id)])
                found = cursor.fetchone()
                if found:
                    return found[0]
            except (TypeError, ValueError):
                pass

        if request.user_obj and request.user_obj.get("role") == "teacher":
            cursor.execute("SELECT id FROM teachers WHERE user_id=%s", [request.user_obj["id"]])
            found = cursor.fetchone()
            if found:
                return found[0]

        group_id = body.get("groupId")
        if group_id:
            try:
                cursor.execute("SELECT teacher_id FROM groups WHERE id=%s", [int(group_id)])
                found = cursor.fetchone()
                if found and found[0]:
                    cursor.execute("SELECT id FROM teachers WHERE id=%s", [found[0]])
                    if cursor.fetchone():
                        return found[0]
            except (TypeError, ValueError):
                pass

        # AI testida guruh tanlanmaydi — muallif o'qituvchi bo'lmasa
        # teacher_id bo'sh qoladi (muallif `created_by` orqali ko'rsatiladi).
        return None


def resolve_subject_id(body):
    subject_id = body.get("subjectId")
    if subject_id:
        return subject_id
    group_id = body.get("groupId")
    if not group_id:
        return None
    with connection.cursor() as cursor:
        try:
            cursor.execute("SELECT subject_id FROM groups WHERE id=%s", [int(group_id)])
            found = cursor.fetchone()
            return found[0] if found else None
        except (TypeError, ValueError):
            return None


@csrf_exempt
@require_http_methods(["GET"])
@require_auth
def list_tests(request):
    conditions = []
    params = []
    if request.GET.get("groupId"):
        conditions.append("t.group_id=%s")
        params.append(int(request.GET["groupId"]))
    if request.GET.get("subjectId"):
        conditions.append("t.subject_id=%s")
        params.append(int(request.GET["subjectId"]))
    where = " AND ".join(conditions)
    rows = test_base_query(where, params)
    # Barcha rollar uchun barcha testlar ko'rinadi — testlar bo'limi umumiy.
    return json_response([_serialize_test(r, include_questions=False) for r in rows])


@csrf_exempt
@require_http_methods(["POST"])
@require_auth
@require_role("admin", "teacher")
def create_test(request):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)

    if not str(body.get("title") or "").strip():
        return json_response({"error": "title majburiy"}, 400)

    questions = _clean_questions(body.get("questions"))
    if not questions:
        return json_response({"error": "Kamida bitta to'liq savol kiritilishi kerak"}, 400)

    # Guruh ixtiyoriy: berilmasa test barcha guruhlarga ko'rinadi.
    group_id = body.get("groupId")
    if group_id in (None, "", 0, "0"):
        group_id = None
    else:
        try:
            group_id = int(group_id)
        except (TypeError, ValueError):
            return json_response({"error": "groupId noto'g'ri"}, 400)

    teacher_id = resolve_teacher_id(request, body)
    subject_id = resolve_subject_id(body)
    created_by = (request.user_obj or {}).get("id")
    with connection.cursor() as cursor:
        cursor.execute(
            """INSERT INTO tests
                   (group_id, subject_id, teacher_id, created_by, title, questions)
               VALUES (%s,%s,%s,%s,%s,%s::jsonb) RETURNING id""",
            [group_id, subject_id, teacher_id, created_by,
             str(body["title"]).strip(), json.dumps(questions)],
        )
        test_id = cursor.fetchone()[0]

    log_action(request, "create_test", f"{body['title']} ({len(questions)} ta savol)")
    rows = test_base_query("t.id=%s", [test_id])
    return json_response(_serialize_test(rows[0]), 201)


@csrf_exempt
@require_http_methods(["GET"])
@require_auth
def get_test(request, pk):
    rows = test_base_query("t.id=%s", [pk])
    if not rows:
        return json_response({"error": "Test not found"}, 404)
    return json_response(_serialize_test(rows[0]))


@csrf_exempt
@require_http_methods(["PATCH"])
@require_auth
@require_role("admin", "teacher")
def update_test(request, pk):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)

    updates = {}
    if "title" in body: updates["title"] = body["title"]
    if "groupId" in body:
        gid = body["groupId"]
        # null / bo'sh — test barcha guruhlarga ko'rinadi.
        if gid in (None, "", 0, "0"):
            updates["group_id"] = None
        else:
            try:
                updates["group_id"] = int(gid)
            except (TypeError, ValueError):
                return json_response({"error": "groupId noto'g'ri"}, 400)
    if "subjectId" in body:
        sid = body["subjectId"]
        updates["subject_id"] = int(sid) if sid not in (None, "", 0, "0") else None

    params = list(updates.values())
    set_parts = [f"{k}=%s" for k in updates]

    if "questions" in body:
        questions = _clean_questions(body["questions"])
        if not questions:
            return json_response({"error": "Kamida bitta to'liq savol kiritilishi kerak"}, 400)
        set_parts.append("questions=%s::jsonb")
        params.append(json.dumps(questions))

    if not set_parts:
        return json_response({"error": "No fields to update"}, 400)

    set_clause = ", ".join(set_parts)
    params.append(pk)
    with connection.cursor() as cursor:
        cursor.execute(
            f"UPDATE tests SET {set_clause} WHERE id=%s RETURNING id", params
        )
        row = cursor.fetchone()
    if not row:
        return json_response({"error": "Test not found"}, 404)

    log_action(request, "update_test", f"{body.get('title', str(pk))} tahrirlandi")
    rows = test_base_query("t.id=%s", [pk])
    return json_response(_serialize_test(rows[0]))


@csrf_exempt
@require_http_methods(["DELETE"])
@require_auth
@require_role("admin", "teacher")
def delete_test(request, pk):
    with connection.cursor() as cursor:
        cursor.execute("DELETE FROM tests WHERE id=%s RETURNING title", [pk])
        row = cursor.fetchone()
    if not row:
        return json_response({"error": "Test not found"}, 404)
    log_action(request, "delete_test", f"{row[0]} o'chirildi")
    return HttpResponse(status=204)


# ─── Rasm / PDF / Excel / Word / CSV / JSON orqali savollarni yuklash ───

CORRECT_LETTERS = {"A": 0, "B": 1, "C": 2, "D": 3}
IMAGE_MIME_BY_EXT = {
    ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
    ".webp": "image/webp", ".gif": "image/gif", ".bmp": "image/bmp",
    ".heic": "image/heic", ".heif": "image/heif",
}
MAX_VISUAL_BYTES = 12 * 1024 * 1024
MAX_IMPORT_BYTES = 30 * 1024 * 1024


def _match_correct(value, options):
    text = str(value or "").strip()
    if not text:
        return None
    cleaned = text.upper().strip("()[] .")
    if cleaned in CORRECT_LETTERS:
        return CORRECT_LETTERS[cleaned]
    if text in ("1", "2", "3", "4"):
        return int(text) - 1
    lowered = text.lower()
    for i, option in enumerate(options):
        if option and option.lower() == lowered:
            return i
    return None


def _parse_correct(value, options):
    matched = _match_correct(value, options)
    return matched if matched is not None else 0


def _row_is_header(row):
    joined = " ".join(str(c or "").lower() for c in row)
    return ("savol" in joined or "question" in joined) and (
        "variant" in joined or "option" in joined or "a" in joined
    )


def _detect_file_type(name, content_type, data):
    ext = os.path.splitext((name or "").lower())[1]
    head = data[:16] if data else b""
    if head.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png", ext or ".png"
    if head.startswith(b"\xff\xd8\xff"):
        return "image/jpeg", ext or ".jpg"
    if head.startswith(b"GIF8"):
        return "image/gif", ext or ".gif"
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return "image/webp", ext or ".webp"
    if head.startswith(b"BM") and ext in (".bmp", ""):
        return "image/bmp", ext or ".bmp"
    if head.startswith(b"%PDF"):
        return "application/pdf", ext or ".pdf"
    if ext in IMAGE_MIME_BY_EXT:
        return IMAGE_MIME_BY_EXT[ext], ext
    ct = (content_type or "").split(";")[0].strip().lower()
    if ct.startswith("image/"):
        return ct, ext
    if ct == "application/pdf":
        return "application/pdf", ext or ".pdf"
    if ext == ".pdf":
        return "application/pdf", ".pdf"
    return ct, ext


def _ai_failure_message(last_error):
    status = (last_error or {}).get("status")
    if status in ("no_key", "invalid_key", 401, 403):
        return (
            "AI kaliti sozlanmagan yoki noto'g'ri. Sayt egasi «AI sozlamalari» "
            "bo'limida Gemini kalitini tekshirsin."
        )
    if status in (400, 404, "empty_response", "exception", 429, 500, 502, 503):
        return (
            "AI xizmati vaqtincha javob bermadi (limit yoki ulanish muammosi). "
            "Birozdan so'ng qayta urinib ko'ring."
        )
    if status == "no_questions":
        return "Faylda test savollari topilmadi. Savol va variantlar aniq ko'rinadigan bo'lsin."
    return "Faylni AI orqali o'qib bo'lmadi. Qayta urinib ko'ring."


def _json_fallback_questions(data):
    try:
        raw = json.loads(spreadsheet.decode_text(data))
    except Exception:
        return []
    if isinstance(raw, dict):
        for key in ("questions", "savollar", "tests", "items", "data"):
            value = raw.get(key)
            if isinstance(value, list):
                raw = value
                break
    if not isinstance(raw, list):
        return []
    items = []
    for item in raw:
        if not isinstance(item, dict):
            continue
        question = (
            item.get("question") or item.get("savol")
            or item.get("text") or item.get("title") or ""
        )
        options = (
            item.get("options") or item.get("variantlar")
            or item.get("choices") or item.get("variants")
        )
        if options is None:
            options = [
                item.get(k) for k in ("A", "B", "C", "D") if item.get(k) is not None
            ]
        if not question or not isinstance(options, list):
            continue
        options = [str(o or "").strip() for o in options]
        nonempty = [o for o in options if o]
        if len(nonempty) < 2:
            continue
        matched = None
        if "correctIndex" in item:
            try:
                value = int(item.get("correctIndex"))
                if 0 <= value < len(options):
                    matched = value
            except (TypeError, ValueError):
                pass
        if matched is None:
            for key in (
                "correct", "answer", "correctAnswer", "togriJavob",
                "to'g'ri javob", "javob",
            ):
                if item.get(key) is not None:
                    matched = _match_correct(item.get(key), options)
                    if matched is not None:
                        break
        normalized = ai._normalize_import_question({
            "question": question,
            "options": options,
            "correctIndex": matched if matched is not None else 0,
            "explanation": item.get("explanation") or item.get("izoh") or "",
        })
        if normalized:
            items.append((normalized, matched is not None))
    return items


def _table_fallback_questions(table):
    if not table:
        return []
    start = 1 if _row_is_header(table[0]) else 0
    items = []
    for line_no, row in enumerate(table[start:], start=start + 1):
        cells = [str(c or "").strip() for c in row]
        if not any(cells):
            continue
        if len(cells) < 2:
            continue
        question = cells[0]
        if not question:
            continue
        options = cells[1:5]
        while len(options) < 4:
            options.append("")
        if len([o for o in options if o]) < 2:
            continue
        correct_raw = cells[5] if len(cells) > 5 else ""
        matched = _match_correct(correct_raw, options)
        normalized = ai._normalize_import_question({
            "question": question,
            "options": options,
            "correctIndex": matched if matched is not None else 0,
        })
        if normalized:
            items.append((normalized, matched is not None))
    return items


def _fallback_questions(ext, name, data, text_content=""):
    items = []
    if ext == ".json":
        items = _json_fallback_questions(data)
    if not items:
        try:
            table = spreadsheet.read_table_bytes(name, data)
            items = _table_fallback_questions(table)
        except Exception:
            items = []
    if not items and text_content:
        try:
            rows = spreadsheet._parse_question_lines(text_content)
            items = _table_fallback_questions(rows)
        except Exception:
            items = []
    return items


@csrf_exempt
@require_http_methods(["POST"])
@require_auth
@require_role("admin", "teacher")
def import_test_questions(request):
    """Har qanday fayldan (rasm, PDF, Excel, Word, CSV, JSON, matn) test
    savollarini o'qib qaytaradi (saqlamaydi).

    Savollarni ajratib olish va to'g'ri javoblarni aniqlashni sun'iy intellekt
    bajaradi. AI ishlamasa, jadval/matn fayllar uchun oddiy zaxira o'quvchi
    ishlatiladi.
    """
    upload = request.FILES.get("file")
    if not upload:
        return json_response({"error": "Fayl yuklanmadi"}, 400)

    name = upload.name or "fayl"
    try:
        data = upload.read()
    except Exception as e:
        return json_response({"error": f"Faylni o'qishda xatolik: {str(e)}"}, 400)
    if not data:
        return json_response({"error": "Fayl bo'sh"}, 400)
    if len(data) > MAX_IMPORT_BYTES:
        return json_response({"error": "Fayl hajmi juda katta (30 MB dan oshmasin)"}, 400)

    mime, ext = _detect_file_type(
        name, getattr(upload, "content_type", ""), data
    )
    is_visual = mime.startswith("image/") or mime == "application/pdf"
    if is_visual and len(data) > MAX_VISUAL_BYTES:
        return json_response(
            {"error": "Rasm yoki PDF hajmi 12 MB dan oshmasin. Kichraytirib qayta yuklang."},
            400,
        )

    subject_hint = ""
    subject_id = request.POST.get("subjectId")
    if subject_id:
        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT name FROM subjects WHERE id=%s", [int(subject_id)])
                found = cursor.fetchone()
                if found:
                    subject_hint = found[0]
        except (TypeError, ValueError):
            pass
    title_hint = (request.POST.get("title") or "").strip()

    primary_mime = ""
    primary_data = b""
    text_content = ""
    media = []
    try:
        if is_visual:
            primary_mime, primary_data = mime, data
        elif ext == ".docx" or (data[:2] == b"PK" and ext == ".docx"):
            text_content = spreadsheet.docx_text(data)
            media = spreadsheet.docx_media(data)
            if not text_content:
                text_content = spreadsheet.table_to_text(
                    spreadsheet.read_table_bytes(name, data)
                )
        elif ext in (".xlsx", ".xls"):
            text_content = spreadsheet.table_to_text(
                spreadsheet.read_table_bytes(name, data)
            )
        elif ext == ".doc":
            text_content = spreadsheet.legacy_doc_text(data)
        else:
            text_content = spreadsheet.decode_text(data)
    except Exception as e:
        print(f"[IMPORT] Faylni tayyorlashda xatolik ({name}): {e}")
        text_content = ""

    if not is_visual and not text_content.strip() and not media:
        return json_response(
            {"error": "Fayldan matn topilmadi yoki format qo'llab-quvvatlanmaydi."},
            400,
        )

    try:
        questions = ai.extract_quiz_from_file(
            name,
            mime_type=primary_mime,
            data=primary_data,
            text_content=text_content,
            media=media,
            subject_hint=subject_hint,
            title_hint=title_hint,
            max_questions=100,
        )
    except Exception as e:
        print(f"[IMPORT] AI xatolik: {e}")
        questions = []

    source = "ai" if questions else None
    warnings = []
    if not questions:
        ai_error = dict(ai.LAST_ERROR or {})
        if not is_visual:
            fallback_items = _fallback_questions(ext, name, data, text_content)
            if fallback_items:
                questions = [q for q, _ in fallback_items]
                source = "file"
                missing = sum(1 for _, explicit in fallback_items if not explicit)
                if missing:
                    warnings.append(
                        f"{missing} ta savolda to'g'ri javob faylda ko'rsatilmagan "
                        "va AI aniqlay olmadi — ularni qo'lda tekshiring."
                    )
                else:
                    warnings.append(
                        "AI xizmati javob bermadi; savollar va javoblar fayldan aniqlandi."
                    )
        if not questions:
            message = _ai_failure_message(ai_error)
            if not is_visual:
                message += (
                    " Fayldan savollar ham topilmadi. Jadval namunasi: "
                    "Savol | A | B | C | D | To'g'ri javob."
                )
            return json_response(
                {"error": message, "aiError": ai_error.get("message") or None},
                502,
            )

    log_action(
        request,
        "import_test_questions",
        f"{len(questions)} ta savol «{name}» faylidan o'qildi ({source})",
    )
    return json_response({
        "questions": questions,
        "count": len(questions),
        "source": source,
        "warnings": warnings[:20],
        "errors": warnings[:20],
    })


@csrf_exempt
@require_http_methods(["GET"])
@require_auth
@require_role("student")
def take_test(request, pk):
    with connection.cursor() as cursor:
        cursor.execute("SELECT id, title, questions FROM tests WHERE id=%s", [pk])
        row = cursor.fetchone()
    if not row:
        return json_response({"error": "Test not found"}, 404)

    # Check already submitted
    with connection.cursor() as cursor:
        cursor.execute("SELECT id FROM students WHERE user_id=%s", [request.user_obj["id"]])
        sr = cursor.fetchone()
    student_id = sr[0] if sr else None

    if student_id:
        with connection.cursor() as cursor:
            cursor.execute(
                "SELECT id FROM test_submissions WHERE test_id=%s AND student_id=%s",
                [pk, student_id],
            )
            existing = cursor.fetchone()
        if existing:
            return json_response({"error": "Test allaqachon topshirilgan"}, 409)

    # Return questions without correct answers
    questions = row[2] if row[2] else []
    if isinstance(questions, str):
        try:
            questions = json.loads(questions)
        except Exception:
            questions = []
    sanitized = [
        {"question": q["question"], "options": q.get("options", [])}
        for q in questions
    ]
    return json_response({"id": row[0], "title": row[1], "questions": sanitized})


@csrf_exempt
@require_http_methods(["POST"])
@require_auth
@require_role("student")
def submit_test(request, pk):
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)

    answers = body.get("answers", [])
    with connection.cursor() as cursor:
        cursor.execute("SELECT questions FROM tests WHERE id=%s", [pk])
        row = cursor.fetchone()
    if not row:
        return json_response({"error": "Test not found"}, 404)

    questions = row[0] or []
    if isinstance(questions, str):
        try:
            questions = json.loads(questions)
        except Exception:
            questions = []
    score = sum(
        1 for i, q in enumerate(questions)
        if i < len(answers) and int(answers[i] or -1) == q.get("correctIndex")
    )

    with connection.cursor() as cursor:
        cursor.execute("SELECT id FROM students WHERE user_id=%s", [request.user_obj["id"]])
        sr = cursor.fetchone()
    student_id = body.get("studentId") or (sr[0] if sr else None)

    if not student_id:
        return json_response({"error": "studentId topilmadi"}, 400)

    with connection.cursor() as cursor:
        cursor.execute(
            """INSERT INTO test_submissions (test_id, student_id, answers, score, submitted_at)
               VALUES (%s,%s,%s::jsonb,%s,NOW())
               ON CONFLICT (test_id, student_id) DO NOTHING
               RETURNING id""",
            [pk, student_id, json.dumps(answers), score],
        )
        row = cursor.fetchone()

    if not row:
        return json_response({"error": "Test allaqachon topshirilgan"}, 409)

    log_action(request, "submit_test", f"test {pk} score={score}")
    return json_response({"testId": pk, "studentId": student_id, "score": score}, 201)


@csrf_exempt
@require_http_methods(["GET"])
@require_auth
def test_submissions(request, pk):
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT ts.id, ts.test_id, ts.student_id,
                      u.first_name, u.last_name, ts.score, ts.submitted_at
               FROM test_submissions ts
               JOIN students st ON st.id=ts.student_id
               JOIN users u ON u.id=st.user_id
               WHERE ts.test_id=%s ORDER BY ts.score DESC""",
            [pk],
        )
        rows = cursor.fetchall()
    return json_response([
        {
            "id": r[0], "testId": r[1], "studentId": r[2],
            "studentName": f"{r[3]} {r[4]}", "score": r[5], "submittedAt": r[6],
        }
        for r in rows
    ])


@csrf_exempt
@require_http_methods(["POST"])
@require_auth
@require_role("admin", "teacher")
def generate_test_ai(request):
    """AI yordamida test savollari generatsiya qiladi (saqlamaydi — faqat
    ko'rib chiqish uchun qaytaradi; keyin create_test orqali saqlanadi)."""
    try:
        body = json.loads(request.body)
    except Exception:
        return json_response({"error": "Invalid JSON"}, 400)

    title = (body.get("title") or "").strip()
    if not title:
        return json_response({"error": "title majburiy"}, 400)

    num_questions = body.get("questionCount") or body.get("numQuestions") or 10
    try:
        num_questions = int(num_questions)
    except (TypeError, ValueError):
        num_questions = 10
    num_questions = max(1, min(num_questions, 20))

    # Foydalanuvchi kiritgan mavzular — frontend "topics" (massiv yoki matn)
    # yoki "topic" nomi bilan yuborishi mumkin, ikkalasini ham qo'llab-quvvatlaymiz.
    raw_topics = body.get("topics") or body.get("topic") or ""
    if isinstance(raw_topics, list):
        topics = ", ".join(str(t).strip() for t in raw_topics if str(t).strip())
    else:
        topics = str(raw_topics).strip()

    questions = generate_lesson_quiz(
        title, body.get("textContent", ""), num_questions, topics=topics
    )
    if not questions:
        err = ai.LAST_ERROR or {}
        status = err.get("status")
        if status == 429:
            msg = "Gemini AI juda ko'p so'rov qabul qildi (limit). Bir necha soniyadan so'ng qayta urinib ko'ring."
        elif status == "no_key":
            msg = "AI xizmati sozlanmagan. Administrator bilan bog'laning."
        elif status in (400, 401, 403, "invalid_key"):
            msg = (
                "AI kaliti noto'g'ri yoki faol emas. Sayt egasi «AI sozlamalari» "
                "bo'limida yangi Gemini kalitini kiritishi kerak."
            )
        elif status == 404:
            msg = "AI model nomi noto'g'ri. Sayt egasi «AI sozlamalari» bo'limida modelni tekshirsin."
        elif status in (402, 429):
            msg = "AI xizmati band (so'rovlar limiti). Bir daqiqadan so'ng qayta urinib ko'ring."
        elif status in (500, 503):
            msg = "AI xizmati vaqtincha ishlamayapti. Birozdan so'ng qayta urinib ko'ring."
        else:
            msg = "AI savol generatsiya qila olmadi. Qayta urinib ko'ring."
        return json_response({"error": msg, "detail": err.get("message")}, 502)

    source = ai.LAST_SOURCE or "ai"
    notice = None
    if source == "local":
        notice = (
            "AI kaliti ishlamadi — savollar zaxira generator bilan tuzildi. "
            "Sifatliroq savollar uchun sayt egasi «AI sozlamalari» bo'limida "
            "Gemini kalitini kiritishi mumkin."
        )
    return json_response({"questions": questions, "source": source, "notice": notice})
