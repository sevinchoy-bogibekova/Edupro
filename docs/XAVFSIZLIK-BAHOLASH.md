# EduPro — xavfsizlik bahosi (audit hisoboti)

Sana: 2026-12-16 (yangilangan: 2026-12-17)
Tekshirilgan tizim: EduPro LMS (Django API + React frontend + PostgreSQL)
Tekshiruv usuli: kod tahlili + jonli serverda amaliy testlar (curl / PowerShell /
headless Chrome), ko'p markazli (multi-tenant) stsenariylar bilan.

---

## 1. Umumiy baho

| Holat | Baho | Izoh |
|---|---|---|
| Hozirgi holat (lokal Wi-Fi, HTTP) | **84%** | Yopiq tarmoqda ishlash uchun yetarli darajada xavfsiz |
| Internetga to'g'ridan-to'g'ri chiqarilsa (TLS'siz) | **62%** | Trafik shifrlanmaydi — bu eng katta kamchilik |
| HTTPS (tunnel/VPS) + parol almashtirilgach | **92%** | Tavsiya etilgan maqsad |

**Xulosa:** kod darajasidagi himoya (autentifikatsiya, huquqlar, markazlar
izolyatsiyasi, audit) kuchli. Avtomatik kunlik zaxira endi yoqilgan. Asosiy
kamchiliklar: HTTPS yo'qligi (lokal HTTP) va boshlang'ich parol.

---

## 2. Yo'nalishlar bo'yicha ball

| Yo'nalish | Ball | Holat |
|---|---|---|
| Autentifikatsiya (parol, sessiya, bloklash) | 85% | bcrypt, 30 kunlik server sessiyasi, 5 urinish → 15 daqiqa blok |
| Avtorizatsiya va markazlar izolyatsiyasi | 95% | Rol tekshiruvi + `center_id` bo'yicha API darajasida ajratish |
| Ma'lumot uzatish (transport) | 55% | HTTP (lokal), HTTPS faqat tunnel/VPS orqali |
| Cookie / CSRF / CORS | 90% | HttpOnly, SameSite=Lax, HTTPS'da Secure, Origin tekshiruvi |
| SQL injection / XSS / validatsiya | 92% | Barcha so'rovlar parametrlangan, React escaping |
| Audit va kuzatuv | 88% | To'liq amallar tarixi, muvaffaqiyatsiz loginlar yoziladi |
| Zaxira nusxa (backup) | 90% | Kunlik avtomatik Task Scheduler vazifasi (03:00, 14 kun) |
| Operatsion sozlamalar (secret, host, debug) | 85% | Random SECRET_KEY, ALLOWED_HOSTS, production CORS |
| Parol siyosati | 75% | Minimal uzunlik 8 (barcha endpointlarda), 2FA yo'q |

---

## 3. Amalda tekshirilgan (isbotlangan) natijalar

| Test | Natija |
|---|---|
| Boshqa domendan login (`Origin: http://evil.example`) | **403 rad etildi** |
| HTTP orqali login cookie'si | `HttpOnly; SameSite=Lax` — **`Secure` yo'q** (telefonda ishlaydi) |
| HTTPS proxy ortidagi login (`X-Forwarded-Proto: https`) | `Secure` **qo'shildi** |
| LAN (`http://192.168.1.142:5000`) orqali login + `/api/auth/me` | **200** — cookie saqlandi, sessiya ishladi |
| Markaz admini `/api/owner/*` ga murojaati | **403** |
| Markaz admini boshqa markaz o'quvchisini ko'rishi | **yo'q** (faqat o'z markazi) |
| Markaz admini audit jurnalida owner amallarini ko'rishi | **0 ta** owner yozuvi |
| Owner users ro'yxatida | 18 hisob, owner ham ko'rinadi |
| Markaz o'chirilgach unga bog'liq admin login qilishi | **bloklandi** (403), eski sessiya **401** |
| O'chirilgan (is_active=false) hisob bilan login | **403** |
| SQL so'rovlar | hammasi `%s` parametrli; `f-string` faqat sobit ustun nomlari uchun |
| Django `manage.py check` | xatosiz |
| TypeScript typecheck + Vite build | muvaffaqiyatli |
| Kunlik zaxira vazifasi (`EduPro LMS Backup`) | **LastTaskResult = 0**, `edupro-*.dump` yaratildi |
| Zaxiradan tiklash (`pg_restore`, vaqtinchalik baza) | muvaffaqiyatli: 17 user, 2 center, 5 student, 5 payment |
| Hisobni markazga ko'chirish (`PATCH /api/users/<id>/center`) | 200 (1 → 3 → 1) |
| Qisqa admin paroli (`POST /owner/centers/<id>/admin`) | **400 rad etildi** |

---

## 4. Kuchli tomonlar

1. **Parollar hech qachon ochiq saqlanmaydi** — bcrypt (salted hash).
2. **Sessiya tokenlari** — 64 belgili kriptografik random, bazada saqlanadi,
   chiqishda o'chiriladi, o'chirilgan hisob sessiyasi darhol ishlamaydi.
3. **Ko'p markazli izolyatsiya** — har bir so'rov `center_id` bilan cheklanadi;
   bu faqat interfeysda emas, API darajasida ham tekshiriladi.
4. **Owner maxfiyligi** — owner hisobi va uning amallari markaz
   administratorlariga ko'rinmaydi (users, audit, dashboard).
5. **Audit jurnali** — kim, qachon, qaysi amalni bajargani (IP bilan) yoziladi.
6. **Brute-force himoyasi** — 5 noto'g'ri urinishdan keyin 15 daqiqa blok.
7. **CSRF himoyasi** — `Origin` tekshiruvi + `SameSite=Lax`.
8. **Barcha loginlar global noyob** — bir xil login ikki marta yaratilmaydi.

---

## 5. Kamchiliklar va ustuvor tuzatishlar

### P0 — darhol (1 daqiqa)
1. **`owner` parolini almashtirish.** Boshlang'ich parol hujjatlarda yozilgan:
   Profil → parolni o'zgartirish.

### P1 — bugun / ertaga
2. **HTTPS'ga o'tish.** Lokal HTTP'da parol va sessiya ochiq matnda ketadi.
   Yechim: `cloudflared tunnel --url http://localhost:5000` (bepul) yoki VPS +
   Nginx/Caddy. Tizim allaqachon `X-Forwarded-Proto`ni to'g'ri taniydi.
3. **Avtomatik kunlik zaxira** — *bajarildi*: `install-backup-task.ps1` bilan
   kunlik 03:00 vazifasi o'rnatildi, `manage.py backup_db` ishlaydi (tekshirildi:
   `LastTaskResult = 0`, `backups\edupro-*.dump` yaratildi, eskilari tozalanadi).
4. **`.env` maxfiyligi** — *bajarildi*: `.env` git kuzatuvidan chiqarildi va
   `.gitignore`ga qo'shildi (`backups/` ham). Eslatma: `.env` avval `origin/main`
   tarixida bo'lgan — agar repo ommaviy bo'lgan bo'lsa, `DATABASE_URL` paroli,
   `SESSION_SECRET` va `GEMINI_API_KEY`ni almashtirish tavsiya etiladi.

### P2 — keyingi bosqich
4. **Parol siyosati** — *bajarildi*: endi barcha joyda minimal 8 belgi.
   Keyingi qadam: katta harf va raqam talabini qo'shish.
5. **IP bo'yicha rate-limit:** hozir blok faqat hisob bo'yicha; turli loginlar bilan
   urinishni cheklash uchun IP bo'yicha ham hisoblash.
6. **2FA (ixtiyoriy):** owner va admin uchun TOTP.

### P3 — uzoq muddat
7. Audit jurnalini alohida faylga eksport qilish va shubhali loginlar bo'yicha
   ogohlantirish.
8. Bog'liqliklarni (`pip-audit`, `npm audit`) oyiga bir marta tekshirish.
9. Bazani shifrlash (disk darajasida) va zaxira nusxalarini boshqa diskka saqlash.

---

## 6. Kim nimani ko'radi (ruxsatlar xulosasi)

| Amal | Owner | Markaz admini | O'qituvchi | O'quvchi | Ota-ona |
|---|---|---|---|---|---|
| Barcha markazlar | ✅ | ❌ | ❌ | ❌ | ❌ |
| O'z markazi ma'lumoti | ✅ | ✅ | qisman | qisman | qisman |
| Owner hisobini ko'rish | ✅ | ❌ | ❌ | ❌ | ❌ |
| Owner amallar tarixi | ✅ | ❌ | ❌ | ❌ | ❌ |
| Markaz yaratish/o'chirish | ✅ | ❌ | ❌ | ❌ | ❌ |
| Hisobni markazga ko'chirish | ✅ | ❌ | ❌ | ❌ | ❌ |
| Abonent to'lovini belgilash | ✅ | ❌ | ❌ | ❌ | ❌ |

---

## 7. Tavsiya etilgan yakuniy holat

1. Owner parolini almashtirish.
2. Cloudflare Tunnel yoki VPS orqali HTTPS bilan chiqarish.
3. ~~Kunlik avtomatik zaxirani yoqish.~~ — bajarildi (03:00, `EduPro LMS Backup`).
4. Har oyda bitta xavfsizlik tekshiruvi (ushbu hujjatdagi testlarni takrorlash).

Shu 2 qadam (parol + HTTPS) bajarilsa, tizim bahosi **92%** ga chiqadi va haqiqiy
tijoriy foydalanish uchun yetarli bo'ladi.
