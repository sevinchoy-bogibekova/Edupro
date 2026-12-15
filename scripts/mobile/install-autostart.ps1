# EduPro serverni Windows yoqilganda avtomatik ishga tushirish.
#
# O'rnatish (PowerShell, administrator sifatida tavsiya etiladi):
#   powershell -ExecutionPolicy Bypass -File .\scripts\mobile\install-autostart.ps1
#
# O'chirish:
#   powershell -ExecutionPolicy Bypass -File .\scripts\mobile\install-autostart.ps1 -Remove

param(
  [switch]$Remove
)

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path))
$startScript = Join-Path $root "scripts\mobile\start-server.ps1"
$taskName = "EduPro LMS Server"

if ($Remove) {
  $existing = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
  if ($existing) {
    Unregister-ScheduledTask -TaskName $taskName -Confirm:$false
    Write-Host "Vazifa o'chirildi: $taskName" -ForegroundColor Green
  } else {
    Write-Host "Vazifa topilmadi: $taskName" -ForegroundColor Yellow
  }
  exit 0
}

if (-not (Test-Path $startScript)) {
  Write-Host "XATO: start-server.ps1 topilmadi: $startScript" -ForegroundColor Red
  exit 1
}

$action = New-ScheduledTaskAction -Execute "powershell.exe" `
  -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$startScript`""

$trigger = New-ScheduledTaskTrigger -AtLogOn

$settings = New-ScheduledTaskSettingsSet `
  -AllowStartIfOnBatteries `
  -DontStopIfGoingOnBatteries `
  -StartWhenAvailable `
  -RestartCount 999 `
  -RestartInterval (New-TimeSpan -Minutes 1) `
  -ExecutionTimeLimit ([TimeSpan]::Zero)

try {
  $principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel Highest
  Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger `
    -Settings $settings -Principal $principal -Force | Out-Null
} catch {
  Write-Host "Administrator huquqisiz ro'yxatdan o'tkazilmoqda..." -ForegroundColor Yellow
  Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger `
    -Settings $settings -Force | Out-Null
}

Write-Host "Vazifa o'rnatildi: $taskName" -ForegroundColor Green
Write-Host "Kompyuter yoqilganda (login qilinganda) server avtomatik ishga tushadi." -ForegroundColor Green

try {
  Start-ScheduledTask -TaskName $taskName
  Start-Sleep -Seconds 3
  Write-Host "Server hozir ishga tushirildi." -ForegroundColor Green
} catch {
  Write-Host "Serverni hozir ishga tushirib bo'lmadi: $($_.Exception.Message)" -ForegroundColor Yellow
}

$lanIp = (Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
  Where-Object { $_.IPAddress -match '^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)' } |
  Select-Object -First 1).IPAddress

if ($lanIp) {
  Write-Host ""
  Write-Host "Telefondagi ilovaga kiriting: http://${lanIp}:5000" -ForegroundColor Cyan
  Write-Host "(Wi-Fi IP o'zgarsa, manzilni ilova ichida yangilang - APK'ni qayta yig'ish shart emas.)" -ForegroundColor DarkGray
}
