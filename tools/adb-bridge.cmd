@echo off
chcp 65001 >nul
title IDATA TOOLS - ADB bridge
cd /d "%~dp0"
set "PATH=%~dp0;%PATH%"
where node >nul 2>nul
if errorlevel 1 goto nonode
node adb-bridge.mjs
rem 3 = it is already open in another window: this one is not needed
if %errorlevel%==3 exit
echo.
pause
exit /b
:nonode
echo Node.js was not found. Install it from https://nodejs.org then open this file again.
pause
