@echo off
title IDATA TOOLS - setup
set "IDT_SELF=%~f0"
powershell -NoProfile -Command "$t=[IO.File]::ReadAllText($env:IDT_SELF,[Text.Encoding]::UTF8); & ([ScriptBlock]::Create($t.Substring($t.IndexOf('#PS'+'#')+4)))"
echo.
pause
exit /b
#PS#
# One file sets up the always-on computer: Node.js + adb + the bridge in one folder of this user. No admin rights, nothing
# outside that folder except the shortcuts. No chcp 65001 here: Windows PowerShell then falls back to a font without Thai (shown as ????). The page (src/monitor.js) fills in the three values when it is downloaded.
$MJS = '__MJS__'; $CMD = '__CMD__'; $TOKEN = '__TOKEN__'
$ver = 'v22.24.0'; $NODESHA = 'f691be7921d1e32d13307f3ed4ef16958d2ea36b69586c5a51043cbd220ca825'
$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'
try {
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  if ([Net.WebRequest]::DefaultWebProxy) { [Net.WebRequest]::DefaultWebProxy.Credentials = [Net.CredentialCache]::DefaultCredentials }
  $second = $TOKEN -eq 'none'      # gives orders only: no history, no adb
  if ((-not $second -and $TOKEN.Length -lt 24) -or $MJS.Length -lt 100) { throw 'ไฟล์นี้ไม่สมบูรณ์ ให้โหลดใหม่จากหน้า Tracker > ประวัติเครื่อง' }
  if (-not [Environment]::Is64BitOperatingSystem) { throw 'ต้องใช้ Windows 64 บิต' }
  $dir = Join-Path $env:LOCALAPPDATA 'iData-Bridge'
  Write-Host "ติดตั้งตัวกลาง iData ไว้ที่ $dir"
  [void][IO.Directory]::CreateDirectory($dir)
  if ($second -and (Test-Path (Join-Path $dir 'adb-bridge.token'))) { throw 'คอมนี้ตั้งเป็นคอมหลักไว้แล้ว ให้ใช้ตัวติดตั้งของคอมหลัก (Tracker > ประวัติเครื่อง)' }

  while ($true) {
    $c = New-Object Net.Sockets.TcpClient; $busy = $false
    try { $c.Connect('127.0.0.1', 15037); $busy = $true } catch { } finally { $c.Close() }
    if (-not $busy) { break }
    [void](Read-Host 'ตัวกลางเก่ายังเปิดอยู่ · ปิดหน้าต่างนั้นก่อน แล้วกด Enter / Close the old bridge window, then press Enter')
  }

  $node = Join-Path $dir 'node.exe'
  if ((Test-Path $node) -and (Get-FileHash $node -Algorithm SHA256).Hash -eq $NODESHA) { Write-Host '[1/3] Node.js มีแล้ว' }
  else {
    Write-Host '[1/3] กำลังโหลด Node.js (ประมาณ 80 MB)...'
    $tmp = Join-Path $dir 'node.tmp'
    Invoke-WebRequest -UseBasicParsing "https://nodejs.org/dist/$ver/win-x64/node.exe" -OutFile $tmp
    if ((Get-FileHash $tmp -Algorithm SHA256).Hash -ne $NODESHA) { throw 'ไฟล์ Node.js ที่โหลดมาไม่ตรงกับต้นฉบับ ลองใหม่อีกครั้ง' }
    Move-Item -Force $tmp $node
  }

  $need = 'adb.exe', 'AdbWinApi.dll', 'AdbWinUsbApi.dll'
  if ($second) { Write-Host '[2/3] คอมรองไม่ต้องใช้ adb' }
  elseif (@($need | Where-Object { -not (Test-Path (Join-Path $dir $_)) }).Count -eq 0) { Write-Host '[2/3] adb มีแล้ว' }
  else {
    Write-Host '[2/3] กำลังโหลด adb จาก Google...'
    $zip = Join-Path $dir 'platform-tools.zip'
    Invoke-WebRequest -UseBasicParsing 'https://dl.google.com/android/repository/platform-tools-latest-windows.zip' -OutFile $zip
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $z = [IO.Compression.ZipFile]::OpenRead($zip)
    try { foreach ($n in $need) { [IO.Compression.ZipFileExtensions]::ExtractToFile($z.GetEntry("platform-tools/$n"), (Join-Path $dir $n), $true) } } finally { $z.Dispose() }
    [IO.File]::Delete($zip)
  }

  Write-Host '[3/3] วางตัวกลาง...'
  [IO.File]::WriteAllBytes((Join-Path $dir 'adb-bridge.mjs'), [Convert]::FromBase64String($MJS))
  [IO.File]::WriteAllBytes((Join-Path $dir 'adb-bridge.cmd'), [Convert]::FromBase64String($CMD))
  if (-not $second) { [IO.File]::WriteAllText((Join-Path $dir 'adb-bridge.token'), $TOKEN) }

  $run = Join-Path $dir 'adb-bridge.cmd'
  function Add-Link($folder) {
    $s = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path ([Environment]::GetFolderPath($folder)) 'iData Bridge.lnk'))
    $s.TargetPath = $run; $s.WorkingDirectory = $dir; $s.Save()
  }
  Add-Link 'Desktop'
  Write-Host ''
  $a = Read-Host 'ให้เปิดตัวกลางเองทุกครั้งที่เข้า Windows ไหม (คอมหลัก = y · คอมรอง = n) / Start with Windows? y/n'
  $auto = Join-Path ([Environment]::GetFolderPath('Startup')) 'iData Bridge.lnk'
  if ($a -match '^\s*[yY]') { Add-Link 'Startup' } elseif (Test-Path $auto) { [IO.File]::Delete($auto) }

  Start-Process -FilePath $run -WorkingDirectory $dir
  Write-Host ''
  Write-Host 'DONE · เสร็จแล้ว! หน้าต่างตัวกลางเปิดขึ้นมาแล้ว ให้เปิดค้างไว้' -ForegroundColor Green
  Write-Host 'ครั้งต่อไปเปิดจากไอคอน iData Bridge บนหน้าจอ'
  if ($second) { Write-Host 'ลบไฟล์ติดตั้งนี้ได้เลย' } else { Write-Host 'เปิดเว็บ IDATA TOOLS ที่คอมนี้แล้วล็อกอิน 1 ครั้ง / Log in to the web page on this PC once'; Write-Host 'ลบไฟล์ติดตั้งนี้ได้เลย (มีรหัสลับอยู่ข้างใน ห้ามส่งต่อ)' }
} catch {
  Write-Host ''
  Write-Host "FAILED · ติดตั้งไม่สำเร็จ: $($_.Exception.Message)" -ForegroundColor Red
  Write-Host 'ถ่ายรูปหน้าต่างนี้ส่งมาได้เลย'
}
