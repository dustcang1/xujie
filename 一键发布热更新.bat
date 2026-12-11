@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 正在生成最新 manifest.json 并推送到 GitCode...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0generate_manifest.ps1" -Push
echo.
pause
