@echo off
cd /d "%~dp0\.."
echo Este comando cria uma conta de demonstracao com 15 registos ficticios.
docker compose exec api node dist/demo.js
pause
