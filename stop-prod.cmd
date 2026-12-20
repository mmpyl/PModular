@echo off
setlocal
cd /d "%~dp0"

if not exist ".env.production" (
  echo ERROR: No existe .env.production; no se puede cargar la configuracion del despliegue.
  exit /b 1
)
docker compose --env-file ".env.production" -f "docker-compose.prod.yml" down
if errorlevel 1 exit /b 1
