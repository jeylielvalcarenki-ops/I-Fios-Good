@echo off
cd /d "%~dp0"
where node >nul 2>&1 || (echo Instale Node.js 22 ou superior. & pause & exit /b 1)
if not exist .env (
  copy .env.example .env >nul
  echo Informe sua senha do MySQL no arquivo .env e salve.
  notepad .env
)
if not exist node_modules\mysql2\package.json (
  call npm install
  if errorlevel 1 (pause & exit /b 1)
)
echo Abra http://127.0.0.1:8080 no navegador apos o servidor iniciar.
call npm start
pause
