import os
import mimetypes
from django.conf import settings
from django.http import HttpResponse, HttpResponseNotFound


def _dist_dir():
    return settings.FRONTEND_DIST_DIR


def _serve_file(path):
    dist_dir = _dist_dir()
    full_path = os.path.abspath(os.path.join(dist_dir, path))
    # Prevent path traversal outside the build output directory.
    if not full_path.startswith(dist_dir):
        return None
    if not os.path.isfile(full_path):
        return None
    content_type, _ = mimetypes.guess_type(full_path)
    with open(full_path, "rb") as f:
        return HttpResponse(f.read(), content_type=content_type or "application/octet-stream")


def spa(request, path=""):
    """
    Serves the built LMS frontend (Vite SPA).
    Static assets (e.g. /assets/...) are served directly; every other
    non-API route falls back to index.html so client-side routing works.
    """
    dist_dir = _dist_dir()

    if path:
        response = _serve_file(path)
        if response is not None:
            return response

        # Yuklab olinadigan fayllar va kengaytmali so'rovlar uchun index.html
        # qaytarmaymiz — aks holda mavjud bo'lmagan APK "bor" bo'lib ko'rinadi.
        last_segment = path.rstrip("/").rsplit("/", 1)[-1]
        if path.startswith("downloads/") or "." in last_segment:
            return HttpResponseNotFound("File not found")

    index_path = os.path.join(dist_dir, "index.html")
    if not os.path.isfile(index_path):
        return HttpResponseNotFound(
            "Frontend build not found. Run: pnpm --filter @workspace/lms build"
        )
    with open(index_path, "rb") as f:
        return HttpResponse(f.read(), content_type="text/html")
