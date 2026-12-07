-- ==============================================================================
-- MIGRACIÓN: SEXO / CATEGORÍA COMPETITIVA EN public.usuarios ('M' | 'F')
-- ==============================================================================
-- 100% idempotente. Permite NULL en atletas históricos para que puedan definir
-- su categoría competitiva desde /dashboard/perfil o /dashboard/competicion,
-- y restringe cualquier valor no nulo estrictamente a 'M' (Hombre) o 'F' (Mujer).
-- ==============================================================================

BEGIN;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'usuarios'
  ) THEN
    ALTER TABLE public.usuarios
      ADD COLUMN IF NOT EXISTS sexo TEXT;

    IF NOT EXISTS (
      SELECT 1
      FROM pg_constraint
      WHERE conname = 'chk_usuarios_sexo'
        AND conrelid = 'public.usuarios'::regclass
    ) THEN
      ALTER TABLE public.usuarios
        ADD CONSTRAINT chk_usuarios_sexo
        CHECK (sexo IS NULL OR sexo IN ('M', 'F'));
    END IF;

    CREATE INDEX IF NOT EXISTS idx_usuarios_sexo
      ON public.usuarios(sexo);
  END IF;
END $$;

COMMIT;
