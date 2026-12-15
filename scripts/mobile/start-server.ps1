# EduPro LMS serverini doimiy ishlatish skripti (Windows)
#
# Bu skript Django serverni ishga tushiradi va u to'xtab qolsa qayta ishga
# tushiradi. Windows Task Scheduler orqali kompyuter yoqilganda avtomatik
# ishga tushirish uchun install-autostart.ps1 dan foydalaning.
#
# Qo'lda ishga tushirish:
#   powershell -ExecutionPolicy Bypass -File .\scripts\mobile\start-server.ps1
#
# Log: logs\server.log

$ErrorActionPreference = "Continue"

$root = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path))
$api = Join-Path $root "lib\artifacts\api-server"
$python = Join-Path $api ".venv\Scripts\python.exe"
$logDir = Join-Path $root "logs"
$logFile = Join-Path $logDir "server.log"
$port = 5000

if (-not (Test-Path $python)) {
  Write-Host "XATO: Python virtualenv topilmadi: $python" -ForegroundColor Red
  Write-Host "Avval serverni bir marta ishga tushiring: .\run.ps1" -ForegroundColor Yellow
  exit 1
}

if (-not (Test-Path $logDir)) {
  New-Item -ItemType Directory -Path $logDir | Out-Null
}

function Write-Log($message) {
  $line = "[{0}] {1}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $message
  Add-Content -Path $logFile -Value $line -Encoding UTF8
  Write-Host $line
}

function Test-PortOpen {
  try {
    $client = New-Object System.Net.Sockets.TcpClient
    $iar = $client.BeginConnect("127.0.0.1", $port, $null, $null)
    $ok = $iar.AsyncWaitHandle.WaitOne(1000)
    if ($ok) { $client.EndConnect($iar) }
    $client.Close()
    return $ok
  } catch {
    return $false
  }
}

# Windows Firewall: telefonlar 5000-portga ulana olishi uchun (admin kerak).
try {
  $rule = Get-NetFirewallRule -DisplayName "EduPro LMS 5000" -ErrorAction SilentlyContinue
  if (-not $rule) {
    New-NetFirewallRule -DisplayName "EduPro LMS 5000" -Direction Inbound `
      -Protocol TCP -LocalPort $port -Action Allow -Profile Any -ErrorAction Stop | Out-Null
    Write-Log "Firewall qoidasi qo'shildi (TCP $port)"
  }
} catch {
  Write-Log "Firewall qoidasini qo'shib bo'lmadi (admin huquqi kerak bo'lishi mumkin)."
}

if (Test-PortOpen) {
  Write-Log "Server allaqachon $port portda ishlayapti. Qayta ishga tushirish shart emas."
  exit 0
}

$env:PORT = "$port"
$env:BASE_PATH = "/"
$env:NODE_ENV = "production"

Write-Log "EduPro server ishga tushirilmoqda (port $port)..."

while ($true) {
  Push-Location $api
  try {
    Write-Log "Django ishga tushdi: $(Get-Date -Format 'HH:mm:ss')"
    & $python manage.py runserver "0.0.0.0:$port" --noreload 2>&1 |
      ForEach-Object { Add-Content -Path $logFile -Value $_ -Encoding UTF8 }
  } catch {
    Write-Log "Server xatosi: $($_.Exception.Message)"
  } finally {
    Pop-Location
  }
  Write-Log "Server to'xtadi. 5 soniyadan keyin qayta ishga tushiriladi..."
  Start-Sleep -Seconds 5
}
