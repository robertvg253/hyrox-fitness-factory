-- ==============================================================================
-- SPRINT 2.1: PARAMETRIZACIÓN DE HEATS POR EVENTO (configuracion_heats JSONB)
--             Y SOPORTE DE ESTADO 'ARCHIVADO' EN public.eventos
-- ==============================================================================
-- Migración 100% idempotente lista para ejecutar en el SQL Editor de Supabase.
-- ==============================================================================

BEGIN;

-- 1. Agregar columna configuracion_heats JSONB a public.eventos
ALTER TABLE public.eventos
  ADD COLUMN IF NOT EXISTS configuracion_heats JSONB NOT NULL DEFAULT '[]'::jsonb;

-- 2. Ampliar constraint chk_eventos_estado para permitir 'ARCHIVADO'
ALTER TABLE public.eventos
  DROP CONSTRAINT IF EXISTS chk_eventos_estado;

ALTER TABLE public.eventos
  ADD CONSTRAINT chk_eventos_estado CHECK (
    estado IN (
      'BORRADOR',
      'INSCRIPCIONES_ABIERTAS',
      'INSCRIPCIONES_CERRADAS',
      'FINALIZADO',
      'ARCHIVADO'
    )
  );

COMMIT;
