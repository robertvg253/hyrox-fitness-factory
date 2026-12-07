import { createClient } from '@/src/utils/supabase/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, AlertCircle } from 'lucide-react'
import EventoWorkspaceClient, {
  ParticipanteWorkspaceItem,
  AtletaDirectorioSimple,
} from './EventoWorkspaceClient'
import {
  Categoria,
  Evento,
  ModalidadEvento,
  MODALIDADES_EVENTO,
  MODALIDADES_LABELS,
} from '@/src/types'
import { formatMsToTime, formatDiffMs, resolveTiempoMs } from '@/src/utils/time'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const ALL_MODALIDADES: ModalidadEvento[] = MODALIDADES_EVENTO.map((m) => m.code)

function inferirModalidadWorkspace(
  nombreCategoria: string | null,
  tipoCategoria: string | null,
  partnerNombres: string | null,
  modalidadDirecta?: string | null
): {
  modalidad: ModalidadEvento
  categoriaNombre: string
  categoriaTipo: 'individual' | 'dupla'
} {
  if (
    modalidadDirecta &&
    ALL_MODALIDADES.includes(modalidadDirecta as ModalidadEvento)
  ) {
    const mod = modalidadDirecta as ModalidadEvento
    const esDupla = mod.startsWith('DUPLA_') || Boolean(partnerNombres?.trim())
    return {
      modalidad: mod,
      categoriaNombre: nombreCategoria || MODALIDADES_LABELS[mod],
      categoriaTipo: esDupla ? 'dupla' : 'individual',
    }
  }

  const n = (nombreCategoria || '').toLowerCase()
  const t = (tipoCategoria || '').toLowerCase()
  const esDupla =
    t === 'dupla' ||
    t === 'duplas' ||
    n.includes('dupla') ||
    Boolean(partnerNombres?.trim())

  if (esDupla) {
    if (n.includes('mixt')) {
      return {
        modalidad: 'DUPLA_MIXTA',
        categoriaNombre: nombreCategoria || MODALIDADES_LABELS.DUPLA_MIXTA,
        categoriaTipo: 'dupla',
      }
    }
    if (n.includes('fem') || n.includes('mujer')) {
      return {
        modalidad: 'DUPLA_F',
        categoriaNombre: nombreCategoria || MODALIDADES_LABELS.DUPLA_F,
        categoriaTipo: 'dupla',
      }
    }
    return {
      modalidad: 'DUPLA_M',
      categoriaNombre: nombreCategoria || MODALIDADES_LABELS.DUPLA_M,
      categoriaTipo: 'dupla',
    }
  }

  if (n.includes('fem') || n.includes('mujer')) {
    return {
      modalidad: 'INDIVIDUAL_F',
      categoriaNombre: nombreCategoria || MODALIDADES_LABELS.INDIVIDUAL_F,
      categoriaTipo: 'individual',
    }
  }

  return {
    modalidad: 'INDIVIDUAL_M',
    categoriaNombre: nombreCategoria || MODALIDADES_LABELS.INDIVIDUAL_M,
    categoriaTipo: 'individual',
  }
}

interface PageProps {
  params: Promise<{ id: string }>
}

export default async function EventoDetalleAdminPage({ params }: PageProps) {
  const { id } = await params

  if (!id) {
    redirect('/admin/eventos')
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/admin/login')
  }

  const supabaseAdmin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  // 1. ÚNICA FUENTE DE VERDAD: Consultar el evento en public.eventos
  const { data: evData, error: evError } = await supabaseAdmin
    .from('eventos')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  if (evError || !evData) {
    return (
      <div className="p-6 md:p-8 max-w-4xl mx-auto space-y-6">
        <Link
          href="/admin/eventos"
          className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Volver a Gestión de Eventos</span>
        </Link>

        <div className="p-8 rounded-3xl bg-zinc-950 border border-white/10 text-center space-y-3">
          <AlertCircle className="w-10 h-10 text-amber-400 mx-auto" />
          <h1 className="text-2xl font-bold text-white">Evento no encontrado</h1>
          <p className="text-xs text-zinc-400">
            El evento solicitado no existe en public.eventos.
          </p>
        </div>
      </div>
    )
  }

  const evento: Evento = {
    id: evData.id,
    nombre: evData.nombre,
    tipo: evData.tipo === 'TEST' ? 'TEST' : 'SIMULACRO',
    estado: evData.estado || 'BORRADOR',
    fecha_evento: evData.fecha_evento || evData.created_at || null,
    modalidades_activas: Array.isArray(evData.modalidades_activas)
      ? evData.modalidades_activas
      : ALL_MODALIDADES,
    configuracion_heats: Array.isArray(evData.configuracion_heats)
      ? evData.configuracion_heats
      : [],
    descripcion: evData.descripcion || null,
    tabla_liberada: Boolean(evData.tabla_liberada),
    heats_liberados: Boolean(evData.heats_liberados),
    created_at: evData.created_at,
  }

  // 2. Obtener categorías legacy y directorio de atletas
  const { data: categoriasData } = await supabaseAdmin
    .from('categorias')
    .select('id, nombre, tipo')
    .order('nombre', { ascending: true })

  const categorias: Categoria[] = (categoriasData || []) as Categoria[]
  const catMap = new Map(categorias.map((c) => [c.id, c]))

  const { data: usuariosData } = await supabaseAdmin
    .from('usuarios')
    .select('id, nombres, cedula, email, rol')
    .order('nombres', { ascending: true })

  const directorioAtletas: AtletaDirectorioSimple[] = (usuariosData || []).map(
    (u: any) => ({
      id: u.id,
      nombres: u.nombres || 'Atleta Sin Nombre',
      cedula: u.cedula || undefined,
      email: u.email || undefined,
    })
  )
  const usuariosMap = new Map(directorioAtletas.map((a) => [a.id, a]))

  // 3. Obtener tiempos históricos de todos los atletas para calcular promedios previos en ms
  const { data: todosTiempos } = await supabaseAdmin
    .from('tiempos_historicos')
    .select('usuario_id, tiempo_segundos, tiempo_ms')

  const tiemposMsMap = new Map<string, number[]>()
  todosTiempos?.forEach((t: any) => {
    const ms = resolveTiempoMs(t.tiempo_ms, t.tiempo_segundos)
    if (t.usuario_id && ms && ms > 0) {
      const list = tiemposMsMap.get(t.usuario_id) || []
      list.push(ms)
      tiemposMsMap.set(t.usuario_id, list)
    }
  })

  // 4. Consolidar exclusivamente los participantes e inscritos de ESTE evento (id)
  interface RawEventParticipant {
    usuarioId: string
    dorsal: string | null
    heatAsignado: string | null
    salidaAsignada: string | null
    partnerNombres: string | null
    categoriaId: string | null
    categoriaNombre: string | null
    categoriaTipoRaw: string | null
    modalidadDirecta: string | null
    tiempoMs: number | null
    promedioPrevioMs: number | null
  }

  const partMap = new Map<string, RawEventParticipant>()

  const mergeParticipant = (
    usuarioId: string,
    partial: Partial<RawEventParticipant>
  ) => {
    const existing = partMap.get(usuarioId)
    if (!existing) {
      partMap.set(usuarioId, {
        usuarioId,
        dorsal: partial.dorsal ?? null,
        heatAsignado: partial.heatAsignado ?? null,
        salidaAsignada: partial.salidaAsignada ?? null,
        partnerNombres: partial.partnerNombres ?? null,
        categoriaId: partial.categoriaId ?? null,
        categoriaNombre: partial.categoriaNombre ?? null,
        categoriaTipoRaw: partial.categoriaTipoRaw ?? null,
        modalidadDirecta: partial.modalidadDirecta ?? null,
        tiempoMs:
          typeof partial.tiempoMs === 'number' && partial.tiempoMs > 0
            ? partial.tiempoMs
            : null,
        promedioPrevioMs:
          typeof partial.promedioPrevioMs === 'number' &&
          partial.promedioPrevioMs > 0
            ? partial.promedioPrevioMs
            : null,
      })
    } else {
      partMap.set(usuarioId, {
        ...existing,
        dorsal: existing.dorsal || partial.dorsal || null,
        heatAsignado: existing.heatAsignado || partial.heatAsignado || null,
        salidaAsignada: existing.salidaAsignada || partial.salidaAsignada || null,
        partnerNombres: existing.partnerNombres || partial.partnerNombres || null,
        categoriaId: existing.categoriaId || partial.categoriaId || null,
        categoriaNombre:
          existing.categoriaNombre || partial.categoriaNombre || null,
        categoriaTipoRaw:
          existing.categoriaTipoRaw || partial.categoriaTipoRaw || null,
        modalidadDirecta:
          existing.modalidadDirecta || partial.modalidadDirecta || null,
        tiempoMs:
          existing.tiempoMs && existing.tiempoMs > 0
            ? existing.tiempoMs
            : typeof partial.tiempoMs === 'number' && partial.tiempoMs > 0
            ? partial.tiempoMs
            : null,
        promedioPrevioMs:
          existing.promedioPrevioMs && existing.promedioPrevioMs > 0
            ? existing.promedioPrevioMs
            : typeof partial.promedioPrevioMs === 'number' &&
              partial.promedioPrevioMs > 0
            ? partial.promedioPrevioMs
            : null,
      })
    }
  }

  // A. Inscripciones de este evento
  const { data: inscripcionesEv } = await supabaseAdmin
    .from('inscripciones_eventos')
    .select('*')
    .eq('evento_id', evento.id)

  inscripcionesEv?.forEach((ins: any) => {
    if (!ins.usuario_id) return
    mergeParticipant(ins.usuario_id, {
      dorsal: ins.dorsal,
      heatAsignado: ins.heat_asignado,
      salidaAsignada: ins.salida_asignada,
      partnerNombres: ins.partner_nombres,
      modalidadDirecta: ins.modalidad,
    })
  })

  // B. Resultados de este evento
  const { data: resultadosEv } = await supabaseAdmin
    .from('resultados_eventos')
    .select('*')
    .eq('evento_id', evento.id)

  resultadosEv?.forEach((r: any) => {
    if (!r.usuario_id) return
    mergeParticipant(r.usuario_id, {
      dorsal: r.dorsal,
      heatAsignado: r.heat_asignado,
      salidaAsignada: r.salida_asignada,
      partnerNombres: r.partner_nombres,
      modalidadDirecta: r.modalidad,
      tiempoMs: typeof r.tiempo_ms === 'number' ? r.tiempo_ms : null,
      promedioPrevioMs:
        typeof r.promedio_previo_ms === 'number' ? r.promedio_previo_ms : null,
    })
  })

  // C. Participantes legacy vinculados a este evento (por simulacion_id o evento_id)
  const { data: participantesSim } = await supabaseAdmin
    .from('participantes_simulacion')
    .select(`
      id,
      simulacion_id,
      evento_id,
      usuario_id,
      dorsal,
      heat_asignado,
      salida_asignada,
      tiempo_resultado_segundos,
      tiempo_ms,
      promedio_previo_segundos,
      promedio_previo_ms,
      partner_nombres,
      modalidad,
      categoria_id,
      categorias:categoria_id (
        id,
        nombre,
        tipo
      )
    `)
    .or(`simulacion_id.eq.${evento.id},evento_id.eq.${evento.id}`)

  participantesSim?.forEach((p: any) => {
    if (!p.usuario_id) return
    const catRel = Array.isArray(p.categorias) ? p.categorias[0] : p.categorias
    const catObj = p.categoria_id ? catMap.get(p.categoria_id) || catRel : catRel

    mergeParticipant(p.usuario_id, {
      dorsal: p.dorsal,
      heatAsignado: p.heat_asignado,
      salidaAsignada: p.salida_asignada,
      partnerNombres: p.partner_nombres,
      categoriaId: p.categoria_id || catRel?.id || null,
      categoriaNombre: catRel?.nombre || catObj?.nombre || null,
      categoriaTipoRaw: catRel?.tipo || catObj?.tipo || null,
      modalidadDirecta: p.modalidad || null,
      tiempoMs: resolveTiempoMs(p.tiempo_ms, p.tiempo_resultado_segundos),
      promedioPrevioMs: resolveTiempoMs(
        p.promedio_previo_ms,
        p.promedio_previo_segundos
      ),
    })
  })

  // 5. Construir lista tipada de participantes para el Workspace del Evento
  const participantes: ParticipanteWorkspaceItem[] = Array.from(
    partMap.values()
  ).map((rec) => {
    const usr = usuariosMap.get(rec.usuarioId)
    const testsMs = tiemposMsMap.get(rec.usuarioId) || []
    const sumaMs = testsMs.reduce((a, b) => a + b, 0)
    const promCalculadoMs =
      testsMs.length > 0 ? Math.round(sumaMs / testsMs.length) : 0

    const promMs =
      typeof rec.promedioPrevioMs === 'number' && rec.promedioPrevioMs > 0
        ? rec.promedioPrevioMs
        : promCalculadoMs

    const resultadoMs =
      typeof rec.tiempoMs === 'number' && rec.tiempoMs > 0 ? rec.tiempoMs : null

    const diffMs = resultadoMs !== null && promMs > 0 ? resultadoMs - promMs : null

    const { modalidad, categoriaNombre, categoriaTipo } =
      inferirModalidadWorkspace(
        rec.categoriaNombre,
        rec.categoriaTipoRaw,
        rec.partnerNombres,
        rec.modalidadDirecta
      )

    return {
      id: `${evento.id}-${rec.usuarioId}`,
      usuarioId: rec.usuarioId,
      nombres: usr?.nombres || 'Atleta Sin Nombre',
      cedula: usr?.cedula,
      email: usr?.email,
      dorsal: rec.dorsal || null,
      partnerNombres: rec.partnerNombres?.trim() || null,
      modalidad,
      categoriaNombre,
      categoriaTipo,
      heatAsignado: rec.heatAsignado?.trim() || null,
      salidaAsignada: rec.salidaAsignada?.trim() || null,
      promedioMs: promMs,
      promedioFormato: formatMsToTime(promMs),
      tiempoMs: resultadoMs,
      tiempoFormato: resultadoMs ? formatMsToTime(resultadoMs) : null,
      diferenciaMs: diffMs,
      diferenciaTexto: formatDiffMs(diffMs),
    }
  })

  // Ordenar por promedio previo (más rápidos primero)
  participantes.sort((a, b) => {
    if (!a.promedioMs && b.promedioMs) return 1
    if (a.promedioMs && !b.promedioMs) return -1
    if (a.promedioMs !== b.promedioMs) return a.promedioMs - b.promedioMs
    return a.nombres.localeCompare(b.nombres)
  })

  return (
    <div className="p-6 md:p-8 max-w-7xl mx-auto">
      <EventoWorkspaceClient
        evento={evento}
        participantes={participantes}
        directorioAtletas={directorioAtletas}
      />
    </div>
  )
}
