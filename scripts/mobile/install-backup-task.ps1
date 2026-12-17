# EduPro bazasining kunlik avtomatik zaxira vazifasini Windows Task Scheduler'ga qo'shadi.
#
# O'rnatish (admin huquqi shart emas, joriy foydalanuvchi uchun):
#   powershell -ExecutionPolicy Bypass -File .\scripts\mobile\install-backup-task.ps1
#
# Vaqtni o'zgartirish (masalan, 02:30):
#   powershell -ExecutionPolicy Bypass -File .\scripts\mobile\install-backup-task.ps1 -Time "02:30"
#
# O'chirish:
#   powershell -ExecutionPolicy Bypass -File .\scripts\mobile\install-backup-task.ps1 -Remove
#
# Vazifa to'g'ridan-to'g'ri Python orqali `manage.py backup_db` ni ishga tushiradi
# (PowerShell oynasi ochilmaydi). Natija: backups\edupro-*.dump, log: logs\backup.log

param(
  [string]$Time = "03:00",
  [switch]$Remove
)

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path))
$api = Join-Path $root "lib\artifacts\api-server"
$python = Join-Path $api ".venv\Scripts\python.exe"
$manage = Join-Path $api "manage.py"
$taskName = "EduPro LMS Backup"

if ($Remove) {
  $existing = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
  if ($existing) {
    Unregister-ScheduledTask -TaskName $taskName -Confirm:$false
    Write-Host "Zaxira vazifasi o'chirildi: $taskName" -ForegroundColor Green
  } else {
    Write-Host "Zaxira vazifasi topilmadi: $taskName"
  }
  exit 0
}

if (-not (Test-Path $python)) {
  Write-Host "XATO: Python virtualenv topilmadi: $python" -ForegroundColor Red
  exit 1
}

$action = New-ScheduledTaskAction -Execute $python `
  -Argument "`"$manage`" backup_db" `
  -WorkingDirectory $api
$trigger = New-ScheduledTaskTrigger -Daily -At $Time
$settings = New-ScheduledTaskSettingsSet `
  -StartWhenAvailable `
  -AllowStartIfOnBatteries `
  -DontStopIfGoingOnBatteries `
  -ExecutionTimeLimit (New-TimeSpan -Minutes 30)

try {
  Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger `
    -Settings $settings -Description "EduPro bazasidan kunlik zaxira nusxa" -Force | Out-Null
} catch {
  # Admin huquqi bo'lmasa, schtasks orqali joriy foydalanuvchi uchun yaratamiz.
  $tr = "`"$python`" `"$manage`" backup_db"
  & schtasks.exe /Create /TN $taskName /SC DAILY /ST $Time /TR $tr /F | Out-Null
  if ($LASTEXITCODE -ne 0) {
    Write-Host "XATO: vazifani yaratib bo'lmadi: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
  }
}

Write-Host "Kunlik zaxira vazifasi qo'shildi: $taskName (har kuni $Time)" -ForegroundColor Green
Write-Host "Zaxiralar papkasi: $root\backups"
Write-Host "Log: $root\logs\backup.log"
Write-Host "Tekshirish: Get-ScheduledTask -TaskName `"$taskName`""
