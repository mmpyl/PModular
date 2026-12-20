@echo off
setlocal
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo ERROR: Instala Node.js 20 o superior antes de continuar.
  exit /b 1
)
node -e "if (Number(process.versions.node.split('.')[0]) < 20) process.exit(1)"
if errorlevel 1 (
  echo ERROR: Se requiere Node.js 20 o superior.
  exit /b 1
)
where npm >nul 2>nul
if errorlevel 1 (
  echo ERROR: npm no esta disponible en PATH.
  exit /b 1
)

set "NEEDS_ENV=0"
if not exist "backend\.env" (
  copy "backend\.env.example" "backend\.env" >nul
  if errorlevel 1 exit /b 1
  set "NEEDS_ENV=1"
)
if not exist "frontend\.env.local" (
  copy "frontend\.env.example" "frontend\.env.local" >nul
  if errorlevel 1 exit /b 1
  set "NEEDS_ENV=1"
)
if "%NEEDS_ENV%"=="1" (
  echo Se crearon backend\.env y/o frontend\.env.local.
  echo Configura DATABASE_URL, JWT_SECRET y NEXT_PUBLIC_API_URL, y vuelve a ejecutar este archivo.
  exit /b 1
)

if not exist "node_modules" (
  call npm ci
  if errorlevel 1 exit /b 1
)

call npm run prisma:generate
if errorlevel 1 exit /b 1
call npm run prisma:migrate:deploy
if errorlevel 1 exit /b 1

start "PModular API - Desarrollo" /D "%CD%" cmd /k "npm run dev:backend"
start "PModular Web - Desarrollo" /D "%CD%" cmd /k "npm run dev:frontend"
echo Servicios iniciados. API: http://localhost:3001  Web: http://localhost:3000
