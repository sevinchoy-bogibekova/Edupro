# Android APK yig'ish (Windows / PowerShell)
#
# Ishlatish:
#   .\scripts\mobile\build-apk.ps1                      # debug APK (o'rnatish uchun)
#   .\scripts\mobile\build-apk.ps1 -Mode release         # release APK (imzo kerak)
#   .\scripts\mobile\build-apk.ps1 -ServerUrl "https://edupro.uz"
#
# Natija:
#   lib\artifacts\lms\android\app\build\outputs\apk\debug\app-debug.apk
#   lib\artifacts\lms\public\downloads\edupro.apk   (saytdan yuklab olish uchun)
#
# Talablar (bir marta o'rnatiladi):
#   1) JDK 21        https://adoptium.net
#   2) Android Studio + SDK 35 (Platform-Tools, Build-Tools)
#      ANDROID_HOME muhit o'zgaruvchisi o'rnatilgan bo'lishi kerak.
#   3) Node 20+ va pnpm

param(
  [ValidateSet("debug", "release")]
  [string]$Mode = "debug",

  # Sayt manzili. Berilsa APK ichidagi UI shu serverdan yuklanadi
  # (backend'ga hech qanday o'zgartirish kerak emas — eng oson yo'l).
  [string]$ServerUrl = "",

  # UI APK ichida bo'lib, faqat API tashqarida bo'lsa — API manzili.
  [string]$ApiUrl = "",

  [switch]$SkipInstall
)

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path))
$lms = Join-Path $root "lib\artifacts\lms"

# Server manzili berilmasa — shu kompyuterning Wi-Fi IP'sini avtomatik aniqlaymiz.
# Shu bilan bir xil Wi-Fi'dagi telefon APK orqali ishlaydigan serverni topadi.
if (-not $ServerUrl -and -not $ApiUrl) {
  $lanIp = (Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object { $_.IPAddress -match '^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)' } |
    Select-Object -First 1).IPAddress
  if ($lanIp) {
    $ServerUrl = "http://${lanIp}:5000"
    Write-Host "==> Server manzili avtomatik aniqlandi: $ServerUrl" -ForegroundColor Cyan
  } else {
    Write-Host "Ogohlantirish: LAN IP topilmadi. COM port/ServerUrl ni qo'lda bering." -ForegroundColor Yellow
  }
}

function Fail($message, $hint) {
  Write-Host ""
  Write-Host "XATO: $message" -ForegroundColor Red
  if ($hint) { Write-Host "      $hint" -ForegroundColor Yellow }
  exit 1
}

Write-Host "==> Muhit tekshirilmoqda" -ForegroundColor Cyan

# Loyiha ichidagi lokal JDK/SDK bo'lsa — avtomatik ishlatamiz
$localJdk = Join-Path $root ".tools\jdk21"
if (-not $env:JAVA_HOME -and (Test-Path (Join-Path $localJdk "bin\java.exe"))) {
  $env:JAVA_HOME = $localJdk
  $env:Path = "$localJdk\bin;$env:Path"
}
$localSdk = Join-Path $root ".tools\android-sdk"
if (-not $env:ANDROID_HOME -and -not $env:ANDROID_SDK_ROOT -and (Test-Path $localSdk)) {
  $env:ANDROID_HOME = $localSdk
  $env:ANDROID_SDK_ROOT = $localSdk
  $env:Path = "$localSdk\platform-tools;$env:Path"
}

$java = Get-Command java -ErrorAction SilentlyContinue
if (-not $java) {
  Fail "Java topilmadi." "JDK 21 o'rnating: https://adoptium.net (keyin terminalni qayta oching)"
}

$javaVersion = (& java -version 2>&1 | Out-String)
if ($javaVersion -notmatch '"1[7-9]|"2[0-9]') {
  Write-Host "Ogohlantirish: JDK 21 tavsiya etiladi. Hozirgi:" -ForegroundColor Yellow
  Write-Host $javaVersion
}

$sdk = $env:ANDROID_HOME
if (-not $sdk) { $sdk = $env:ANDROID_SDK_ROOT }
if (-not $sdk -and (Test-Path "$env:LOCALAPPDATA\Android\Sdk")) {
  $sdk = "$env:LOCALAPPDATA\Android\Sdk"
  $env:ANDROID_HOME = $sdk
}
if (-not $sdk -or -not (Test-Path $sdk)) {
  Fail "Android SDK topilmadi." "Android Studio o'rnating va ANDROID_HOME ni sozlang: $env:LOCALAPPDATA\Android\Sdk"
}
Write-Host "    Java:    $($java.Source)"
Write-Host "    SDK:     $sdk"

Set-Location $lms

# ── 1. Capacitor paketlari ───────────────────────────────────────────────────
if (-not $SkipInstall) {
  $hasCap = Test-Path (Join-Path $lms "node_modules\@capacitor\core\package.json")
  if (-not $hasCap) {
    Write-Host "==> Capacitor o'rnatilmoqda" -ForegroundColor Cyan
    & pnpm add "@capacitor/core@^7" "@capacitor/android@^7"
    if ($LASTEXITCODE -ne 0) { Fail "pnpm add bajarilmadi." "Internet aloqasini tekshiring." }
    & pnpm add -D "@capacitor/cli@^7" "@capacitor/assets@^3"
    if ($LASTEXITCODE -ne 0) { Fail "pnpm add -D bajarilmadi." "Internet aloqasini tekshiring." }
  }
}

# ── 2. Frontend build ────────────────────────────────────────────────────────
Write-Host "==> Frontend build qilinmoqda" -ForegroundColor Cyan
$env:PORT = "5000"
$env:BASE_PATH = "/"
$env:NODE_ENV = "production"
if ($ApiUrl) { $env:VITE_API_URL = $ApiUrl.TrimEnd("/") }

& pnpm build
if ($LASTEXITCODE -ne 0) { Fail "Frontend build xato bilan tugadi." }

# ── 3. capacitor.config.json (server rejimi) ─────────────────────────────────
$configPath = Join-Path $lms "capacitor.config.json"
$config = Get-Content $configPath -Raw | ConvertFrom-Json
if ($ServerUrl) {
  $isHttp = $ServerUrl.Trim().ToLower().StartsWith("http://")
  $config | Add-Member -NotePropertyName server -NotePropertyValue ([pscustomobject]@{
      url                 = $ServerUrl.TrimEnd("/")
      androidScheme       = "https"
      cleartext           = $isHttp
      errorPath           = "offline.html"
      allowNavigation     = @()
    }) -Force
  Write-Host "==> Rejim: serverdan yuklash ($ServerUrl)" -ForegroundColor Cyan
} else {
  if ($config.PSObject.Properties.Name -contains "server") {
    $config.PSObject.Properties.Remove("server")
  }
  if (-not $ApiUrl) {
    Write-Host "Ogohlantirish: -ApiUrl berilmadi. APK ichidagi ilova /api ga murojaat qiladi" -ForegroundColor Yellow
    Write-Host "                va u ishlamaydi. Variantlar:" -ForegroundColor Yellow
    Write-Host "                  -ServerUrl https://domen.uz   (tavsiya)" -ForegroundColor Yellow
    Write-Host "                  -ApiUrl https://api.domen.uz  (backend CORS/cookie sozlangan bo'lishi kerak)" -ForegroundColor Yellow
  }
  Write-Host "==> Rejim: UI APK ichida (offline)" -ForegroundColor Cyan
}
$config | ConvertTo-Json -Depth 10 | ForEach-Object { [System.IO.File]::WriteAllText($configPath, $_) }

# ── 4. Android loyihasi ─────────────────────────────────────────────────────
$androidDir = Join-Path $lms "android"
if (-not (Test-Path $androidDir)) {
  Write-Host "==> Android platformasi qo'shilmoqda" -ForegroundColor Cyan
  & npx cap add android
  if ($LASTEXITCODE -ne 0) { Fail "npx cap add android bajarilmadi." }
}

$iconPath = Join-Path $lms "android\app\src\main\res\mipmap-xxxhdpi\ic_launcher.png"
if (-not (Test-Path $iconPath)) {
  Write-Host "==> Ikonka va splash generatsiya qilinmoqda" -ForegroundColor Cyan
  & npx "@capacitor/assets" generate --android 2>$null
} else {
  Write-Host "==> Ikonkalar mavjud (kunduzgi/tungi) — qayta generatsiya o'tkazib yuborildi" -ForegroundColor DarkGray
}

Write-Host "==> Capacitor sync" -ForegroundColor Cyan
& npx cap sync android
if ($LASTEXITCODE -ne 0) { Fail "npx cap sync bajarilmadi." }

# HTTP (cleartext) ruxsatini manifestga yozamiz — Android 9+ buni talab qiladi
$manifestPath = Join-Path $lms "android\app\src\main\AndroidManifest.xml"
if ($ServerUrl -and $ServerUrl.Trim().ToLower().StartsWith("http://") -and (Test-Path $manifestPath)) {
  $manifestText = Get-Content $manifestPath -Raw
  if ($manifestText -notmatch "usesCleartextTraffic") {
    $manifestText = $manifestText -replace "(<application\s)", "`$1`r`n        android:usesCleartextTraffic=`"true`""
    [System.IO.File]::WriteAllText($manifestPath, $manifestText)
    Write-Host "    usesCleartextTraffic=true qo'shildi" -ForegroundColor DarkGray
  }
}

# ── 5. Gradle ───────────────────────────────────────────────────────────────
$task = if ($Mode -eq "release") { "assembleRelease" } else { "assembleDebug" }
Write-Host "==> Gradle: $task" -ForegroundColor Cyan

Set-Location (Join-Path $lms "android")
if ($IsWindows -or $env:OS -eq "Windows_NT") {
  & ".\gradlew.bat" $task
} else {
  & "./gradlew" $task
}
if ($LASTEXITCODE -ne 0) {
  Set-Location $root
  Fail "Gradle build xato bilan tugadi." "Birinchi marta 'npx cap open android' orqali Android Studio'da ochib ko'ring."
}

# ── 6. APK'ni saytga joylash ────────────────────────────────────────────────
$apkDir = if ($Mode -eq "release") { "app\build\outputs\apk\release" } else { "app\build\outputs\apk\debug" }
$apk = Get-ChildItem $apkDir -Filter "*.apk" | Sort-Object LastWriteTime -Descending | Select-Object -First 1
if (-not $apk) { Set-Location $root; Fail "APK topilmadi: $apkDir" }

$target = Join-Path $lms "public\downloads\edupro.apk"
Copy-Item $apk.FullName $target -Force

# Sayt (dist) va foydalanuvchi uchun nusxalar
$distTarget = Join-Path $lms "dist\public\downloads\edupro.apk"
if (Test-Path (Split-Path $distTarget -Parent)) { Copy-Item $apk.FullName $distTarget -Force }
$userApk = Join-Path $env:USERPROFILE "Downloads\EduPro.apk"
Copy-Item $apk.FullName $userApk -Force

Set-Location $root
Write-Host ""
Write-Host "TAYYOR!" -ForegroundColor Green
Write-Host "  APK:  $($apk.FullName)"
Write-Host "  Sayt: $target"
Write-Host "  Nusxa: $userApk"
Write-Host ""
if ($ServerUrl) {
  Write-Host "MUHIM: APK $ServerUrl manzilidan yuklaydi." -ForegroundColor Yellow
  Write-Host "  - Telefon va kompyuter bir xil Wi-Fi'da bo'lishi kerak" -ForegroundColor Yellow
  Write-Host "  - Serverni ishga tushiring: cd lib\artifacts\api-server; .\.venv\Scripts\python manage.py runserver 0.0.0.0:5000" -ForegroundColor Yellow
  Write-Host "  - IP o'zgarsa, skriptni qayta ishga tushiring (IP avtomatik aniqlanadi)" -ForegroundColor Yellow
}
