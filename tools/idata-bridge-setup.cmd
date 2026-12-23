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
  $dir = Join-Path $env:LOCALAPPDATA 'iData-Bridge'
  # the plain installer (any member) on the main computer = an update: it stays the main computer with the token it has
  $tf = Join-Path $dir 'adb-bridge.token'
  if ($TOKEN -eq 'none' -and (Test-Path $tf)) { $TOKEN = [IO.File]::ReadAllText($tf).Trim() }
  $second = $TOKEN -eq 'none'      # gives orders only: no history, no adb
  if ((-not $second -and $TOKEN.Length -lt 24) -or $MJS.Length -lt 100) { throw 'ไฟล์นี้ไม่สมบูรณ์ ให้โหลดใหม่จากเมนู ตั้งค่า' }
  if (-not [Environment]::Is64BitOperatingSystem) { throw 'ต้องใช้ Windows 64 บิต' }
  Write-Host "ติดตั้งตัวกลาง iData ไว้ที่ $dir"
  [void][IO.Directory]::CreateDirectory($dir)

  # an update: stop only our own bridge (the node.exe in this folder)
  $node = Join-Path $dir 'node.exe'
  Get-Process -Name node -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $node } | Stop-Process -Force -ErrorAction SilentlyContinue
  Start-Sleep -Milliseconds 700
  while ($true) {
    $c = New-Object Net.Sockets.TcpClient; $busy = $false
    try { $c.Connect('127.0.0.1', 15037); $busy = $true } catch { } finally { $c.Close() }
    if (-not $busy) { break }
    [void](Read-Host 'ตัวกลางเก่ายังเปิดอยู่ · ปิดหน้าต่างนั้นก่อน แล้วกด Enter / Close the old bridge window, then press Enter')
  }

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
  if (-not $second) { [IO.File]::WriteAllText($tf, $TOKEN) }

  $run = Join-Path $dir 'adb-bridge.cmd'
  # Windows writes a shortcut through the old character set: a desktop folder named in Thai or Chinese cannot be written to directly.
  # So it is made in our own folder and moved. If that fails too, a small .cmd does the same; an icon never stops the setup
  function Add-Link($folder) {
    $to = [Environment]::GetFolderPath($folder)
    try {
      $l = Join-Path $dir 'iData Bridge.lnk'
      $s = (New-Object -ComObject WScript.Shell).CreateShortcut($l)
      $s.TargetPath = $run; $s.WorkingDirectory = $dir; $s.Save()
      Move-Item -Force -LiteralPath $l -Destination (Join-Path $to 'iData Bridge.lnk')
    } catch {
      try { [IO.File]::WriteAllText((Join-Path $to 'iData Bridge.cmd'), "@start `"iData Bridge`" /min `"%LOCALAPPDATA%\iData-Bridge\adb-bridge.cmd`"`r`n") }
      catch { Write-Host "วางไอคอนไม่ได้ (ไม่มีผลกับการใช้งาน) · เปิดตัวกลางจากหน้าไร้สายในเว็บแทน" }
    }
  }
  Add-Link 'Desktop'
  # lets the web page open the bridge (idata-bridge://). The command is fixed: nothing from the link is passed on
  try {
    $k = 'HKCU:\Software\Classes\idata-bridge'
    [void](New-Item -Path "$k\shell\open\command" -Force)
    Set-ItemProperty -Path $k -Name '(default)' -Value 'URL:iData Bridge'
    Set-ItemProperty -Path $k -Name 'URL Protocol' -Value ''
    Set-ItemProperty -Path "$k\shell\open\command" -Name '(default)' -Value ('"' + $env:ComSpec + '" /c start "iData Bridge" /min "' + $run + '"')
  } catch { Write-Host 'เว็บจะเปิดตัวกลางให้เองไม่ได้ (คอมนี้ห้ามไว้) · เปิดจากไอคอน iData Bridge แทน' }
  Write-Host ''
  $a = 'n'; if (-not $second) { $a = Read-Host 'ให้เปิดตัวกลางเองทุกครั้งที่เข้า Windows ไหม (แนะนำ y ทั้งคอมหลักและคอมสำรอง) / Start with Windows? y/n' }
  if ($a -match '^\s*[yY]') { Add-Link 'Startup' }
  else { try { foreach ($x in 'lnk', 'cmd') { [IO.File]::Delete((Join-Path ([Environment]::GetFolderPath('Startup')) "iData Bridge.$x")) } } catch { } }

  Start-Process -FilePath $run -WorkingDirectory $dir -WindowStyle Minimized
  Write-Host ''
  Write-Host 'DONE · เสร็จแล้ว! ตัวกลางเปิดอยู่ที่แถบล่างของจอ ให้เปิดค้างไว้ แล้วกลับไปที่เว็บ' -ForegroundColor Green
  Write-Host 'ครั้งต่อไป เข้าหน้าไร้สายในเว็บ แล้วเว็บจะเปิดให้ หรือเปิดจากไอคอน iData Bridge บนหน้าจอ'
  if ($second) { Write-Host 'ลบไฟล์ติดตั้งนี้ได้เลย' } else { Write-Host 'เปิดเว็บ IDATA TOOLS ที่คอมนี้แล้วล็อกอิน 1 ครั้ง / Log in to the web page on this PC once'; Write-Host 'ลบไฟล์ติดตั้งนี้ได้เลย (มีรหัสลับอยู่ข้างใน ห้ามส่งต่อ)' }
} catch {
  Write-Host ''
  Write-Host "FAILED · ติดตั้งไม่สำเร็จ: $($_.Exception.Message)" -ForegroundColor Red
  Write-Host 'ถ่ายรูปหน้าต่างนี้ส่งมาได้เลย'
}
