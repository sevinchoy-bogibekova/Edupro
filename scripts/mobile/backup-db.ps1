# EduPro bazasidan zaxira nusxa oladi.
#
# Qo'lda ishga tushirish:
#   powershell -ExecutionPolicy Bypass -File .\scripts\mobile\backup-db.ps1
#
# Har kuni avtomatik ishlatish uchun:
#   powershell -ExecutionPolicy Bypass -File .\scripts\mobile\install-backup-task.ps1

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path))
$api = Join-Path $root "lib\artifacts\api-server"
$python = Join-Path $api ".venv\Scripts\python.exe"

if (-not (Test-Path $python)) {
  Write-Host "XATO: Python virtualenv topilmadi: $python" -ForegroundColor Red
  exit 1
}

Push-Location $api
try {
  & $python manage.py backup_db
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
} finally {
  Pop-Location
}
