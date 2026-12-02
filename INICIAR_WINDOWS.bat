@echo off
setlocal
cd /d "%~dp0"
echo =============================================================
echo   CUIDAR DE QUEM CUIDA - INICIAR APLICACAO FINAL
 echo =============================================================
where docker >nul 2>&1
if errorlevel 1 (
  echo.
  echo ERRO: Docker Desktop nao encontrado.
  echo Instale Docker Desktop em https://www.docker.com/products/docker-desktop/
  pause
  exit /b 1
)
if not exist .env (
  powershell.exe -NoProfile -ExecutionPolicy Bypass -File "scripts\CONFIGURAR_WINDOWS.ps1"
  if errorlevel 1 ( echo Erro na configuracao. & pause & exit /b 1 )
)
echo.
echo A construir e iniciar os servicos...
docker compose up --build -d
if errorlevel 1 (
  echo.
  echo Nao foi possivel iniciar. Confirme que o Docker Desktop esta aberto.
  pause
  exit /b 1
)
echo.
echo A aplicacao sera apresentada em http://localhost:8080
echo Se ainda nao abrir, aguarde que as imagens terminem de iniciar.
start "" "http://localhost:8080"
echo.
echo Para parar os servicos use PARAR_WINDOWS.bat
pause
