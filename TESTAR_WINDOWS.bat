@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Instala Node.js 22 para executar os testes locais sem Docker.
  pause
  exit /b 1
)
node --test "backend\tests\domain.test.mjs"
if errorlevel 1 (echo Existem testes que falharam.) else (echo Testes do dominio concluidos.)
pause
