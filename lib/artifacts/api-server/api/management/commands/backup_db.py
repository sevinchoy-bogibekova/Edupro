"""Bazadan zaxira nusxa oladi (pg_dump).

Ishlatish:
    python manage.py backup_db
    python manage.py backup_db --keep 30
    python manage.py backup_db --output D:\\backups

Natija: `backups/edupro-YYYY-MM-DD_HHMMSS.dump` (PostgreSQL custom format,
`pg_restore` bilan tiklanadi). Eski nusxalar `--keep` (default 14) dan
ortiq bo'lsa o'chiriladi.
"""

import glob
import os
import shutil
import subprocess
from datetime import datetime
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError


def _find_pg_dump() -> str:
    env_path = os.environ.get("PG_DUMP")
    if env_path and os.path.isfile(env_path):
        return env_path
    found = shutil.which("pg_dump")
    if found:
        return found
    patterns = [
        r"C:\Program Files\PostgreSQL\*\bin\pg_dump.exe",
        r"C:\Program Files (x86)\PostgreSQL\*\bin\pg_dump.exe",
    ]
    candidates: list[str] = []
    for pattern in patterns:
        candidates.extend(glob.glob(pattern))
    if candidates:
        # Eng yangi versiyani tanlaymiz.
        candidates.sort(key=lambda p: Path(p).parts[-3], reverse=True)
        return candidates[0]
    raise CommandError(
        "pg_dump topilmadi. PostgreSQL o'rnatilganini yoki PG_DUMP "
        "muhit o'zgaruvchisi to'g'ri ko'rsatilganini tekshiring."
    )


def _log_line(root: Path, message: str) -> None:
    """`logs/backup.log` ga yozadi (Task Scheduler uchun ham)."""
    try:
        log_dir = root / "logs"
        os.makedirs(log_dir, exist_ok=True)
        stamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        with open(log_dir / "backup.log", "a", encoding="utf-8") as f:
            f.write(f"[{stamp}] {message}\n")
    except OSError:
        pass


class Command(BaseCommand):
    help = "PostgreSQL bazasidan zaxira nusxa oladi va eski nusxalarni tozalaydi"

    def add_arguments(self, parser):
        parser.add_argument(
            "--keep",
            type=int,
            default=int(os.environ.get("BACKUP_KEEP", "14")),
            help="Saqlanadigan oxirgi nusxalar soni (default 14)",
        )
        parser.add_argument(
            "--output",
            default=os.environ.get("BACKUP_DIR", ""),
            help="Zaxira fayllari papkasi (default: loyiha ildizidagi backups/)",
        )

    def handle(self, *args, **options):
        root = Path(settings.BASE_DIR).parent.parent.parent
        try:
            self._run(options, root)
        except Exception as exc:
            _log_line(root, f"XATO: {exc}")
            raise

    def _run(self, options, root: Path):
        db = settings.DATABASES["default"]
        name = db.get("NAME")
        user = db.get("USER")
        password = db.get("PASSWORD")
        host = db.get("HOST") or "localhost"
        port = str(db.get("PORT") or "5432")
        if not name or not user:
            raise CommandError("DATABASE_URL to'liq emas (NAME/USER kerak).")

        out_dir = options["output"]
        if not out_dir:
            # D:\Edupro\lib\artifacts\api-server -> D:\Edupro\backups
            out_dir = str(root / "backups")
        os.makedirs(out_dir, exist_ok=True)

        stamp = datetime.now().strftime("%Y-%m-%d_%H%M%S")
        target = os.path.join(out_dir, f"edupro-{stamp}.dump")

        pg_dump = _find_pg_dump()
        cmd = [
            pg_dump,
            "-U", user,
            "-h", host,
            "-p", port,
            "-d", name,
            "-Fc",
            "-f", target,
        ]
        env = os.environ.copy()
        if password:
            env["PGPASSWORD"] = password

        result = subprocess.run(
            cmd, env=env, capture_output=True, text=True, encoding="utf-8", errors="replace"
        )
        if result.returncode != 0:
            if os.path.exists(target):
                os.remove(target)
            raise CommandError(
                "pg_dump xatosi: " + (result.stderr or result.stdout).strip()[:500]
            )

        size_mb = os.path.getsize(target) / (1024 * 1024)
        message = f"Zaxira yaratildi: {target} ({size_mb:.2f} MB)"
        self.stdout.write(self.style.SUCCESS(message))
        _log_line(root, message)

        # Eski nusxalarni tozalash.
        keep = max(1, options["keep"])
        dumps = sorted(
            glob.glob(os.path.join(out_dir, "edupro-*.dump")),
            key=os.path.getmtime,
            reverse=True,
        )
        removed = 0
        for old in dumps[keep:]:
            try:
                os.remove(old)
                removed += 1
            except OSError:
                pass
        if removed:
            self.stdout.write(f"Eski {removed} ta nusxa o'chirildi (oxirgi {keep} ta saqlanadi).")
