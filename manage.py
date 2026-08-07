#!/usr/bin/env python3
"""
Bu — qulaylik uchun "ko'rsatkich" fayl.

Django loyihasining asosiy manage.py fayli haqiqatda shu yerda joylashgan:
    artifacts/api-server/manage.py

Lekin uni har safar qidirib topmasligingiz uchun, shu ildiz papkadan ham
xuddi shu buyruqlarni ishlatsangiz bo'ladi, masalan:

    python manage.py runserver 0.0.0.0:5000
    python manage.py migrate

Bu fayl sizning buyrug'ingizni avtomatik ravishda artifacts/api-server/
papkasidagi asl manage.py'ga uzatadi.
"""
import os
import subprocess
import sys

ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
API_SERVER_DIR = os.path.join(ROOT_DIR, "artifacts", "api-server")
REAL_MANAGE_PY = os.path.join(API_SERVER_DIR, "manage.py")


def main():
    if not os.path.isfile(REAL_MANAGE_PY):
        sys.exit(
            f"XATO: asl manage.py topilmadi: {REAL_MANAGE_PY}\n"
            "Loyiha tuzilishi o'zgartirilgan bo'lishi mumkin."
        )
    # Same-directory venv-python bo'lsa o'shani ishlating, bo'lmasa joriy pythonni.
    venv_python = os.path.join(API_SERVER_DIR, ".venv", "bin", "python")
    python_exe = venv_python if os.path.isfile(venv_python) else sys.executable

    result = subprocess.call(
        [python_exe, REAL_MANAGE_PY] + sys.argv[1:],
        cwd=API_SERVER_DIR,
    )
    sys.exit(result)


if __name__ == "__main__":
    main()
