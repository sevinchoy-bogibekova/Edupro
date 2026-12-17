# EduPro'ni doimiy ishlatish

Ilova uch qismdan iborat:

1. **Frontend (LMS)** — `lib/artifacts/lms`
2. **Backend (Django API)** — `lib/artifacts/api-server`
3. **PostgreSQL baza** — hozircha shu kompyuterda (`localhost`)

APK faqat ko'rinish (UI). Ma'lumotlar va loginlar backenddan olinadi, shuning uchun
**backend doim ishlab turishi kerak**. Quyida uchta variant bor.

---

## Variant A — O'z kompyuteringizda doimiy (hoziroq ishlaydi, bepul)

Bu variant o'quv markaz Wi-Fi'sidagi telefonlar uchun eng qulay.

### 1. Serverni avtomatik ishga tushirish

PowerShell (administrator) oching va bajaring:

```powershell
cd D:\Edupro
powershell -ExecutionPolicy Bypass -File .\scripts\mobile\install-autostart.ps1
```

Bu nima qiladi:

- Windows **Startup** papkasiga **"EduPro LMS Server"** yorlig'ini qo'shadi
  (administrator huquqi shart emas)
- Kompyuter yoqilib, foydalanuvchi login qilganda server oynasiz avtomatik ishga tushadi
- Server yiqilsa 5 soniyadan keyin o'zi qayta ishga tushadi
- Firewall'da `5000` portini ochadi (ruxsat bo'lsa)

O'chirish uchun:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\mobile\install-autostart.ps1 -Remove
```

Serverni qo'lda ishga tushirish:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\mobile\start-server.ps1
```

Log: `D:\Edupro\logs\server.log`

### 2. APK'ni o'rnatish

APK ichida **launcher** bor:

- Birinchi ochilishda server manzilini so'raydi (masalan `http://192.168.1.158:5000`)
- Manzilni eslab qoladi va keyingi safar avtomatik ulanadi
- Server topilmasa, manzilni qayta kiritish oynasi chiqadi
- **Wi-Fi IP o'zgarsa, APK'ni qayta yig'ish shart emas** — shunchaki ilovada manzilni yangilang

### 3. IP o'zgarmasligi uchun (tavsiya)

Router sozlamalarida kompyuterga **statik IP (DHCP reservation)** bering.
Shunda manzil doim bir xil bo'ladi va hech narsa o'zgartirish kerak bo'lmaydi.

### Cheklov

- Kompyuter o'chsa yoki Wi-Fi uzilsa, ilova ishlamaydi
- Boshqa joydan (mobil internet orqali) kirish uchun Variant B kerak

---

## Variant B — Internetda doimiy (Render + Neon, bepul tarif)

Bu variantda ilova **istalgan joydan** ishlaydi. Kerak: GitHub akkaunt + Render akkaunt
+ Neon (yoki Supabase) akkaunt.

### 1. Bazani bulutga ko'chirish (Neon)

1. [neon.tech](https://neon.tech) da bepul loyiha yarating
2. `DATABASE_URL` ni oling, oxiriga `?sslmode=require` qo'shing

Mavjud ma'lumotlarni ko'chirish (kompyuteringizda):

```powershell
# Lokal bazadan zaxira
& "C:\Program Files\PostgreSQL\bin\pg_dump.exe" -U postgres -d edupro -Fc -f edupro.dump

# Neon bazasiga yuklash (Neon bergan connection string bilan)
& "C:\Program Files\PostgreSQL\bin\pg_restore.exe" -d "postgresql://USER:PASS@HOST/DB?sslmode=require" --no-owner --no-privileges edupro.dump
```

> PostgreSQL o'rnatilmagan bo'lsa, `pg_dump`/`pg_restore` o'rniga DBeaver yoki
> pgAdmin'dagi "Backup/Restore" funksiyasidan foydalaning.

### 2. GitHub'ga push qilish

```powershell
cd D:\Edupro
git add .
git commit -m "Owner panel + permanent deployment"
git push origin mobile-responsive
```

### 3. Render'da deploy

1. [render.com](https://render.com) → **New** → **Blueprint**
2. GitHub reponi tanlang (`render.yaml` avtomatik o'qiladi)
3. Quyidagi environment variable'larni kiriting:
   - `DATABASE_URL` — Neon connection string
   - `GEMINI_API_KEY` — (ixtiyoriy, AI funksiyalar uchun)
4. **Apply** bosing

Dockerfile avtomatik:

- frontendni yig'adi
- Django'ni gunicorn bilan ishga tushiradi
- bo'sh bazada jadvallarni yaratadi (`ensure_schema`)
- `owner` rolini, markazlar jadvalini va owner akkauntini tayyorlaydi (`ensure_owner`)

Owner parolini birinchi deployda `OWNER_PASSWORD` muhit o'zgaruvchisi bilan bering
(berilmasa `Owner@12345` ishlatiladi).

Health check: `/api/healthz`

### 4. APK'ni yangilash

Launcher'da Render bergan manzilni kiriting, masalan:

```
https://edupro-lms.onrender.com
```

Boshqa hech narsa qilish shart emas.

### Muhim

- Render **free** tarifi 15 daqiqa harakatsizlikdan keyin uxlaydi — birinchi so'rov
  30–60 soniya sekin bo'lishi mumkin. Doimiy tez ishlash uchun `starter` tarifga o'ting.
- Neon free tarifi ham cheklangan, lekin kichik markaz uchun yetarli.

---

## Variant C — VPS (to'liq nazorat)

```bash
git clone <repo> /opt/edupro && cd /opt/edupro
docker build -t edupro .
docker run -d --name edupro --restart unless-stopped \
  -p 5000:5000 \
  -e DATABASE_URL="postgresql://..." \
  -e SESSION_SECRET="..." \
  edupro
```

Oldiga Caddy yoki Nginx qo'yib HTTPS bering:

```
edupro.uz {
    reverse_proxy 127.0.0.1:5000
}
```

---

## Variant D — tezkor tashqi havola (tunnel, deploy shart emas)

Agar server shu kompyuterda qolsa, lekin **boshqa joydan** ham kirish kerak bo'lsa,
Cloudflare Tunnel yoki ngrok ishlatish mumkin. Bu eng tez yo'l:

```powershell
# Cloudflare Tunnel (bepul, doimiyroq)
winget install --id Cloudflare.cloudflared
cloudflared tunnel --url http://localhost:5000
```

Yoki:

```powershell
# ngrok (bepul tarifda manzil vaqtincha o'zgaradi)
ngrok http 5000
```

Buyruq chiqargan `https://...` manzilni launcher'ga kiriting. Kompyuter o'chsa
havola ham ishlamaydi — bu vaqtinchalik yechim. Doimiy ishlash uchun Variant B
yoki C.

---

## Ko'p markazli ishlash (multi-tenant)

Bitta sayt va bitta baza bir nechta o'quv markazlariga xizmat qiladi.

### Sayt egasi (owner)

1. `owner` bilan kiring.
2. **Markazlar** → **Yangi markaz**.
3. Markaz nomi, oylik **abonent to'lovi**, admin ismi va login/parolini kiriting.
   Login/parol bo'sh qoldirilsa, tizim o'zi noyob login va kuchli parol yaratadi.
4. Saqlangach login/parol **bir marta** ko'rsatiladi — nusxalab oling.
5. Markaz kartasiga bosing — ichkarida **Umumiy, O'quvchilar, O'qituvchilar,
   Guruhlar, Fanlar, To'lovlar, Natijalar** bo'limlari ochiladi.
6. **Daromad paneli**da barcha markazlar bo'yicha tushum, abonent, o'rtacha baho,
   davomat va **natijalar reytingi** ko'rinadi.
7. **Hisoblar** bo'limida har bir hisobning markazini o'zgartirish mumkin.
8. **Amallar tarixi**da owner barcha amallarni, shu jumladan o'z amallarini ko'radi.

Owner uchun alohida "o'quvchilar/o'qituvchilar/testlar" menyusi yo'q — bular
markaz ichidagi dashboardda.

### Markaz administratori

- Faqat **o'z markazi** o'quvchilari, guruhlari, o'qituvchilari, to'lovlari va
  hisobotlarini ko'radi.
- Boshqa markaz ma'lumotiga API darajasida ham ruxsat yo'q (403).
- **Owner hisobini va owner amallarini ko'rmaydi** — foydalanuvchilar ro'yxatida
  ham, amallar tarixida ham, bosh sahifa faoliyatida ham.
- Barcha loginlar (admin, o'qituvchi, o'quvchi, ota-ona, qabulxona) **butun tizim
  bo'yicha noyob**. Bir xil login ikki marta yaratilmaydi (katta/kichik harf
  farqisiz tekshiriladi).

### Markazni o'chirish

Markazda o'quvchi yoki guruh bo'lsa, o'chirish bloklanadi. Avval ularni boshqa
markazga o'tkazing. Markaz o'chirilganda unga bog'langan hisoblar **bloklanadi**
(`is_active=false`) — ular markazsiz "global" hisobga aylanib qolmaydi.

---

## Xavfsizlik (majburiy)

Sayt internetga chiqsa, standart parollarni **albatta** o'zgartiring:

| Login   | Standart parol   |
|---------|------------------|
| `owner` | `Owner@12345`    |
| `admin` | `Admin@12345`    |

Parolni `Profil` sahifasidan yoki admin panel orqali yangilang.

### Nimalar allaqachon himoyalangan

- Parollar bcrypt bilan shifrlangan holda saqlanadi.
- Sessiya cookie'si `HttpOnly` + `SameSite=Lax`; HTTPS bo'lsa `Secure` ham qo'shiladi.
- 5 marta noto'g'ri parol kiritilsa, hisob 15 daqiqaga bloklanadi.
- Boshqa domendan kelgan yozuv so'rovlari (CSRF) rad etiladi.
- Har bir markaz faqat o'z ma'lumotini ko'radi (API darajasida ham).
- Owner hisobi va amallari markaz administratorlariga ko'rinmaydi.
- Barcha muhim amallar "Amallar tarixi"da saqlanadi.

### HTTPS (tashqi havola uchun majburiy)

Lokal Wi-Fi'dagi `http://IP:5000` yopiq tarmoq uchun qabul qilinadi, lekin
internetga chiqarsangiz **albatta HTTPS** ishlating (Variant B, C yoki D).
Tizim proksi ortidagi HTTPS'ni `X-Forwarded-Proto` orqali to'g'ri taniydi.

### Zaxira nusxa (backup)

Kunlik avtomatik zaxirani yoqish (bir marta):

```powershell
cd D:\Edupro
powershell -ExecutionPolicy Bypass -File .\scripts\mobile\install-backup-task.ps1
```

Bu Windows Task Scheduler'ga **"EduPro LMS Backup"** vazifasini qo'shadi:

- har kuni soat **03:00** da bazadan zaxira oladi
- fayllar: `D:\Edupro\backups\edupro-YYYY-MM-DD_HHMMSS.dump`
- oxirgi **14** ta nusxa saqlanadi, eskilari o'chiriladi
- jurnal: `D:\Edupro\logs\backup.log`
- PowerShell oynasi ochilmaydi (to'g'ridan-to'g'ri Python ishlaydi)

Vaqtni o'zgartirish: `...install-backup-task.ps1 -Time "02:30"`
O'chirish: `...install-backup-task.ps1 -Remove`

Qo'lda zaxira olish:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\mobile\backup-db.ps1
# yoki:
cd D:\Edupro\lib\artifacts\api-server
.\.venv\Scripts\python.exe manage.py backup_db
```

Zaxiradan tiklash:

```powershell
# Avval bazani to'xtatib (server o'chirilgan holda):
& "C:\Program Files\PostgreSQL\18\bin\pg_restore.exe" -U postgres -d edupro --clean --if-exists "D:\Edupro\backups\edupro-....dump"
```

Zaxira fayllarini boshqa disk yoki bulutga ham ko'chirib qo'ying.

> **Muhim:** `.env` faylida baza paroli va `SESSION_SECRET` bor. U git
> kuzatuvidan chiqarildi (endi `.gitignore`da). Agar repo ilgari GitHub'ga
> ochiq joylangan bo'lsa, `DATABASE_URL` parolini, `SESSION_SECRET` va
> `GEMINI_API_KEY`ni almashtiring.

To'liq baholash va ustuvor tuzatishlar ro'yxati:
[`XAVFSIZLIK-BAHOLASH.md`](./XAVFSIZLIK-BAHOLASH.md).
