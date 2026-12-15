"""Bo'sh bazada EduPro sxemasini yaratadi.

Bulutga (Render/Railway/VPS) birinchi marta joylashtirganda ishlatiladi.
Mavjud bazada hech narsa qilmaydi.

    python manage.py ensure_schema

SQL fayllar `DB_SCHEMA_DIR` (standart: /app/schema) dan o'qiladi.
"""

import glob
import os

from django.core.management.base import BaseCommand
from django.db import connection

SCHEMA_DIR = os.environ.get("DB_SCHEMA_DIR", "/app/schema")

# Drizzle migratsiyalarida yo'q, lekin tizim ishlashi uchun kerak bo'lgan
# enum qiymatlari. `owner` ni ensure_owner qo'shadi.
EXTRA_ROLE_VALUES = ("parent", "receptionist")


class Command(BaseCommand):
    help = "Bo'sh bazada jadvallarni yaratadi (Drizzle SQL migratsiyalaridan)"

    def handle(self, *args, **options):
        with connection.cursor() as cursor:
            cursor.execute("SELECT to_regclass('public.users')")
            if cursor.fetchone()[0]:
                self.stdout.write("= Sxema allaqachon mavjud, o'tkazib yuborildi")
                self._ensure_roles()
                return

        files = sorted(glob.glob(os.path.join(SCHEMA_DIR, "*.sql")))
        if not files:
            self.stderr.write(
                f"SQL fayllar topilmadi: {SCHEMA_DIR}. "
                "DB_SCHEMA_DIR muhit o'zgaruvchisini tekshiring."
            )
            return

        for path in files:
            with open(path, encoding="utf-8") as f:
                sql = f.read()

            applied = 0
            for raw in sql.split("--> statement-breakpoint"):
                statement = raw.strip()
                if not statement:
                    continue
                with connection.cursor() as cursor:
                    cursor.execute(statement)
                applied += 1

            self.stdout.write(f"+ {os.path.basename(path)} ({applied} ta so'rov)")

        self._ensure_roles()
        self.stdout.write(self.style.SUCCESS("Sxema tayyor."))

    def _ensure_roles(self):
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1 FROM pg_type WHERE typname='role'")
            if not cursor.fetchone():
                return
            for value in EXTRA_ROLE_VALUES:
                cursor.execute(
                    "SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid=e.enumtypid "
                    "WHERE t.typname='role' AND e.enumlabel=%s",
                    [value],
                )
                if not cursor.fetchone():
                    cursor.execute(f"ALTER TYPE role ADD VALUE IF NOT EXISTS '{value}'")
                    self.stdout.write(f"+ role enum: {value} qo'shildi")
