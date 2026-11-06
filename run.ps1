# EduPro LMS — Windows uchun ishga tushirish skripti.
# run.sh ni Git Bash orqali chaqiradi, chunki PowerShell'da `bash` PATH'da bo'lmasligi mumkin.
#
# Ishlatish (PowerShell):
#   .\run.ps1                # frontend build + serverni :5000 da ishga tushirish
#   .\run.ps1 --no-build     # build qilmasdan, mavjud dist bilan ishga tushirish
#   .\run.ps1 --push-db      # baza sxemasini ham qo'llash (ehtiyotkorlik bilan)
#
# Agar skript bajarilmasa:
#   powershell -ExecutionPolicy Bypass -File .\run.ps1 --no-build

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $MyInvocation.MyCommand.Path

$candidates = @(
    "C:\Program Files\Git\bin\bash.exe",
    "C:\Program Files (x86)\Git\bin\bash.exe",
    (Join-Path $env:LOCALAPPDATA "Programs\Git\bin\bash.exe")
)

$bashPath = $candidates | Where-Object { Test-Path $_ } | Select-Object -First 1

if (-not $bashPath) {
    $cmd = Get-Command bash -ErrorAction SilentlyContinue
    if ($cmd) { $bashPath = $cmd.Source }
}

if (-not $bashPath) {
    Write-Host "Xato: Git Bash topilmadi." -ForegroundColor Red
    Write-Host "Git for Windows o'rnating: https://git-scm.com/download/win"
    exit 1
}

# Windows yo'lini Git Bash formatiga o'giramiz: D:\Edupro -> /d/Edupro
$bashRoot = "/" + ($root -replace "\\", "/" -replace "^([A-Za-z]):", '$1').ToLower()

$argLine = ($args | ForEach-Object { if ($_ -match "\s") { "'$_'" } else { $_ } }) -join " "

Write-Host "Git Bash: $bashPath"
Write-Host "Loyiha:   $bashRoot"
Write-Host ""

& $bashPath -lc "cd '$bashRoot' && bash run.sh $argLine"
exit $LASTEXITCODE
