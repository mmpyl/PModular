# PModular

[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![NestJS](https://img.shields.io/badge/NestJS-10-red?logo=nestjs)](https://nestjs.com/)
[![Next.js](https://img.shields.io/badge/Next.js-14-black?logo=next.js)](https://nextjs.org/)
[![Prisma](https://img.shields.io/badge/Prisma-5-blue?logo=prisma)](https://www.prisma.io/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-latest-blue?logo=postgresql)](https://www.postgresql.org/)

Base modular para aplicaciones enterprise con NestJS, Next.js App Router, PostgreSQL y Prisma.

## 🚀 Inicio rápido

### Ejecución local

Requisitos previos: Node.js 20+, npm y PostgreSQL activo con una base de datos creada para PModular.

En Windows, ejecuta `deploy-dev.cmd` desde la raíz. La primera vez crea los archivos de entorno y se detiene para que configures `backend/.env` y `frontend/.env.local`; vuelve a ejecutarlo después. El lanzador instala dependencias si faltan, genera Prisma Client, aplica migraciones pendientes y abre una terminal para cada aplicación.

También puedes seguir los pasos manuales:

```bash
npm install
npm run prisma:generate
npm run prisma:migrate:deploy
# Terminal 1 - Backend
npm run dev:backend
# Terminal 2 - Frontend
npm run dev:frontend
```

La API queda disponible en `http://localhost:3001` y la aplicación web en `http://localhost:3000`.

### Accesos de negocio y plataforma

- Usuarios de negocio inician sesión en `http://localhost:3000/login` y acceden a las organizaciones donde tienen membresía.
- Administradores globales inician sesión en `http://localhost:3000/platform/login` y administran organizaciones y usuarios tenant desde `/platform`.
- Son cuentas separadas: una cuenta `PLATFORM_ADMIN` no puede tener membresías de negocio ni usar el acceso de negocio.
- Para crear una cuenta global separada desde la raíz del proyecto: `npm run create:platform-admin -w backend -- platform.owner@pmodular.local "Owner de plataforma"`. El comando genera una contraseña temporal aleatoria y la muestra una sola vez.
- Para promover una cuenta existente sin membresías: `npm run grant:platform-admin -w backend -- admin@ejemplo.com`. El script rechaza cuentas que ya pertenezcan a negocios.
- Para crear una organización desde la consola global, el correo del owner debe pertenecer a una cuenta de negocio ya registrada.
- El CRUD de usuarios global permite crear, consultar, editar, asignar roles por organización y eliminar cuentas tenant; no lista ni modifica cuentas de plataforma y protege al último `OWNER` de cada organización.
- La emisión Nubefact guarda su token cifrado con `NUBEFACT_ENCRYPTION_KEY`; genera 32 bytes aleatorios en cada ambiente (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`) y mantén esa clave fuera del repositorio. Si se pierde, será necesario volver a guardar el token desde Configuración.
- En Configuración del negocio puedes guardar cuentas Yape/Plin (número, titular, código y QR), datos fiscales y series/correlativos de ticket, boleta y factura. El QR se puede subir como PNG/JPG de hasta 2 MB o vincular mediante una URL pública directa. En Docker, monta un volumen persistente en `/app/uploads` para conservar los QR al recrear el contenedor. El formulario de pago muestra la cuenta/QR y registra cuál recibió el abono.
- Los tickets son comprobantes internos imprimibles. Las boletas y facturas se envían a Nubefact/SUNAT; configura la ruta API y el token por organización en Configuración. La clave local `NUBEFACT_ENCRYPTION_KEY` debe estar en `backend/.env` antes de guardar ese token. Facturas requieren RUC del receptor y la configuración fiscal del emisor; las boletas de S/ 700 o más requieren DNI/RUC.
- Los documentos guardan su serie/correlativo y estado. PDF/XML/CDR aparecen cuando Nubefact los devuelve; un error de red queda en estado incierto y bloquea el reenvío automático para no duplicar la emisión.

Para actualizar el esquema durante desarrollo, crea una migración con `npm run prisma:migrate -w backend`; para aplicar migraciones existentes usa `npm run prisma:migrate:deploy`.

### Migraciones de base de datos

El historial de Prisma es la fuente de verdad del esquema. **No uses `prisma db push`** en entornos compartidos, staging o producción, porque omite las migraciones versionadas.

1. Modifica `backend/prisma/schema.prisma`.
2. Genera y revisa la migración localmente: `npm run prisma:migrate -w backend -- --name descripcion-del-cambio`.
3. Confirma la nueva carpeta y su `migration.sql` en `backend/prisma/migrations/`.
4. Despliega exclusivamente con `npm run prisma:migrate:deploy`.

La migración `20260921_baseline_unversioned_schema` captura los cambios históricos que llegaron mediante `db push`, incluidos almacenes, transferencias, compras, ventas, cajas, auditoría, `Organization.status` y `Product.lowStockThreshold`. En una base que ya contiene esas estructuras, no ejecutes esta migración otra vez: primero márcala como aplicada con:

```bash
npm exec --workspace backend prisma migrate resolve --applied 20260921_baseline_unversioned_schema
```

Después, `npm run prisma:migrate:deploy` aplicará únicamente las migraciones posteriores. Las bases nuevas deben ejecutar `prisma:migrate:deploy` sin usar `migrate resolve`.

Para comprobar que el schema y el historial siguen sincronizados, crea una base temporal vacía para `SHADOW_DATABASE_URL` y ejecuta:

```bash
SHADOW_DATABASE_URL=postgresql://... npm run prisma:migrations:check -w backend
```

### Variables de entorno

**Backend (`backend/.env`):**
- `DATABASE_URL`: Conexión a PostgreSQL
- `JWT_SECRET`: Secreto para tokens JWT
- `FISCAL_SECRETS_KEY`: Clave maestra para cifrar secretos fiscales en reposo (contraseñas PSE, clave del certificado digital). Es independiente de `JWT_SECRET` y no tiene fallback: si falta, el cifrado/descifrado fiscal falla. Genera un valor nuevo con `openssl rand -hex 32` y respáldalo: rotarla invalida los secretos ya guardados.
- `JWT_EXPIRES_IN`: Duración de tokens (ej: "1h")
- `PORT`: Puerto del backend (default: 3001)
- `CORS_ORIGIN`: Orígenes permitidos (separados por coma)

**Frontend (`frontend/.env.local`):**
- `JWT_SECRET`: El mismo secreto que `backend/.env`; lo usa el BFF para verificar la cookie httpOnly de sesión.
- `NEXT_PUBLIC_API_URL`: URL de la API backend

---

## 🚀 Despliegue en producción con Docker Compose

Requiere Docker Engine con Docker Compose v2. El despliegue construye frontend y backend con las dependencias fijadas en `package-lock.json`, inicia PostgreSQL con volumen persistente, espera a que la base esté lista y aplica las migraciones Prisma al iniciar el backend. El frontend espera a que la API responda y usa la dirección interna `http://backend:3001` para las llamadas BFF; `NEXT_PUBLIC_API_URL` sigue identificando la URL pública configurada para la API.

1. Copia `.env.production.example` a `.env.production` y configura todos los valores. Usa secretos distintos para cada instalación; genera valores con `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`. `NUBEFACT_ENCRYPTION_KEY` debe tener 64 caracteres hexadecimales. Usa una contraseña PostgreSQL segura y URL-encoded si contiene caracteres especiales, y mantén `DATABASE_URL` sincronizada.
2. Configura `NEXT_PUBLIC_API_URL` con la URL pública de la API y `CORS_ORIGIN` con el origen público de la web. Estos orígenes deben corresponder a los dominios reales; `NEXT_PUBLIC_API_URL` se incorpora en el build del frontend, así que los cambios requieren reconstruirlo.
3. En Windows ejecuta `deploy-prod.cmd`; en Linux/macOS, desde la raíz, ejecuta:

   ```bash
   docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build
   ```

4. Comprueba el estado con `docker compose --env-file .env.production -f docker-compose.prod.yml ps` y los registros con `docker compose --env-file .env.production -f docker-compose.prod.yml logs -f`.
5. Para detener en Windows ejecuta `stop-prod.cmd`; en otros sistemas ejecuta el mismo comando Compose con `down`. No uses `down -v` salvo que quieras eliminar permanentemente los datos de PostgreSQL y los archivos subidos.

Los puertos configurados en `API_PORT` y `WEB_PORT` se enlazan solo a localhost; configura un proxy inverso en el mismo servidor para publicar los dominios con TLS. No expongas PostgreSQL a Internet. Conserva respaldos de los volúmenes `postgres-data` y `uploads-data`; perder `NUBEFACT_ENCRYPTION_KEY` impide descifrar tokens guardados.

## 🐳 Ejecución manual con Docker

### Backend

```bash
docker build -t pmodular-backend ./backend
docker run -p 3001:3001 --env-file backend/.env pmodular-backend
```

### Frontend

```bash
docker build -t pmodular-frontend ./frontend
docker run -p 3000:3000 --env NEXT_PUBLIC_API_URL=http://localhost:3001 pmodular-frontend
```

---

## 📁 Estructura del proyecto

```
PModular/
├── backend/                    # API NestJS
│   ├── prisma/
│   │   └── schema.prisma       # Modelos Prisma
│   ├── scripts/                # Scripts de utilidad
│   └── src/
│       ├── auth/               # Autenticación JWT y RBAC
│       │   ├── decorators/     # @Roles(), @OrgRoles(), @CurrentUser()
│       │   ├── dto/            # Contratos de entrada
│       │   ├── guards/         # JwtAuthGuard, OrgRolesGuard, PlatformRolesGuard, TenantGuard
│       │   ├── auth.controller.ts
│       │   ├── auth.service.ts
│       │   └── jwt.strategy.ts
│       ├── users/              # Gestión de usuarios
│       │   ├── dto/
│       │   ├── repositories/
│       │   └── users.service.ts
│       ├── organizations/      # Multi-tenant
│       ├── platform/           # Configuración de plataforma y administración global
│       ├── audit-log/          # Sistema de auditoría y trazabilidad
│       │   ├── dto/
│       │   ├── audit-log.controller.ts
│       │   ├── audit-log.service.ts
│       │   └── audit-log.interceptor.ts
│       ├── business-entities/  # Entidades de negocio
│       │   ├── dto/
│       │   └── business-entities.service.ts
│       ├── business-types/     # Tipos de negocio
│       ├── categories/         # Categorías
│       ├── products/           # Productos
│       ├── units-of-measure/   # Unidades de medida
│       ├── inventory/          # Inventario
│       ├── stock-movements/    # Movimientos de stock
│       ├── purchase-orders/    # Órdenes de compra
│       │   ├── dto/
│       │   └── purchase-orders.service.ts
│       ├── sales/              # Ventas
│       │   ├── dto/
│       │   ├── repositories/
│       │   └── sales.service.ts
│       ├── cash-registers/     # Cajas registradoras
│       │   ├── dto/
│       │   ├── repositories/
│       │   └── cash-registers.service.ts
│       ├── memberships/        # Membresías
│       ├── batches/            # Lotes
│       ├── reports/            # Reportes
│       │   ├── dto/
│       │   └── reports.service.ts
│       ├── common/             # Utilidades compartidas
│       │   ├── dto/
│       │   ├── filters/        # Filtros de excepciones
│       │   └── interceptors/   # Interceptores HTTP
│       ├── app.module.ts
│       ├── main.ts
│       ├── prisma.module.ts
│       └── prisma.service.ts
├── frontend/                   # Next.js App Router
│   ├── app/
│   │   ├── login/              # Inicio de sesión
│   │   ├── register/           # Registro
│   │   ├── dashboard/          # Panel principal
│   │   ├── create-organization/# Crear organización
│   │   ├── select-organization/# Seleccionar organización
│   │   ├── onboarding/         # Onboarding
│   │   ├── platform/           # Administración plataforma
│   │   │   ├── dashboard/
│   │   │   ├── users/
│   │   │   ├── organizations/
│   │   │   ├── audit-log/      # Auditoría del sistema
│   │   │   └── login/
│   │   ├── team/               # Gestión de equipo
│   │   ├── business-settings/  # Configuración negocio
│   │   ├── products/           # Productos
│   │   ├── categories/         # Categorías
│   │   ├── units/              # Unidades de medida
│   │   ├── inventory/          # Inventario
│   │   ├── purchase-orders/    # Órdenes de compra
│   │   ├── sales/              # Ventas
│   │   ├── cash-registers/     # Cajas
│   │   └── reports/            # Reportes
│   ├── components/             # Componentes reutilizables
│   ├── contexts/
│   │   └── AuthContext.tsx     # Estado de autenticación
│   ├── features/               # Características por dominio
│   ├── lib/
│   │   └── api.ts              # Cliente HTTP
│   └── middleware.ts           # Middleware de rutas
├── package.json                # Workspace raíz
└── README.md
```
---

## 📦 Scripts disponibles

Desde la raíz del workspace:

| Comando | Descripción |
|---------|-------------|
| `npm run dev:backend` | Inicia el backend en modo desarrollo |
| `npm run dev:frontend` | Inicia el frontend en modo desarrollo |
| `npm run start:backend` | Inicia el backend en producción |
| `npm run start:frontend` | Inicia el frontend en producción |
| `npm run build` | Construye ambos proyectos |
| `npm run prisma:generate` | Genera Prisma Client |
| `npm run prisma:migrate:deploy` | Aplica migraciones pendientes |
| `npm run test` | Ejecuta tests del backend |

Desde el backend (`-w backend`):

| Comando | Descripción |
|---------|-------------|
| `npm run build` | Compila TypeScript |
| `npm run start` | Inicia en producción |
| `npm run start:dev` | Inicia en desarrollo con watch |
| `npm run test` | Tests unitarios |
| `npm run test:watch` | Tests en modo watch |
| `npm run test:cov` | Tests con cobertura |
| `npm run lint` | Linting con ESLint |
| `npm run format` | Formateo con Prettier |
| `npm run prisma:generate` | Genera Prisma Client |
| `npm run prisma:migrate` | Ejecuta migraciones |

Desde el frontend (`-w frontend`):

| Comando | Descripción |
|---------|-------------|
| `npm run dev` | Inicia Next.js en desarrollo |
| `npm run build` | Construye para producción |
| `npm run start` | Inicia servidor de producción |
| `npm run lint` | Linting con ESLint |

---

## ✨ Características principales

- **🏢 Multi-tenant:** Soporte para organizaciones múltiples con guards dedicados (TenantGuard, OrgRolesGuard)
- **🔐 Autenticación JWT:** Sistema completo con refresh tokens y roles por organización
- **🛡️ RBAC avanzado:** Guards de roles a nivel plataforma y organización con decoradores @OrgRoles() y @PlatformRoles()
- **📝 Auditoría completa:** Sistema de audit-log con interceptor automático para trazabilidad de operaciones
- **🧹 Arquitectura limpia:** Separación de responsabilidades con controladores, servicios y repositorios
- **✅ Validación robusta:** DTOs con class-validator y transformación automática
- **📦 Flexibilidad de datos:** Campos JSON para metadatos personalizables
- **📊 Gestión de inventario:** Control de stock, movimientos y lotes
- **💼 Módulos empresariales:** Productos, categorías, unidades de medida, compras, ventas, cajas y membresías
- **🏛️ Administración de plataforma:** Módulo platform para gestión global de usuarios y organizaciones

---

## 📖 Manual de expansión

Para crear una nueva funcionalidad, por ejemplo `ventas`:

1. **Modelo de datos:** Agrega modelos en `backend/prisma/schema.prisma`. Si necesitas flexibilidad documental, usa campos `Json` como `metadata Json?` o `datosAdicionales Json?`.

2. **Migración:** Ejecuta `npm run prisma:migrate -w backend -- --name add-ventas`.

3. **Módulo backend:** Crea `backend/src/ventas/ventas.module.ts` e impórtalo en `backend/src/app.module.ts`.

4. **DTOs:** Define contratos en `backend/src/ventas/dto` para validar entrada y evitar acoplar la API al modelo Prisma.

5. **Repositorio:** Crea `backend/src/ventas/repositories/ventas.repository.ts` para encapsular consultas Prisma.

6. **Servicio:** Crea `backend/src/ventas/ventas.service.ts` con la lógica de aplicación.

7. **Controlador:** Crea `backend/src/ventas/ventas.controller.ts` con rutas REST. Protege rutas con `JwtAuthGuard`, `OrgRolesGuard` o `PlatformRolesGuard` según corresponda. Usa el decorador `@OrgRoles()` para definir permisos específicos.

8. **Auditoría (opcional):** Si el módulo requiere trazabilidad, importa `AuditLogModule` y usa el interceptor `AuditLogInterceptor` para registrar automáticamente las operaciones.

9. **Frontend:** Crea rutas en `frontend/app/ventas`, componentes en `frontend/components/ventas` y funciones de API en `frontend/lib`.

10. **Pruebas:** Añade tests unitarios para servicios/repositorios y tests de integración para controladores críticos.

11. **Escalabilidad:** Si el módulo crece, separa subdominios y eventos sin romper la interfaz pública del módulo.

---

## 🤝 Contribución

1. Fork el repositorio
2. Crea una rama para tu feature (`git checkout -b feature/nueva-funcionalidad`)
3. Commit tus cambios (`git commit -m 'Add nueva funcionalidad'`)
4. Push a la rama (`git push origin feature/nueva-funcionalidad`)
5. Abre un Pull Request

---

## 📄 Licencia

Este proyecto está bajo la licencia MIT. Ver el archivo [LICENSE](LICENSE) para detalles.

---

## 🔗 Recursos adicionales

- [Documentación de NestJS](https://docs.nestjs.com/)
- [Documentación de Next.js](https://nextjs.org/docs)
- [Documentación de Prisma](https://www.prisma.io/docs)
- [RBAC Matrix](RBAC_MATRIX.md) - Matriz de roles y permisos
- [Audit Log Interceptor](backend/src/audit-log/audit-log.interceptor.ts) - Implementación del interceptor de auditoría
