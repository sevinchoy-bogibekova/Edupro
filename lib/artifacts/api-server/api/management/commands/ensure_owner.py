"""Sayt egasi (owner) uchun baza tuzilmasini tayyorlaydi.

Bu buyruq idempotent: bir necha marta ishga tushirish xavfsiz.

    python manage.py ensure_owner
    OWNER_PASSWORD="yangi_parol" python manage.py ensure_owner

Nima qiladi:
  1. `role` enum turiga `owner` qiymatini qo'shadi
  2. `centers` jadvalini yaratadi (yo'q bo'lsa)
  3. `students.center_id` va `groups.center_id` ustunlarini qo'shadi
  4. Standart markaz yaratadi va mavjud o'quvchi/guruhlarni biriktiradi
  5. `owner` foydalanuvchisini yaratadi (mavjud bo'lsa, tegmaydi)
"""

import os

from django.core.management.base import BaseCommand
from django.db import connection

from api.utils import hash_password

DEFAULT_CENTER_NAME = "EduPro - asosiy markaz"
DEFAULT_OWNER_USERNAME = "owner"
DEFAULT_OWNER_PASSWORD = "Owner@12345"


class Command(BaseCommand):
    help = "Owner roli, markazlar jadvali va standart owner akkauntini tayyorlaydi"

    def handle(self, *args, **options):
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1 FROM pg_type WHERE typname='role'")
            if cursor.fetchone():
                cursor.execute(
                    "SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid=e.enumtypid "
                    "WHERE t.typname='role' AND e.enumlabel='owner'"
                )
                if not cursor.fetchone():
                    cursor.execute("ALTER TYPE role ADD VALUE IF NOT EXISTS 'owner'")
                    self.stdout.write("+ role enum: owner qo'shildi")
                else:
                    self.stdout.write("= role enum: owner mavjud")

            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS centers (
                    id serial PRIMARY KEY,
                    name text NOT NULL,
                    address text,
                    phone text,
                    director_name text,
                    monthly_fee integer NOT NULL DEFAULT 0,
                    notes text,
                    is_active boolean NOT NULL DEFAULT true,
                    created_at timestamptz NOT NULL DEFAULT now()
                )
                """
            )

            for table in ("students", "groups", "users"):
                cursor.execute(
                    "SELECT 1 FROM information_schema.columns "
                    "WHERE table_name=%s AND column_name='center_id'",
                    [table],
                )
                if not cursor.fetchone():
                    cursor.execute(
                        f"ALTER TABLE {table} ADD COLUMN center_id integer "
                        "REFERENCES centers(id) ON DELETE SET NULL"
                    )
                    cursor.execute(
                        f"CREATE INDEX IF NOT EXISTS idx_{table}_center "
                        f"ON {table}(center_id)"
                    )
                    self.stdout.write(f"+ {table}.center_id qo'shildi")

            # Markazdan olinadigan oylik abonent to'lovi.
            cursor.execute(
                "SELECT 1 FROM information_schema.columns "
                "WHERE table_name='centers' AND column_name='subscription_fee'"
            )
            if not cursor.fetchone():
                cursor.execute(
                    "ALTER TABLE centers ADD COLUMN subscription_fee integer "
                    "NOT NULL DEFAULT 0"
                )
                self.stdout.write("+ centers.subscription_fee qo'shildi")

            # Testlar: guruh tanlanmasa test barcha guruhlarga ko'rinadi,
            # shuning uchun group_id va teacher_id ixtiyoriy bo'lishi kerak.
            for column in ("group_id", "teacher_id"):
                cursor.execute(
                    "SELECT is_nullable FROM information_schema.columns "
                    "WHERE table_name='tests' AND column_name=%s",
                    [column],
                )
                row = cursor.fetchone()
                if row and row[0] == "NO":
                    cursor.execute(
                        f"ALTER TABLE tests ALTER COLUMN {column} DROP NOT NULL"
                    )
                    self.stdout.write(f"+ tests.{column} ixtiyoriy qilindi")

            # Test muallifi (o'qituvchi bo'lmasa ham ko'rsatish uchun).
            cursor.execute(
                "SELECT 1 FROM information_schema.columns "
                "WHERE table_name='tests' AND column_name='created_by'"
            )
            if not cursor.fetchone():
                cursor.execute(
                    "ALTER TABLE tests ADD COLUMN created_by integer "
                    "REFERENCES users(id) ON DELETE SET NULL"
                )
                self.stdout.write("+ tests.created_by qo'shildi")

            # Eski guruhga bog'langan testlarni ham barcha guruhlarga ochamiz.
            cursor.execute(
                "UPDATE tests SET group_id=NULL WHERE group_id IS NOT NULL"
            )
            if cursor.rowcount:
                self.stdout.write(
                    f"+ {cursor.rowcount} ta eski test barcha guruhlarga ochildi"
                )

            created_default = False
            cursor.execute(
                "SELECT id FROM centers ORDER BY is_active DESC, id LIMIT 1"
            )
            row = cursor.fetchone()
            if row:
                center_id = row[0]
            else:
                cursor.execute(
                    """INSERT INTO centers
                       (name, address, director_name, monthly_fee, notes)
                       VALUES (%s, %s, %s, %s, %s) RETURNING id""",
                    [
                        DEFAULT_CENTER_NAME,
                        "Toshkent sh.",
                        "EduPro egasi",
                        500000,
                        "Tizim o'rnatilganda avtomatik yaratilgan markaz",
                    ],
                )
                center_id = cursor.fetchone()[0]
                created_default = True
                self.stdout.write(f"+ standart markaz yaratildi: id={center_id}")

            # Faqat birinchi o'rnatishda (markaz endi yaratilganda) mavjud
            # o'quvchi/guruhlarni standart markazga biriktiramiz. Ko'p
            # markazli bazada ularni qayta biriktirish xavfli.
            if created_default:
                cursor.execute(
                    "UPDATE students SET center_id=%s WHERE center_id IS NULL",
                    [center_id],
                )
                cursor.execute(
                    "UPDATE groups SET center_id=%s WHERE center_id IS NULL",
                    [center_id],
                )

            # Guruh markazi bo'lsa, o'quvchi yozuviga ham yozib qo'yamiz.
            cursor.execute(
                """
                UPDATE students st SET center_id=g.center_id
                FROM groups g
                WHERE st.group_id=g.id AND st.center_id IS NULL
                  AND g.center_id IS NOT NULL
                """
            )
            # Mavjud hisoblarni o'z markaziga bog'lash (idempotent).
            cursor.execute(
                """
                UPDATE users u SET center_id=sub.center_id
                FROM (
                    SELECT st.user_id,
                           MIN(COALESCE(st.center_id, g.center_id)) AS center_id
                    FROM students st
                    LEFT JOIN groups g ON g.id=st.group_id
                    GROUP BY st.user_id
                ) sub
                WHERE u.id=sub.user_id AND u.center_id IS NULL
                  AND sub.center_id IS NOT NULL
                """
            )
            cursor.execute(
                """
                UPDATE users u SET center_id=sub.center_id
                FROM (
                    SELECT t.user_id, MIN(g.center_id) AS center_id
                    FROM groups g
                    JOIN teachers t ON t.id=g.teacher_id
                    WHERE g.center_id IS NOT NULL
                    GROUP BY t.user_id
                ) sub
                WHERE u.id=sub.user_id AND u.center_id IS NULL
                """
            )
            cursor.execute(
                """
                UPDATE users u SET center_id=sub.center_id
                FROM (
                    SELECT p.user_id,
                           MIN(COALESCE(st.center_id, g.center_id)) AS center_id
                    FROM parents p
                    JOIN students st ON st.parent_id=p.id
                    LEFT JOIN groups g ON g.id=st.group_id
                    GROUP BY p.user_id
                ) sub
                WHERE u.id=sub.user_id AND u.center_id IS NULL
                  AND sub.center_id IS NOT NULL
                """
            )
            # Eski (markazsiz) administrator va qabulxona hisoblari global
            # huquqqa ega bo'lib qolmasligi uchun standart markazga bog'lanadi.
            cursor.execute(
                """
                UPDATE users SET center_id=%s
                WHERE center_id IS NULL AND role IN ('admin', 'receptionist')
                """,
                [center_id],
            )

            cursor.execute(
                "SELECT id FROM users WHERE username=%s", [DEFAULT_OWNER_USERNAME]
            )
            row = cursor.fetchone()
            if row:
                self.stdout.write(f"= owner foydalanuvchi mavjud: id={row[0]}")
            else:
                password = os.environ.get("OWNER_PASSWORD") or DEFAULT_OWNER_PASSWORD
                cursor.execute(
                    """INSERT INTO users (username, password_hash, role, first_name, last_name)
                       VALUES (%s, %s, 'owner', 'EduPro', 'Egasi') RETURNING id""",
                    [DEFAULT_OWNER_USERNAME, hash_password(password)],
                )
                self.stdout.write(
                    f"+ owner foydalanuvchi yaratildi: id={cursor.fetchone()[0]} "
                    f"(parol: {password})"
                )

        self.stdout.write(self.style.SUCCESS("Owner tuzilmasi tayyor."))
