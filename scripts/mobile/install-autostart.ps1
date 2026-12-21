# EduPro serverni Windows yoqilganda avtomatik ishga tushirish.
#
# Windows "Startup" papkasiga yashirin ishga tushirish yorlig'i qo'yiladi.
# Bu usul administrator huquqi talab qilmaydi va ishonchli ishlaydi.
#
# O'rnatish:
#   powershell -ExecutionPolicy Bypass -File .\scripts\mobile\install-autostart.ps1
#
# O'chirish:
#   powershell -ExecutionPolicy Bypass -File .\scripts\mobile\install-autostart.ps1 -Remove

param(
  [switch]$Remove
)

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path))
$vbs = Join-Path $root "scripts\mobile\start-server-hidden.vbs"
$taskName = "EduPro LMS Server"
$startup = [Environment]::GetFolderPath("Startup")
$lnkPath = Join-Path $startup "EduPro LMS Server.lnk"

# Avvalgi (Task Scheduler) usulidan qolgan vazifani tozalash.
$oldTask = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
if ($oldTask) {
  Unregister-ScheduledTask -TaskName $taskName -Confirm:$false -ErrorAction SilentlyContinue
  Write-Host "Eski rejalashtirilgan vazifa o'chirildi: $taskName" -ForegroundColor DarkGray
}

if ($Remove) {
  if (Test-Path $lnkPath) {
    Remove-Item $lnkPath -Force
    Write-Host "Avtostart o'chirildi: $lnkPath" -ForegroundColor Green
  } else {
    Write-Host "Avtostart topilmadi: $lnkPath" -ForegroundColor Yellow
  }
  exit 0
}

if (-not (Test-Path $vbs)) {
  Write-Host "XATO: start-server-hidden.vbs topilmadi: $vbs" -ForegroundColor Red
  exit 1
}

if (-not (Test-Path $startup)) {
  New-Item -ItemType Directory -Path $startup -Force | Out-Null
}

$ws = New-Object -ComObject WScript.Shell
$lnk = $ws.CreateShortcut($lnkPath)
$lnk.TargetPath = "wscript.exe"
$lnk.Arguments = '"' + $vbs + '"'
$lnk.WorkingDirectory = $root
$lnk.WindowStyle = 7
$lnk.Description = "EduPro LMS serverini avtomatik ishga tushirish"
$lnk.Save()

Write-Host "Avtostart o'rnatildi: $lnkPath" -ForegroundColor Green
Write-Host "Kompyuter yoqilib tizimga kirganda server avtomatik ishga tushadi." -ForegroundColor Green

# Serverni hoziroq ishga tushirish (agar hali ishlamayotgan bo'lsa).
$already = $false
try {
  $client = New-Object System.Net.Sockets.TcpClient
  $iar = $client.BeginConnect("127.0.0.1", 5000, $null, $null)
  $already = $iar.AsyncWaitHandle.WaitOne(1000)
  $client.Close()
} catch {
  $already = $false
}

if ($already) {
  Write-Host "Server allaqachon 5000 portda ishlayapti." -ForegroundColor Yellow
} else {
  Start-Process -FilePath "wscript.exe" -ArgumentList ('"' + $vbs + '"') -WindowStyle Hidden
  Start-Sleep -Seconds 5
  Write-Host "Server hozir ishga tushirildi." -ForegroundColor Green
}

$lanIp = (Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
  Where-Object { $_.IPAddress -match '^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)' } |
  Select-Object -First 1).IPAddress

if ($lanIp) {
  Write-Host ""
  Write-Host "Telefondagi ilovaga kiriting: http://${lanIp}:5000" -ForegroundColor Cyan
  Write-Host "(Wi-Fi IP o'zgarsa, manzilni ilova ichida yangilang - APK'ni qayta yig'ish shart emas.)" -ForegroundColor DarkGray
}
