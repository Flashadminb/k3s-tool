@echo off
chcp 65001 >nul
title IDATA TOOLS - ADB bridge
cd /d "%~dp0"
node adb-bridge.mjs
echo.
echo ถ้าขึ้นว่า node ไม่รู้จัก ให้ติดตั้ง Node.js (https://nodejs.org) ก่อน
pause
