from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from django.db import connection
from api.utils import require_auth, require_role, fetchall_dict, json_response


def calc_level(xp):
    return xp // 500 + 1


def calc_level_progress(xp):
    return xp % 500


@csrf_exempt
@require_http_methods(["GET"])
@require_auth
@require_role("student")
def list_achievements(request):
    with connection.cursor() as cursor:
        cursor.execute("SELECT id FROM students WHERE user_id=%s", [request.user_obj["id"]])
        sr = cursor.fetchone()
    if not sr:
        return json_response([])
    student_id = sr[0]

    with connection.cursor() as cursor:
        cursor.execute("SELECT id, key, title, description, icon, xp_reward, condition_type, condition_value FROM achievements")
        all_ach = fetchall_dict(cursor)
        cursor.execute("SELECT achievement_id, earned_at FROM student_achievements WHERE student_id=%s", [student_id])
        earned = {r[0]: r[1] for r in cursor.fetchall()}

    result = []
    for a in all_ach:
        result.append({
            "id": a["id"], "key": a["key"], "title": a["title"],
            "description": a["description"], "icon": a["icon"],
            "xpReward": a["xp_reward"], "conditionType": a["condition_type"],
            "conditionValue": a["condition_value"],
            "earned": a["id"] in earned,
            "earnedAt": earned.get(a["id"]),
        })
    return json_response(result)


@csrf_exempt
@require_http_methods(["GET"])
@require_auth
@require_role("student")
def student_xp(request):
    with connection.cursor() as cursor:
        cursor.execute("SELECT id FROM students WHERE user_id=%s", [request.user_obj["id"]])
        sr = cursor.fetchone()
    if not sr:
        return json_response({"xp": 0, "level": 1, "levelProgress": 0, "xpForNextLevel": 500, "levelProgressPercent": 0})
    student_id = sr[0]

    with connection.cursor() as cursor:
        cursor.execute("SELECT xp FROM student_xp WHERE student_id=%s", [student_id])
        xp_row = cursor.fetchone()

    xp = xp_row[0] if xp_row else 0
    level = calc_level(xp)
    level_progress = calc_level_progress(xp)
    return json_response({
        "xp": xp, "level": level, "levelProgress": level_progress,
        "xpForNextLevel": 500,
        "levelProgressPercent": round(level_progress / 500 * 100),
    })
