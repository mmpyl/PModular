@echo off
setlocal
cd /d "%~dp0"

where docker >nul 2>nul
if errorlevel 1 (
  echo ERROR: Instala Docker Desktop y verifica que Docker este en PATH.
  exit /b 1
)
docker compose version >nul 2>nul
if errorlevel 1 (
  echo ERROR: Se requiere Docker Compose v2 ^(docker compose^).
  exit /b 1
)

if not exist ".env.production" (
  copy ".env.production.example" ".env.production" >nul
  if errorlevel 1 exit /b 1
  echo Se creo .env.production. Editalo con dominios y secretos reales antes de desplegar.
  exit /b 1
)

findstr /c:"change-this-" /c:"replace-with-" /c:"https://app.example.com" /c:"https://api.example.com" ".env.production" >nul
if not errorlevel 1 (
  echo ERROR: .env.production aun contiene valores de ejemplo. Configura todos los valores antes del despliegue.
  exit /b 1
)

docker info >nul 2>nul
if errorlevel 1 (
  echo ERROR: Docker Engine no esta iniciado. Inicia Docker Desktop y vuelve a ejecutar este archivo.
  exit /b 1
)

docker compose --env-file ".env.production" -f "docker-compose.prod.yml" config --quiet
if errorlevel 1 exit /b 1
docker compose --env-file ".env.production" -f "docker-compose.prod.yml" up -d --build
if errorlevel 1 exit /b 1
echo Despliegue iniciado. Revisa el estado con: docker compose --env-file .env.production -f docker-compose.prod.yml ps
