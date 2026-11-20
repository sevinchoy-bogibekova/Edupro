# EduPro — mobil ilova (Android APK) qo'llanmasi

Bu hujjat ikki qismdan iborat:

1. **PWA** — bugun ishlaydigan usul (APK shart emas).
2. **APK** — Android uchun haqiqiy ilova fayli (`.apk`).

---

## 1. PWA — "Ilova sifatida o'rnatish" (tayyor)

Saytga quyidagilar qo'shildi:

| Fayl | Vazifasi |
|---|---|
| `lib/artifacts/lms/public/manifest.json` | Ilova nomi, ikonkasi, `standalone` rejimi |
| `lib/artifacts/lms/public/sw.js` | Service worker — offline qobiq keshi |
| `lib/artifacts/lms/public/icon-*.png` | Ikonkalar (192, 512, 1024, 180) |
| `lib/artifacts/lms/src/components/install-app.tsx` | O'rnatish tugmalari va bo'lim |
| `lib/artifacts/lms/index.html` | `manifest`, `theme-color`, safe-area meta |

**Qanday ishlaydi:** Android Chrome saytni HTTPS'da ochadi → "Ilova sifatida
o'rnatish" tugmasi chiqadi → bosh ekranga ikonka qo'shiladi, ilova brauzer
manzil satrisiz, alohida oyna sifatida ochiladi.

**Talab:** sayt **HTTPS**'da turishi shart (`http://localhost` ham bo'ladi).
IP manzil yoki oddiy `http://` da Chrome o'rnatishni taklif qilmaydi.

**Tekshirish:** Chrome DevTools → Application → Manifest / Service Workers.
"Installability" bo'limida xato bo'lmasligi kerak.

---

## 2. APK — haqiqiy Android ilovasi

### 2.1. Nima kerak (bir marta o'rnatiladi)

| Dastur | Versiya | Izoh |
|---|---|---|
| **JDK** | 21 | https://adoptium.net |
| **Android Studio** | oxirgi | ichida SDK 35, Platform-Tools, Build-Tools |
| **Node.js** | 20+ | loyihada bor |
| `ANDROID_HOME` | env | masalan `C:\Users\<user>\AppData\Local\Android\Sdk` |

Tekshirish:

```powershell
java -version
echo $env:ANDROID_HOME
```

### 2.2. Bir buyruq bilan yig'ish

```powershell
# Eng oson yo'l: APK ichidagi UI sayt serveridan yuklanadi (backend o'zgarmaydi)
.\scripts\mobile\build-apk.ps1 -ServerUrl "https://edupro.uz"

# Yoki offline rejim: UI APK ichida, API tashqarida
.\scripts\mobile\build-apk.ps1 -ApiUrl "https://edupro.uz"
```

Skript nima qiladi:

1. `@capacitor/core`, `@capacitor/android`, `@capacitor/cli` o'rnatadi.
2. Frontend'ni build qiladi (`PORT=5000 BASE_PATH=/`).
3. `npx cap add android` (birinchi marta) → `npx cap sync`.
4. Gradle orqali APK yig'adi.
5. APK'ni `public/downloads/edupro.apk` ga ko'chiradi — shundan keyin saytdagi
   **"APK yuklab olish"** tugmasi avtomatik paydo bo'ladi.

Natija:

```
lib/artifacts/lms/android/app/build/outputs/apk/debug/app-debug.apk
lib/artifacts/lms/public/downloads/edupro.apk   ← saytdan tarqatiladigan fayl
```

> **Muhim:** APK'ni yangilagandan keyin saytni qayta build qiling, aks holda
> `dist/public/downloads/edupro.apk` eski fayl bo'lib qoladi:
>
> ```powershell
> $env:PORT="5000"; $env:BASE_PATH="/"; pnpm --filter @workspace/lms build
> ```

### 2.3. Bulutda yig'ish (GitHub Actions) - kompyuterga hech narsa o'rnatmasdan

JDK/Android SDK o'rnatishni xohlamasangiz, APK'ni GitHub serverlarida yig'ish mumkin.
Repo'da `.github/workflows/android-apk.yml` tayyor turibdi.

1. Repo → **Actions** → **Android APK** → **Run workflow**.
2. `server_url` maydoniga sayt manzilini yozing (masalan `https://edupro.uz`).
   Bo'sh qoldirsangiz, APK UI'ni ichidan yuklaydi (offline rejim, `-ApiUrl` kerak bo'ladi).
3. `publish` yoqilgan bo'lsa, APK avtomatik `lib/artifacts/lms/public/downloads/edupro.apk`
   ga commit qilinadi - saytdagi **"APK yuklab olish"** tugmasi o'z-o'zidan paydo bo'ladi.
4. Build tugagach APK **Artifacts → edupro-apk** bo'limidan ham yuklab olinadi.

> CI **debug** APK yig'adi: telefonga o'rnatish uchun to'liq yaroqli, lekin Play Market
> uni qabul qilmaydi. Play Market uchun 2.5 bo'limidagi release (AAB) kerak.

### 2.4. APK'ni telefonga o'rnatish

1. `app-debug.apk` ni telefonga ko'chiring (USB, Telegram, Google Drive).
2. Faylni oching → "Noma'lum manbalardan o'rnatish"ga ruxsat bering.
3. O'rnatiladi va bosh ekranda **EduPro** ikonkasi paydo bo'ladi.

### 2.5. Play Store uchun (release)

Play Market'ga **AAB** fayl kerak, imzolangan bo'lishi shart:

```powershell
# 1) Imzo kaliti (bir marta, saqlab qo'ying!)
keytool -genkey -v -keystore edupro.keystore -alias edupro `
        -keyalg RSA -keysize 2048 -validity 10000

# 2) android/keystore.properties
#    storeFile=../../edupro.keystore
#    storePassword=***
#    keyAlias=edupro
#    keyPassword=***

# 3) app/build.gradle ga signingConfigs qo'shiladi (Capacitor hujjati bo'yicha)

# 4) AAB yig'ish
cd lib\artifacts\lms\android
.\gradlew bundleRelease
# → app\build\outputs\bundle\release\app-release.aab
```

Play Console uchun yana kerak bo'ladi: ilova tavsifi, skrinshotlar, maxfiylik
siyosati (privacy policy) sahifasi, ma'lumotlar xavfsizligi deklaratsiyasi.

---

## 3. Ikki rejim: qaysi birini tanlash?

### A) `server.url` (tavsiya, eng oson)

```json
{
  "server": { "url": "https://edupro.uz", "androidScheme": "https" }
}
```

- ✅ Backend'ga **hech qanday** o'zgartirish kerak emas (cookie/CORS muammosi yo'q).
- ✅ Sayt yangilanishi APK'ni qayta yig'masdan darhol yetib boradi.
- ❌ Internet bo'lmasa ochilmaydi.
- ❌ Play Store bunday ilovalarni "web wrapper" deb baholaydi.

### B) UI APK ichida (offline)

- ✅ Tez ishlaydi, qobiq offline ochiladi.
- ❌ `fetch("/api/...")` ishlamaydi → `VITE_API_URL` va kod o'zgarishi kerak.
- ❌ Cross-origin cookie uchun backend'da `SameSite=None; Secure` va
  `CORS_ALLOWED_ORIGINS` sozlanishi shart. HTTPS majburiy.

### B rejimi uchun kod o'zgarishlari

**1)** `lib/artifacts/lms/src/main.tsx`:

```ts
import { setBaseUrl } from "@workspace/api-client-react";

const apiUrl = import.meta.env.VITE_API_URL;
if (apiUrl) setBaseUrl(apiUrl);
```

**2)** `lib/artifacts/lms/src/lib/student-api.ts` — `/api` prefiksini bazaviy
manzil bilan almashtirish:

```ts
const API_BASE = import.meta.env.VITE_API_URL ?? "";
const res = await fetch(`${API_BASE}/api${path}`, { credentials: "include", ... });
```

**3)** `api-server/api/utils.py` — cookie:

```python
samesite="None",
secure=True,
```

**4)** `api-server/edupro/settings.py`:

```python
CORS_ALLOW_ALL_ORIGINS = False
CORS_ALLOWED_ORIGINS = ["https://localhost", "capacitor://localhost", "https://edupro.uz"]
CSRF_TRUSTED_ORIGINS = CORS_ALLOWED_ORIGINS
```

---

## 4. Mobil moslashuv (responsive) — nima qilindi

| Soha | O'zgarish |
|---|---|
| Meta | `viewport-fit=cover`, `theme-color`, PWA teglari |
| Global CSS | safe-area, gorizontal overflow, iOS input zoom, reduced-motion |
| Sidebar | mobil rejimda `Sheet` (allaqachon bor edi) + safe-area |
| Header | notch ostidan boshlanishi, ixcham padding |
| Dialog | telefonda to'liq ekran (`100dvh`) |
| Jadval | gorizontal scroll + sarlavhalar `nowrap` |
| Sahifa sarlavhalari | telefonda kichraytirilgan (`24px`) |

Qo'shimcha tekshirish kerak bo'lgan sahifalar: `pages/admin/*` (keng jadvallar),
`pages/student/lesson.tsx` (test topshirish), `pages/teacher/group-chat.tsx`.

---

## 5. Tez-tez uchraydigan xatolar

| Xato | Sabab / yechim |
|---|---|
| `PORT environment variable is required` | Build oldidan `$env:PORT="5000"; $env:BASE_PATH="/"` qo'ying |
| `SDK location not found` | `ANDROID_HOME` noto'g'ri; `local.properties` ga `sdk.dir=...` yozing |
| `Unsupported class file major version` | JDK 21 o'rnating, `JAVA_HOME` ni tekshiring |
| O'rnatish tugmasi chiqmaydi | Sayt HTTPS'da emas yoki manifest xato — DevTools → Application |
| APK'ni o'rnatib bo'lmaydi | Imzosiz release APK; `app-debug.apk` yoki imzolangan release ishlating |
| APK ochiladi, lekin ma'lumot yo'q | `/api` chaqiruvlari manzili noto'g'ri (B rejimi) |
