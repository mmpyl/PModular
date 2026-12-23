import {
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
} from 'class-validator';

/**
 * PATCH /platform/business-types/:id
 * El código es inmutable una vez creado el rubro (es la clave semántica usada
 * por integraciones y datos históricos), por eso no aparece en este DTO.
 */
export class UpdateBusinessTypeDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  /** Claves del catálogo de módulos habilitables para este rubro */
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  availableModules?: string[];

  /** Subconjunto de availableModules que se activa por defecto en nuevas organizaciones */
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  defaultModules?: string[];

  @IsOptional()
  @IsObject()
  productSchema?: Record<string, unknown>;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
