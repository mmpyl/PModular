import {
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  Matches,
} from 'class-validator';

/**
 * DTO para crear un rubro (BusinessType) desde la plataforma.
 * La validación de que defaultModules ⊆ availableModules y de que ambas listas
 * pertenezcan al catálogo de módulos se hace en BusinessTypesService
 * (necesita acceso a MODULE_CATALOG).
 */
export class CreateBusinessTypeDto {
  @IsString()
  @IsNotEmpty()
  @Matches(/^[A-Z0-9_]+$/, {
    message:
      'code must contain only uppercase letters, digits and underscores (e.g. "PANADERIA")',
  })
  code!: string;

  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsOptional()
  @IsString()
  description?: string;

  /** Claves del catálogo de módulos habilitables para este rubro */
  @IsArray()
  @IsString({ each: true })
  availableModules!: string[];

  /** Subconjunto de availableModules que se activa por defecto en nuevas organizaciones */
  @IsArray()
  @IsString({ each: true })
  defaultModules!: string[];

  @IsOptional()
  @IsObject()
  productSchema?: Record<string, unknown>;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
