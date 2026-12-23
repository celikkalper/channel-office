@echo off
title Framecrew
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js not found. Install the LTS version from https://nodejs.org / Node.js bulunamadi, https://nodejs.org adresinden LTS surumunu kurun. & pause & exit /b 1)
node scripts\ensure-office.mjs --open
if errorlevel 1 (pause & exit /b 1)
echo This window closes in a moment; the office keeps running. Use stop-office.cmd to close it.
echo Bu pencere birazdan kapanacak; ofis arka planda calisir. Kapatmak icin stop-office.cmd.
timeout /t 5 >nul
