-- ==============================================================================
-- SPRINT 2: ARQUITECTURA MULTI-EVENTO (N TESTS Y N SIMULACROS),
--           TIEMPOS EN MILISEGUNDOS (BIGINT) Y PORTAL DE INSCRIPCIONES
-- ==============================================================================
-- Migración 100% idempotente. Diseñada para ejecutarse en el SQL Editor de Supabase
-- sin pérdida de datos existentes.
-- ==============================================================================

BEGIN;

-- ==============================================================================
-- 1. TABLA PRINCIPAL DE EVENTOS (public.eventos)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.eventos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),  
  nombre TEXT NOT NULL,
  tipo TEXT NOT NULL DEFAULT 'SIMULACRO'
    CONSTRAINT chk_eventos_tipo CHECK (tipo IN ('TEST', 'SIMULACRO')),
  estado TEXT NOT NULL DEFAULT 'BORRADOR'
    CONSTRAINT chk_eventos_estado CHECK (
      estado IN ('BORRADOR', 'INSCRIPCIONES_ABIERTAS', 'INSCRIPCIONES_CERRADAS', 'FINALIZADO')
    ),
  fecha_evento TIMESTAMPTZ,
  modalidades_activas JSONB NOT NULL DEFAULT '["INDIVIDUAL_M", "INDIVIDUAL_F", "DUPLA_M", "DUPLA_F", "DUPLA_MIXTA"]'::jsonb,
  descripcion TEXT,
  ubicacion TEXT,
  tabla_liberada BOOLEAN NOT NULL DEFAULT false,
  heats_liberados BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_eventos_tipo ON public.eventos(tipo);
CREATE INDEX IF NOT EXISTS idx_eventos_estado ON public.eventos(estado);
CREATE INDEX IF NOT EXISTS idx_eventos_fecha ON public.eventos(fecha_evento DESC);
CREATE INDEX IF NOT EXISTS idx_eventos_created_at ON public.eventos(created_at DESC);

-- ==============================================================================
-- 2. TABLA DE INSCRIPCIONES A EVENTOS (public.inscripciones_eventos)
--    Con restricción UNIQUE(evento_id, usuario_id) para idempotencia estricta
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.inscripciones_eventos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  evento_id UUID NOT NULL REFERENCES public.eventos(id) ON DELETE CASCADE,
  usuario_id UUID NOT NULL REFERENCES public.usuarios(id) ON DELETE CASCADE,
  modalidad TEXT NOT NULL
    CONSTRAINT chk_inscripciones_modalidad CHECK (
      modalidad IN ('INDIVIDUAL_M', 'INDIVIDUAL_F', 'DUPLA_M', 'DUPLA_F', 'DUPLA_MIXTA')
    ),
  estado TEXT NOT NULL DEFAULT 'CONFIRMADA'
    CONSTRAINT chk_inscripciones_estado CHECK (
      estado IN ('PENDIENTE', 'CONFIRMADA', 'CANCELADA')
    ),
  partner_nombres TEXT,
  dorsal TEXT,
  heat_asignado TEXT,
  salida_asignada TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_inscripciones_evento_usuario UNIQUE (evento_id, usuario_id)
);

CREATE INDEX IF NOT EXISTS idx_inscripciones_evento_id ON public.inscripciones_eventos(evento_id);
CREATE INDEX IF NOT EXISTS idx_inscripciones_usuario_id ON public.inscripciones_eventos(usuario_id);
CREATE INDEX IF NOT EXISTS idx_inscripciones_modalidad ON public.inscripciones_eventos(modalidad);

-- ==============================================================================
-- 3. TABLA DE RESULTADOS / TIEMPOS OFICIALES EN MILISEGUNDOS (public.resultados_eventos)
--    Desacoplada de "Test 1..4" fijos y ordenada estrictamente por tiempo_ms BIGINT
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.resultados_eventos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  evento_id UUID NOT NULL REFERENCES public.eventos(id) ON DELETE CASCADE,
  usuario_id UUID NOT NULL REFERENCES public.usuarios(id) ON DELETE CASCADE,
  inscripcion_id UUID REFERENCES public.inscripciones_eventos(id) ON DELETE SET NULL,
  modalidad TEXT NOT NULL DEFAULT 'INDIVIDUAL_M'
    CONSTRAINT chk_resultados_modalidad CHECK (
      modalidad IN ('INDIVIDUAL_M', 'INDIVIDUAL_F', 'DUPLA_M', 'DUPLA_F', 'DUPLA_MIXTA')
    ),
  dorsal TEXT,
  heat_asignado TEXT,
  salida_asignada TEXT,
  partner_nombres TEXT,
  tiempo_ms BIGINT
    CONSTRAINT chk_resultados_tiempo_ms CHECK (tiempo_ms IS NULL OR tiempo_ms > 0),
  promedio_previo_ms BIGINT
    CONSTRAINT chk_resultados_promedio_ms CHECK (promedio_previo_ms IS NULL OR promedio_previo_ms >= 0),
  estado_participacion TEXT NOT NULL DEFAULT 'CLASIFICADO'
    CONSTRAINT chk_resultados_estado_part CHECK (
      estado_participacion IN ('CLASIFICADO', 'DNF', 'DNS', 'PENDIENTE')
    ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_resultados_evento_usuario UNIQUE (evento_id, usuario_id)
);

CREATE INDEX IF NOT EXISTS idx_resultados_evento_id ON public.resultados_eventos(evento_id);
CREATE INDEX IF NOT EXISTS idx_resultados_usuario_id ON public.resultados_eventos(usuario_id);
CREATE INDEX IF NOT EXISTS idx_resultados_ranking_ms ON public.resultados_eventos(evento_id, modalidad, tiempo_ms ASC NULLS LAST);

-- ==============================================================================
-- 4. EXTENSIÓN Y RETROCOMPATIBILIDAD DE TABLAS EXISTENTES
--    (participantes_simulacion y tiempos_historicos soportan evento_id y tiempo_ms)
-- ==============================================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'participantes_simulacion') THEN
    ALTER TABLE public.participantes_simulacion
      ADD COLUMN IF NOT EXISTS evento_id UUID REFERENCES public.eventos(id) ON DELETE SET NULL,
      ADD COLUMN IF NOT EXISTS modalidad TEXT,
      ADD COLUMN IF NOT EXISTS tiempo_ms BIGINT,
      ADD COLUMN IF NOT EXISTS promedio_previo_ms BIGINT;

    -- Backfill de tiempo_ms desde tiempo_resultado_segundos si aún no tiene valor
    UPDATE public.participantes_simulacion
    SET tiempo_ms = (tiempo_resultado_segundos::BIGINT * 1000)
    WHERE tiempo_ms IS NULL
      AND tiempo_resultado_segundos IS NOT NULL
      AND tiempo_resultado_segundos > 0;

    UPDATE public.participantes_simulacion
    SET promedio_previo_ms = (promedio_previo_segundos::BIGINT * 1000)
    WHERE promedio_previo_ms IS NULL
      AND promedio_previo_segundos IS NOT NULL
      AND promedio_previo_segundos > 0;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'tiempos_historicos') THEN
    ALTER TABLE public.tiempos_historicos
      ADD COLUMN IF NOT EXISTS evento_id UUID REFERENCES public.eventos(id) ON DELETE SET NULL,
      ADD COLUMN IF NOT EXISTS modalidad TEXT DEFAULT 'INDIVIDUAL_M',
      ADD COLUMN IF NOT EXISTS tiempo_ms BIGINT;

    -- Backfill de tiempo_ms desde tiempo_segundos si aún no tiene valor
    UPDATE public.tiempos_historicos
    SET tiempo_ms = (tiempo_segundos::BIGINT * 1000)
    WHERE tiempo_ms IS NULL
      AND tiempo_segundos IS NOT NULL
      AND tiempo_segundos > 0;
  END IF;
END $$;

-- ==============================================================================
-- 5. MIGRACIÓN IDEMPOTENTE DE SIMULACIONES EXISTENTES HACIA public.eventos
--    Sincroniza tabla_liberada, heats_liberados y estado para evitar desfases
-- ==============================================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'simulaciones') THEN
    INSERT INTO public.eventos (
      id,
      nombre,
      tipo,
      estado,
      fecha_evento,
      modalidades_activas,
      tabla_liberada,
      heats_liberados,
      created_at
    )
    SELECT
      s.id,
      s.nombre,
      'SIMULACRO',
      CASE
        WHEN s.estado = 'FINALIZADA' THEN 'FINALIZADO'
        WHEN s.estado = 'EN_CURSO' THEN 'INSCRIPCIONES_CERRADAS'
        ELSE 'INSCRIPCIONES_ABIERTAS'
      END,
      COALESCE(s.fecha_creacion, now()),
      '["INDIVIDUAL_M", "INDIVIDUAL_F", "DUPLA_M", "DUPLA_F", "DUPLA_MIXTA"]'::jsonb,
      COALESCE(s.tabla_liberada, s.estado = 'FINALIZADA', false),
      COALESCE(s.heats_liberados, false),
      COALESCE(s.fecha_creacion, now())
    FROM public.simulaciones s
    ON CONFLICT (id) DO UPDATE
      SET tabla_liberada = COALESCE(EXCLUDED.tabla_liberada, public.eventos.tabla_liberada),
          heats_liberados = COALESCE(EXCLUDED.heats_liberados, public.eventos.heats_liberados),
          estado = EXCLUDED.estado,
          updated_at = now();
  END IF;
END $$;

-- ==============================================================================
-- 6. POLÍTICAS DE SEGURIDAD RLS (ROW LEVEL SECURITY)
-- ==============================================================================

-- 6.1 RLS para public.eventos
ALTER TABLE public.eventos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Lectura publica y autenticada de eventos" ON public.eventos;
CREATE POLICY "Lectura publica y autenticada de eventos"
  ON public.eventos
  FOR SELECT
  TO authenticated, anon
  USING (true);

DROP POLICY IF EXISTS "Admins gestionan eventos" ON public.eventos;
CREATE POLICY "Admins gestionan eventos"
  ON public.eventos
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

DROP POLICY IF EXISTS "Service role acceso total eventos" ON public.eventos;
CREATE POLICY "Service role acceso total eventos"
  ON public.eventos
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- 6.2 RLS para public.inscripciones_eventos
ALTER TABLE public.inscripciones_eventos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Usuarios autenticados leen inscripciones" ON public.inscripciones_eventos;
CREATE POLICY "Usuarios autenticados leen inscripciones"
  ON public.inscripciones_eventos
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Atletas se inscriben a si mismos en eventos abiertos" ON public.inscripciones_eventos;
CREATE POLICY "Atletas se inscriben a si mismos en eventos abiertos"
  ON public.inscripciones_eventos
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = usuario_id
    AND EXISTS (
      SELECT 1 FROM public.eventos e
      WHERE e.id = evento_id
        AND e.estado = 'INSCRIPCIONES_ABIERTAS'
    )
  );

DROP POLICY IF EXISTS "Atletas actualizan su propia inscripcion en eventos abiertos" ON public.inscripciones_eventos;
CREATE POLICY "Atletas actualizan su propia inscripcion en eventos abiertos"
  ON public.inscripciones_eventos
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = usuario_id)
  WITH CHECK (auth.uid() = usuario_id);

DROP POLICY IF EXISTS "Admins gestionan todas las inscripciones" ON public.inscripciones_eventos;
CREATE POLICY "Admins gestionan todas las inscripciones"
  ON public.inscripciones_eventos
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

DROP POLICY IF EXISTS "Service role acceso total inscripciones_eventos" ON public.inscripciones_eventos;
CREATE POLICY "Service role acceso total inscripciones_eventos"
  ON public.inscripciones_eventos
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- 6.3 RLS para public.resultados_eventos
ALTER TABLE public.resultados_eventos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Lectura de resultados para autenticados" ON public.resultados_eventos;
CREATE POLICY "Lectura de resultados para autenticados"
  ON public.resultados_eventos
  FOR SELECT
  TO authenticated, anon
  USING (true);

DROP POLICY IF EXISTS "Admins gestionan resultados de eventos" ON public.resultados_eventos;
CREATE POLICY "Admins gestionan resultados de eventos"
  ON public.resultados_eventos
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

DROP POLICY IF EXISTS "Service role acceso total resultados_eventos" ON public.resultados_eventos;
CREATE POLICY "Service role acceso total resultados_eventos"
  ON public.resultados_eventos
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

COMMIT;
