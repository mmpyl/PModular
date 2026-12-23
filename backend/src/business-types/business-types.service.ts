import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditActionType, BusinessType, PlatformRole, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma.service';
import { AuditLogService } from '../audit-log/audit-log.service';
import { MODULE_CATALOG } from '../module-catalog/module-catalog.service';
import { CreateBusinessTypeDto } from './dto/create-business-type.dto';
import { UpdateBusinessTypeDto } from './dto/update-business-type.dto';

/**
 * Catálogo de rubros "iniciales" (solo datos semilla).
 *
 * IMPORTANTE (Fase 2): esto NO es la fuente de verdad. La fuente de verdad pasa a
 * ser la tabla business_types en la base de datos, gestionada desde la plataforma
 * (POST/PATCH/DELETE /platform/business-types). `seedInitialBusinessTypes()` solo
 * garantiza una carga inicial IDEMPOTENTE: inserta los rubros base si faltan y
 * nunca sobrescribe ediciones hechas desde la plataforma.
 */
const INITIAL_BUSINESS_TYPES: ReadonlyArray<{
  code: string;
  name: string;
  description: string;
  defaultModules: string[];
  availableModules: string[];
  productSchema: Prisma.InputJsonObject;
}> = [
  {
    code: 'BODEGA',
    name: 'Bodega / Tienda de Conveniencia',
    description: 'Tienda de productos básicos y abarrotes',
    defaultModules: ['inventario', 'ventas', 'caja'],
    availableModules: ['inventario', 'ventas', 'compras', 'caja'],
    productSchema: {},
  },
  {
    code: 'FERRETERIA',
    name: 'Ferretería',
    description: 'Venta de herramientas, materiales y suministros',
    defaultModules: ['inventario', 'ventas', 'caja', 'fraccionamiento'],
    availableModules: [
      'inventario',
      'ventas',
      'compras',
      'caja',
      'fraccionamiento',
    ],
    productSchema: {
      unidadFraccionable: { type: 'boolean' },
      equivalencia: { type: 'string' },
      material: { type: 'string' },
    },
  },
  {
    code: 'FARMACIA',
    name: 'Farmacia',
    description: 'Establecimiento de venta de medicamentos',
    defaultModules: ['inventario', 'ventas', 'caja', 'lotes'],
    availableModules: [
      'inventario',
      'ventas',
      'compras',
      'caja',
      'lotes',
      'recetas',
    ],
    productSchema: {
      requiereReceta: { type: 'boolean' },
      laboratorio: { type: 'string' },
      principioActivo: { type: 'string' },
    },
  },
];

export interface ActorContext {
  userId?: string;
  platformRole?: PlatformRole | null;
}

@Injectable()
export class BusinessTypesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
  ) {}

  // ---------------------------------------------------------------------------
  // Validación (reglas de negocio de la Fase 2)
  // ---------------------------------------------------------------------------

  /**
   * Reglas:
   * 1. Toda clave de módulo debe existir en MODULE_CATALOG (catálogo autoritativo).
   * 2. defaultModules debe ser subconjunto de availableModules.
   */
  validateModuleLists(defaultModules: string[], availableModules: string[]): void {
    const catalogKeys = new Set(MODULE_CATALOG.map((m) => m.key));

    const unknownAvailable = availableModules.filter((k) => !catalogKeys.has(k));
    if (unknownAvailable.length > 0) {
      throw new BadRequestException(
        `availableModules contains unknown module keys: ${unknownAvailable.join(', ')}`,
      );
    }

    const unknownDefault = defaultModules.filter((k) => !catalogKeys.has(k));
    if (unknownDefault.length > 0) {
      throw new BadRequestException(
        `defaultModules contains unknown module keys: ${unknownDefault.join(', ')}`,
      );
    }

    const availableSet = new Set(availableModules);
    const notSubset = defaultModules.filter((k) => !availableSet.has(k));
    if (notSubset.length > 0) {
      throw new BadRequestException(
        `defaultModules must be a subset of availableModules. Missing from availableModules: ${notSubset.join(', ')}`,
      );
    }
  }

  // ---------------------------------------------------------------------------
  // Lectura
  // ---------------------------------------------------------------------------

  /**
   * Listado para la pantalla de plataforma (incluye inactivos y conteo de orgs).
   */
  async findAllForPlatform() {
    const businessTypes = await this.prisma.businessType.findMany({
      orderBy: { name: 'asc' },
      include: { _count: { select: { organizations: true } } },
    });

    return businessTypes.map(({ _count, ...bt }) => ({
      ...bt,
      organizationCount: _count.organizations,
    }));
  }

  /**
   * Listado consumido por onboarding / creación de organizaciones.
   * `includeInactive=true` devuelve también los rubros desactivados (necesario
   * para renderizar el rubro de organizaciones existentes).
   */
  findAll(includeInactive = false) {
    return this.prisma.businessType.findMany({
      where: includeInactive ? {} : { isActive: true },
      orderBy: { name: 'asc' },
    });
  }

  findOne(code: string) {
    return this.prisma.businessType.findUnique({
      where: { code },
    });
  }

  async findOneById(id: string) {
    const businessType = await this.prisma.businessType.findUnique({
      where: { id },
      include: { _count: { select: { organizations: true } } },
    });
    if (!businessType) {
      throw new NotFoundException(`BusinessType ${id} not found`);
    }
    const { _count, ...rest } = businessType;
    return { ...rest, organizationCount: _count.organizations };
  }

  // ---------------------------------------------------------------------------
  // Escritura (plataforma, solo PLATFORM_ADMIN — guardado en el controller)
  // ---------------------------------------------------------------------------

  async create(dto: CreateBusinessTypeDto, actor: ActorContext): Promise<BusinessType> {
    this.validateModuleLists(dto.defaultModules, dto.availableModules);

    const existing = await this.prisma.businessType.findUnique({
      where: { code: dto.code },
    });
    if (existing) {
      throw new ConflictException(
        `A business type with code "${dto.code}" already exists`,
      );
    }

    const created = await this.prisma.businessType.create({
      data: {
        code: dto.code,
        name: dto.name,
        description: dto.description,
        defaultModules: dto.defaultModules,
        availableModules: dto.availableModules,
        productSchema: (dto.productSchema ?? {}) as Prisma.InputJsonObject,
        isActive: dto.isActive ?? true,
      },
    });

    await this.auditLog.create({
      userId: actor.userId,
      userPlatformRole: actor.platformRole ?? undefined,
      action: AuditActionType.OTHER,
      entityType: 'BusinessType',
      entityId: created.id,
      metadata: {
        event: 'BUSINESS_TYPE_CREATED',
        code: created.code,
        after: this.toAuditSnapshot(created),
      },
    });

    return created;
  }

  async update(
    id: string,
    dto: UpdateBusinessTypeDto,
    actor: ActorContext,
  ): Promise<BusinessType> {
    const existing = await this.prisma.businessType.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`BusinessType ${id} not found`);
    }

    const availableModules = dto.availableModules ?? (existing.availableModules as string[]);
    const defaultModules = dto.defaultModules ?? (existing.defaultModules as string[]);
    this.validateModuleLists(defaultModules, availableModules);

    const updated = await this.prisma.businessType.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.availableModules !== undefined ? { availableModules: dto.availableModules } : {}),
        ...(dto.defaultModules !== undefined ? { defaultModules: dto.defaultModules } : {}),
        ...(dto.productSchema !== undefined
          ? { productSchema: dto.productSchema as Prisma.InputJsonObject }
          : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });

    await this.auditLog.create({
      userId: actor.userId,
      userPlatformRole: actor.platformRole ?? undefined,
      action: AuditActionType.OTHER,
      entityType: 'BusinessType',
      entityId: updated.id,
      metadata: {
        event: 'BUSINESS_TYPE_UPDATED',
        code: updated.code,
        before: this.toAuditSnapshot(existing),
        after: this.toAuditSnapshot(updated),
      },
    });

    return updated;
  }

  /**
   * DELETE /platform/business-types/:id
   * Regla: no se puede borrar un rubro con organizaciones asociadas.
   * En ese caso debe desactivarse (PATCH { isActive: false }).
   */
  async remove(id: string, actor: ActorContext): Promise<void> {
    const existing = await this.prisma.businessType.findUnique({
      where: { id },
      include: { _count: { select: { organizations: true } } },
    });
    if (!existing) {
      throw new NotFoundException(`BusinessType ${id} not found`);
    }

    if (existing._count.organizations > 0) {
      throw new BadRequestException(
        `Cannot delete business type "${existing.code}": it has ${existing._count.organizations} associated organization(s). Deactivate it instead (isActive=false).`,
      );
    }

    await this.prisma.businessType.delete({ where: { id } });

    await this.auditLog.create({
      userId: actor.userId,
      userPlatformRole: actor.platformRole ?? undefined,
      action: AuditActionType.OTHER,
      entityType: 'BusinessType',
      entityId: id,
      metadata: {
        event: 'BUSINESS_TYPE_DELETED',
        code: existing.code,
        before: this.toAuditSnapshot(existing),
      },
    });
  }

  private toAuditSnapshot(bt: BusinessType) {
    return {
      code: bt.code,
      name: bt.name,
      description: bt.description,
      defaultModules: bt.defaultModules,
      availableModules: bt.availableModules,
      isActive: bt.isActive,
    };
  }

  // ---------------------------------------------------------------------------
  // Carga inicial idempotente (reemplaza al antiguo seed() como "fuente de verdad")
  // ---------------------------------------------------------------------------

  /**
   * Garantiza que los rubros base existan, sin sobrescribir cambios hechos
   * desde la plataforma. Idempotente: puede ejecutarse múltiples veces.
   * Devuelve resumen de qué se creó vs. qué ya existía.
   */
  async seedInitialBusinessTypes(actor: ActorContext = {}) {
    const created: string[] = [];
    const skipped: string[] = [];

    for (const bt of INITIAL_BUSINESS_TYPES) {
      const existing = await this.prisma.businessType.findUnique({
        where: { code: bt.code },
      });

      if (existing) {
        // Fuente de verdad = BD: no sobrescribir ediciones de la plataforma.
        skipped.push(bt.code);
        continue;
      }

      const result = await this.prisma.businessType.create({ data: bt });
      created.push(bt.code);

      if (actor.userId) {
        await this.auditLog.create({
          userId: actor.userId,
          userPlatformRole: actor.platformRole ?? undefined,
          action: AuditActionType.OTHER,
          entityType: 'BusinessType',
          entityId: result.id,
          metadata: { event: 'BUSINESS_TYPE_SEEDED', code: bt.code },
        });
      }
    }

    return { created, skipped, total: INITIAL_BUSINESS_TYPES.length };
  }

  /** @deprecated Alias del comportamiento anterior; ahora delega a la carga idempotente. */
  async seed() {
    return this.seedInitialBusinessTypes();
  }
}
