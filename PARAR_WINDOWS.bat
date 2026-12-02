@echo off
cd /d "%~dp0"
docker compose down
if errorlevel 1 (echo Erro ao parar. Confirma que Docker Desktop esta aberto.)
pause
