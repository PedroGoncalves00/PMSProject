@echo off
setlocal EnableExtensions
cd /d "%~dp0" || goto :falha
echo ===================================================
echo   CUIDAR DE QUEM CUIDA - INICIAR SEM DOCKER
echo ===================================================
echo.
where npm >nul 2>&1
if errorlevel 1 (
  echo ERRO: npm nao encontrado. Instala Node.js 22 ou superior.
  pause
  exit /b 1
)
if not exist ".env" if not exist "backend\.env" (
  echo ERRO: Cria primeiro o ficheiro .env na raiz ou backend\.env.
  echo Inclui DATABASE_URL, JWT_SECRET e ENCRYPTION_KEY.
  echo Consulta a seccao 5 do README.md.
  pause
  exit /b 1
)
if not exist "backend\package.json" (
  echo ERRO: Falta backend\package.json. Verifica se extraiste o ZIP completo.
  goto :falha
)
if not exist "frontend\package.json" (
  echo ERRO: Falta frontend\package.json. Verifica se extraiste o ZIP completo.
  goto :falha
)
echo A instalar dependencias em falta...
if not exist "backend\node_modules\.package-lock.json" call :instalar backend
if errorlevel 1 goto :falha
if not exist "frontend\node_modules\.package-lock.json" call :instalar frontend
if errorlevel 1 goto :falha
echo.
echo Confirma que o PostgreSQL esta a funcionar e que db\init.sql ja foi executado.
echo As duas janelas seguintes devem permanecer abertas.
start "CQC - API" /D "%~dp0backend" cmd /k "npm run dev"
start "CQC - Interface" /D "%~dp0frontend" cmd /k "npm run dev"
timeout /t 5 /nobreak >nul
start "" "http://localhost:5173"
echo.
echo Abriu o navegador. Se nao carregar, verifica os erros nas duas janelas.
pause
exit /b 0

:instalar
echo.
echo A instalar dependencias na pasta %~1...
pushd "%~dp0%~1" || exit /b 1
call npm ci --no-audit --no-fund
set "install_result=%errorlevel%"
popd
exit /b %install_result%

:falha
echo.
echo ERRO: A inicializacao foi interrompida.
echo Verifica as mensagens acima. Nao foram iniciados os servidores.
pause
exit /b 1
