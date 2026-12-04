
import os
import dj_database_url
 
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
 
 
def _load_env_file(path):
    """Minimal .env loader (no extra dependency needed).
 
    Only fills in variables that aren't already set in the process
    environment, so it never overrides values provided by run.sh,
    Replit, Docker, etc. — it's just a fallback for running
    `python manage.py ...` directly.
    """
    if not os.path.isfile(path):
        return
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, _, value = line.partition("=")
            key = key.strip()
            value = value.strip().strip('"').strip("'")
            os.environ.setdefault(key, value)
 
 
def _find_and_load_env():
    """Walk upward from this file's directory looking for a .env, so it
    works no matter how many folders deep the project is nested."""
    current = BASE_DIR
    for _ in range(6):
        candidate = os.path.join(current, ".env")
        if os.path.isfile(candidate):
            _load_env_file(candidate)
            return
        parent = os.path.dirname(current)
        if parent == current:
            break
        current = parent
 
 
_find_and_load_env()
 
SECRET_KEY = os.environ.get("SESSION_SECRET", "django-insecure-edupro-lms-secret-key-change-in-prod")
DEBUG = os.environ.get("NODE_ENV", "development") != "production"
ALLOWED_HOSTS = ["*"]
INSTALLED_APPS = [
    "django.contrib.contenttypes",
    "django.contrib.auth",
    "corsheaders",
    "rest_framework",
    "api",
]
MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.common.CommonMiddleware",
    "api.middleware.SessionAuthMiddleware",
]
ROOT_URLCONF = "edupro.urls"
WSGI_APPLICATION = "edupro.wsgi.application"
# Database
DATABASE_URL = os.environ.get("DATABASE_URL", "")
if not DATABASE_URL:
    raise RuntimeError(
        "DATABASE_URL o'rnatilmagan. Loyiha ildizidagi .env faylida "
        "DATABASE_URL=postgresql://user:pass@host:5432/dbname qatori borligini tekshiring."
    )
DATABASES = {
    "default": {
        **dj_database_url.parse(DATABASE_URL, conn_max_age=600),
        # Postgres xato/xabar matnlari rus tilida (cp1251) kelib, psycopg2
        # ularni UTF-8 deb o'qishda yiqilardi. lc_messages=C — faqat ASCII.
        "OPTIONS": {"options": "-c lc_messages=C"},
        "CONN_HEALTH_CHECKS": True,
    }
}
# Disable Django's built-in auth (we handle sessions manually)
AUTHENTICATION_BACKENDS = []
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
# REST Framework
REST_FRAMEWORK = {
    "DEFAULT_RENDERER_CLASSES": [
        "rest_framework.renderers.JSONRenderer",
    ],
    "DEFAULT_AUTHENTICATION_CLASSES": [],
    "DEFAULT_PERMISSION_CLASSES": [],
    "UNAUTHENTICATED_USER": None,
}
# CORS
CORS_ALLOW_ALL_ORIGINS = True
CORS_ALLOW_CREDENTIALS = True
# Cookie settings
SESSION_COOKIE_NAME = "eduPro_session"
SESSION_COOKIE_AGE = 60 * 60 * 24 * 30  # 30 days
# Logging
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "handlers": {
        "console": {"class": "logging.StreamHandler"},
    },
    "root": {
        "handlers": ["console"],
        "level": "INFO",
    },
}
USE_TZ = True
TIME_ZONE = "UTC"
# Frontend (built LMS SPA) — served by Django so a single `python manage.py
# runserver` runs both the API and the UI. Build it first with:
#   pnpm --filter @workspace/lms build
FRONTEND_DIST_DIR = os.path.abspath(
    os.path.join(BASE_DIR, "..", "lms", "dist", "public")
)
 