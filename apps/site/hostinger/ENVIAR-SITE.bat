@echo off
title Enviar site do Study Quest
if not exist "%~dp0enviar.ps1" (
  echo Extraia o ZIP inteiro antes: clique direito no ZIP, Extrair tudo.
  pause
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0enviar.ps1"
echo.
pause
