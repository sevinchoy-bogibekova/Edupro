from django.db import connection
from django.http import JsonResponse
from django.utils.deprecation import MiddlewareMixin
from datetime import datetime, timezone


class SessionAuthMiddleware(MiddlewareMixin):
    """Read eduPro_session cookie and attach user to request."""

    def process_request(self, request):
        request.user_obj = None
        token = request.COOKIES.get("eduPro_session")
        if not token:
            return

        row = None
        for attempt in range(2):
            try:
                with connection.cursor() as cursor:
                    cursor.execute(
                        """
                        SELECT s.user_id, s.expires_at,
                               u.id, u.username, u.password_hash, u.role,
                               u.first_name, u.last_name, u.phone, u.email,
                               u.photo_url, u.is_active, u.failed_login_attempts,
                               u.locked_until, u.last_login, u.created_at, u.center_id
                        FROM sessions s
                        JOIN users u ON u.id = s.user_id
                        WHERE s.token = %s
                        """,
                        [token],
                    )
                    row = cursor.fetchone()
                break
            except Exception:
                # Ba'zan ulanish uzilib qoladi — eski ulanishni yopib, bir marta
                # qayta urinamiz. Baribir ishlamasa 503 qaytaramiz.
                connection.close()
                if attempt == 1:
                    return JsonResponse(
                        {"error": "Ma'lumotlar bazasiga ulanishda xatolik. Qayta urinib ko'ring."},
                        status=503,
                    )

        if not row:
            return

        expires_at = row[1]
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        if expires_at < datetime.now(timezone.utc):
            return
        # Bloklangan hisobning eski sessiyasi ham ishlamasligi kerak.
        if row[11] is False:
            return

        request.user_obj = {
            "id": row[2],
            "username": row[3],
            "password_hash": row[4],
            "role": row[5],
            "firstName": row[6],
            "lastName": row[7],
            "phone": row[8],
            "email": row[9],
            "photoUrl": row[10],
            "isActive": row[11],
            "failedLoginAttempts": row[12],
            "lockedUntil": row[13],
            "lastLogin": row[14],
            "createdAt": row[15],
            "centerId": row[16],
        }
