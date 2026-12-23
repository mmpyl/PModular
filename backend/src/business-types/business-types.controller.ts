import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { BusinessTypesService } from './business-types.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PlatformRoles } from '../auth/decorators/org-roles.decorator';
import { PlatformRole } from '@prisma/client';
import { PlatformRolesGuard } from '../auth/guards/platform-roles.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtPayload } from '../auth/jwt-payload.type';
import { CreateBusinessTypeDto } from './dto/create-business-type.dto';
import { UpdateBusinessTypeDto } from './dto/update-business-type.dto';

@Controller()
@UseGuards(JwtAuthGuard)
export class BusinessTypesController {
  constructor(private readonly businessTypesService: BusinessTypesService) {}

  // ---------------------------------------------------------------------------
  // Lectura pública (autenticada): cualquier usuario necesita listar rubros
  // activos para onboarding / creación de organizaciones.
  // ---------------------------------------------------------------------------

  @Get('business-types')
  findAll(@Query('includeInactive') includeInactive?: string) {
    return this.businessTypesService.findAll(includeInactive === 'true');
  }

  @Get('business-types/:code')
  findOne(@Param('code') code: string) {
    return this.businessTypesService.findOne(code);
  }

  // ---------------------------------------------------------------------------
  // CRUD de administración de plataforma (Fase 2) — solo PLATFORM_ADMIN.
  // Rutas montadas bajo /platform/business-types (coherentes con el resto del
  // área de plataforma y con la pantalla frontend /platform/business-types).
  // ---------------------------------------------------------------------------

  /**
   * GET /platform/business-types
   * Listado completo (incluye inactivos) + organizaciónCount por rubro.
   */
  @Get('platform/business-types')
  @UseGuards(PlatformRolesGuard)
  @PlatformRoles(PlatformRole.PLATFORM_ADMIN)
  findAllForPlatform() {
    return this.businessTypesService.findAllForPlatform();
  }

  /**
   * GET /platform/business-types/:id
   */
  @Get('platform/business-types/:id')
  @UseGuards(PlatformRolesGuard)
  @PlatformRoles(PlatformRole.PLATFORM_ADMIN)
  findOneForPlatform(@Param('id') id: string) {
    return this.businessTypesService.findOneById(id);
  }

  /**
   * POST /platform/business-types
   * Crea un rubro. Valida defaultModules ⊆ availableModules y ambas contra
   * el catálogo de módulos. Registra en AuditLog.
   */
  @Post('platform/business-types')
  @UseGuards(PlatformRolesGuard)
  @PlatformRoles(PlatformRole.PLATFORM_ADMIN)
  create(
    @Body() dto: CreateBusinessTypeDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.businessTypesService.create(dto, {
      userId: user?.sub,
      platformRole: user?.platformRole,
    });
  }

  /**
   * PATCH /platform/business-types/:id
   * Edición parcial, incluida activación/desactivación (isActive).
   * Aplica las mismas validaciones de módulos. Registra before/after en AuditLog.
   */
  @Patch('platform/business-types/:id')
  @UseGuards(PlatformRolesGuard)
  @PlatformRoles(PlatformRole.PLATFORM_ADMIN)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateBusinessTypeDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.businessTypesService.update(id, dto, {
      userId: user?.sub,
      platformRole: user?.platformRole,
    });
  }

  /**
   * DELETE /platform/business-types/:id
   * Solo permite borrar rubros SIN organizaciones asociadas; en caso contrario
   * devuelve 400 indicando que debe desactivarse (isActive=false).
   * Registra en AuditLog.
   */
  @Delete('platform/business-types/:id')
  @UseGuards(PlatformRolesGuard)
  @PlatformRoles(PlatformRole.PLATFORM_ADMIN)
  async remove(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ) {
    await this.businessTypesService.remove(id, {
      userId: user?.sub,
      platformRole: user?.platformRole,
    });
    return { deleted: true, id };
  }

  /**
   * POST /business-types/seed
   * Carga inicial IDEMPOTENTE de los rubros base (no sobrescribe ediciones de
   * la plataforma). Conservado por compatibilidad; la fuente de verdad es la BD.
   */
  @Post('business-types/seed')
  @UseGuards(PlatformRolesGuard)
  @PlatformRoles(PlatformRole.PLATFORM_ADMIN)
  async seed(@CurrentUser() user: JwtPayload) {
    return this.businessTypesService.seedInitialBusinessTypes({
      userId: user?.sub,
      platformRole: user?.platformRole,
    });
  }
}
