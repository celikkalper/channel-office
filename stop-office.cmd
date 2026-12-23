@echo off
title Framecrew
cd /d "%~dp0"
node scripts\stop-office.mjs --force
timeout /t 3 >nul
