-- ==============================================================================
-- BLOQUE 1: PRIVACIDAD EN REGISTRO, PREPARACIÓN DE INVITACIONES DE DUPLAS
--           Y REFUERZO DE SEGURIDAD RLS EN public.resultados_eventos
-- ==============================================================================
-- Migración 100% idempotente. Respeta las 5 modalidades oficiales:
-- INDIVIDUAL_M, INDIVIDUAL_F, DUPLA_M, DUPLA_F, DUPLA_MIXTA.
-- ==============================================================================

BEGIN;

-- ==============================================================================
-- 1. COLUMNAS DE CONSENTIMIENTO DE PRIVACIDAD EN public.usuarios
-- ==============================================================================
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'usuarios'
  ) THEN
    ALTER TABLE public.usuarios
      ADD COLUMN IF NOT EXISTS acepto_terminos BOOLEAN NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS acepto_privacidad_at TIMESTAMPTZ;
  END IF;
END $$;

-- ==============================================================================
-- 2. PREPARACIÓN DE VÍNCULO DE DUPLAS EN public.inscripciones_eventos
-- ==============================================================================
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'inscripciones_eventos'
  ) THEN
    ALTER TABLE public.inscripciones_eventos
      ADD COLUMN IF NOT EXISTS partner_usuario_id UUID REFERENCES public.usuarios(id) ON DELETE SET NULL,
      ADD COLUMN IF NOT EXISTS equipo_id UUID;

    CREATE INDEX IF NOT EXISTS idx_inscripciones_partner_usuario_id
      ON public.inscripciones_eventos(partner_usuario_id);

    CREATE INDEX IF NOT EXISTS idx_inscripciones_equipo_id
      ON public.inscripciones_eventos(equipo_id);
  END IF;
END $$;

-- ==============================================================================
-- 3. TABLA DE INVITACIONES INTERNAS PARA DUPLAS (public.invitaciones_duplas)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.invitaciones_duplas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  evento_id UUID NOT NULL REFERENCES public.eventos(id) ON DELETE CASCADE,
  modalidad TEXT NOT NULL
    CONSTRAINT chk_invitaciones_duplas_modalidad CHECK (
      modalidad IN ('DUPLA_M', 'DUPLA_F', 'DUPLA_MIXTA')
    ),
  remitente_id UUID NOT NULL REFERENCES public.usuarios(id) ON DELETE CASCADE,
  destinatario_id UUID NOT NULL REFERENCES public.usuarios(id) ON DELETE CASCADE,
  estado TEXT NOT NULL DEFAULT 'PENDIENTE'
    CONSTRAINT chk_invitaciones_duplas_estado CHECK (
      estado IN ('PENDIENTE', 'ACEPTADA', 'RECHAZADA', 'CANCELADA')
    ),
  equipo_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_invitaciones_duplas_usuarios_distintos CHECK (remitente_id <> destinatario_id)
);

CREATE INDEX IF NOT EXISTS idx_invitaciones_duplas_evento
  ON public.invitaciones_duplas(evento_id);
CREATE INDEX IF NOT EXISTS idx_invitaciones_duplas_remitente
  ON public.invitaciones_duplas(remitente_id, estado);
CREATE INDEX IF NOT EXISTS idx_invitaciones_duplas_destinatario
  ON public.invitaciones_duplas(destinatario_id, estado);
CREATE INDEX IF NOT EXISTS idx_invitaciones_duplas_equipo
  ON public.invitaciones_duplas(equipo_id);

-- RLS para public.invitaciones_duplas
ALTER TABLE public.invitaciones_duplas ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Atletas leen sus propias invitaciones de dupla" ON public.invitaciones_duplas;
CREATE POLICY "Atletas leen sus propias invitaciones de dupla"
  ON public.invitaciones_duplas
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() = remitente_id
    OR auth.uid() = destinatario_id
  );

DROP POLICY IF EXISTS "Atletas crean invitaciones como remitentes" ON public.invitaciones_duplas;
CREATE POLICY "Atletas crean invitaciones como remitentes"
  ON public.invitaciones_duplas
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = remitente_id
    AND remitente_id <> destinatario_id
  );

DROP POLICY IF EXISTS "Atletas gestionan invitaciones donde participan" ON public.invitaciones_duplas;
CREATE POLICY "Atletas gestionan invitaciones donde participan"
  ON public.invitaciones_duplas
  FOR UPDATE
  TO authenticated
  USING (
    auth.uid() = remitente_id
    OR auth.uid() = destinatario_id
  )
  WITH CHECK (
    auth.uid() = remitente_id
    OR auth.uid() = destinatario_id
  );

DROP POLICY IF EXISTS "Atletas eliminan invitaciones que enviaron" ON public.invitaciones_duplas;
CREATE POLICY "Atletas eliminan invitaciones que enviaron"
  ON public.invitaciones_duplas
  FOR DELETE
  TO authenticated
  USING (auth.uid() = remitente_id);

DROP POLICY IF EXISTS "Admins gestionan todas las invitaciones de dupla" ON public.invitaciones_duplas;
CREATE POLICY "Admins gestionan todas las invitaciones de dupla"
  ON public.invitaciones_duplas
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.usuarios u
      WHERE u.id = auth.uid()
        AND lower(COALESCE(u.rol, '')) IN ('admin', 'superadmin')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.usuarios u
      WHERE u.id = auth.uid()
        AND lower(COALESCE(u.rol, '')) IN ('admin', 'superadmin')
    )
  );

DROP POLICY IF EXISTS "Service role acceso total invitaciones_duplas" ON public.invitaciones_duplas;
CREATE POLICY "Service role acceso total invitaciones_duplas"
  ON public.invitaciones_duplas
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- ==============================================================================
-- 4. REFUERZO DE RLS SELECT EN public.resultados_eventos
--    Solo visible si el evento tiene tabla_liberada = true,
--    o si la fila pertenece al propio auth.uid(),
--    o si el usuario autenticado es admin / superadmin.
-- ==============================================================================
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'resultados_eventos'
  ) THEN
    ALTER TABLE public.resultados_eventos ENABLE ROW LEVEL SECURITY;

    DROP POLICY IF EXISTS "Lectura de resultados para autenticados" ON public.resultados_eventos;
    DROP POLICY IF EXISTS "Lectura controlada de resultados de eventos" ON public.resultados_eventos;

    CREATE POLICY "Lectura controlada de resultados de eventos"
      ON public.resultados_eventos
      FOR SELECT
      TO authenticated, anon
      USING (
        EXISTS (
          SELECT 1 FROM public.eventos e
          WHERE e.id = resultados_eventos.evento_id
            AND e.tabla_liberada = true
            AND e.estado <> 'ARCHIVADO'
        )
        OR auth.uid() = usuario_id
        OR EXISTS (
          SELECT 1 FROM public.usuarios u
          WHERE u.id = auth.uid()
            AND lower(COALESCE(u.rol, '')) IN ('admin', 'superadmin')
        )
      );
  END IF;
END $$;

COMMIT;
