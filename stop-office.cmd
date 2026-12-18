@echo off
title Channel Office
cd /d "%~dp0"
node scripts\stop-office.mjs
timeout /t 3 >nul
