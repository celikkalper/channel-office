@echo off
title Framecrew
cd /d "%~dp0"
rem One line on purpose: this file may be replaced while it runs.
node scripts\update.mjs & pause & exit /b
