import os
from datetime import datetime, timezone

from django.conf import settings
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods

from api.utils import json_response


@csrf_exempt
@require_http_methods(["GET"])
def android_app(request):
    """Android APK haqida ma'lumot.

    Frontend "APK yuklab olish" tugmasini faqat fayl haqiqatan mavjud
    bo'lganda ko'rsatadi. Bu endpoint har doim 200 qaytaradi — shuning
    uchun brauzer konsolida ortiqcha 404 xatolik chiqmaydi.

    Faylni joylash: lib/artifacts/lms/public/downloads/edupro.apk
    (build'dan keyin dist/public/downloads/edupro.apk bo'ladi)
    """
    apk_path = os.path.join(
        settings.FRONTEND_DIST_DIR, "downloads", "edupro.apk"
    )
    available = os.path.isfile(apk_path)

    payload = {
        "available": available,
        "url": "/downloads/edupro.apk",
        "version": os.environ.get("ANDROID_APP_VERSION", "1.0.0"),
    }

    if available:
        stat = os.stat(apk_path)
        payload["size"] = stat.st_size
        payload["updatedAt"] = datetime.fromtimestamp(
            stat.st_mtime, tz=timezone.utc
        ).isoformat()

    return json_response(payload)
