@echo off
title Hurghada Sea Tours - WhatsApp QR Sales Bot
color 0B
cd /d "%~dp0"
set "PATH=C:\Program Files\nodejs;%PATH%"

echo ============================================================
echo   Hurghada Sea Tours - WhatsApp Sales Agent (QR Mode)
echo ============================================================
echo.

where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    color 0E
    echo [!] Node.js is not installed on this computer.
    echo [i] Installing Node.js LTS automatically via winget...
    winget install OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
    echo.
    echo [!] Please close this window and double-click start-whatsapp-bot.bat again after Node.js finishes installing.
    pause
    exit /b 1
)

if not exist "node_modules" (
    echo [i] Installing required WhatsApp packages (first time only)...
    call npm.cmd install
    echo.
)

echo [i] Starting WhatsApp Sales Bot...
node index.js
pause
