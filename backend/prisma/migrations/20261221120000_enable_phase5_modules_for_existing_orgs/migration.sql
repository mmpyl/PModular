-- Fase 1 (cierre de brecha de módulos):
-- Los tipos de negocio ya exponen almacenes/promociones/mermas/comprobantes en
-- availableModules, pero las organizaciones creadas antes siguen sin tenerlos
-- habilitados y los controllers ahora exigen el módulo vía ModuleAccessGuard.
-- Se habilitan para todas las organizaciones existentes (el guard es OR: si un
-- negocio ya tenía alguno, no cambia su comportamiento).

UPDATE "organizations" AS organization
SET "enabledModules" = (
  SELECT jsonb_agg(DISTINCT m)
  FROM jsonb_array_elements_text(
    COALESCE(organization."enabledModules", '[]'::jsonb) || '["almacenes", "promociones", "mermas", "comprobantes"]'::jsonb
  ) AS m
)::jsonb
WHERE organization."enabledModules" IS NULL
   OR NOT (organization."enabledModules" ?& ARRAY['almacenes', 'promociones', 'mermas', 'comprobantes']);

-- Nota: "fiado" NO se habilita automáticamente para conservar el comportamiento
-- actual de las cuentas corrientes existentes; cada negocio lo activa desde
-- Configuración (ahora disponible en el catálogo y en availableModules).
