-- Fase 2: CRUD de rubros desde la plataforma
-- Migración ADITIVA: agrega isActive a business_types.
-- Los rubros con organizaciones asociadas no se eliminan: se desactivan (isActive = false).
ALTER TABLE "business_types"
ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true;
