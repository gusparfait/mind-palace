@echo off
title Mind Palace Server
color 0A
echo.
echo  ================================
echo   Mind Palace - Starting server
echo  ================================
echo.
cd /d "%~dp0"
node server.js
pause
