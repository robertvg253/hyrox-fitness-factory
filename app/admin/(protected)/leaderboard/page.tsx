import { createClient } from '@/src/utils/supabase/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import LeaderboardOficialClient, {
  AtletaLeaderboardItem,
} from './LeaderboardOficialClient'
import { ShieldCheck, ArrowLeft, AlertCircle } from 'lucide-react'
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

function inferirModalidadDesdeCategoria(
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
  searchParams?: Promise<{ eventoId?: string }>
}

export default async function LeaderboardPage({ searchParams }: PageProps) {
  const resolvedSearch = searchParams ? await searchParams : {}
  const initialEventoId = resolvedSearch?.eventoId || null

  const supabase = await createClient()

  // 1. Validar autenticación de administrador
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

  // 2. ÚNICA FUENTE DE VERDAD: Consultar todos los eventos desde public.eventos (excluyendo ARCHIVADO)
  const { data: eventosData } = await supabaseAdmin
    .from('eventos')
    .select('*')
    .neq('estado', 'ARCHIVADO')
    .order('created_at', { ascending: false })

  const eventosList: Evento[] = (eventosData || []).map((ev: any) => ({
    id: ev.id,
    nombre: ev.nombre,
    tipo: ev.tipo === 'TEST' ? 'TEST' : 'SIMULACRO',
    estado: ev.estado || 'BORRADOR',
    fecha_evento: ev.fecha_evento || ev.created_at || null,
    modalidades_activas: Array.isArray(ev.modalidades_activas)
      ? ev.modalidades_activas
      : ALL_MODALIDADES,
    descripcion: ev.descripcion || null,
    tabla_liberada: Boolean(ev.tabla_liberada),
    heats_liberados: Boolean(ev.heats_liberados),
    created_at: ev.created_at,
  }))

  // 3. Obtener todas las categorías oficiales
  const { data: categoriasData } = await supabaseAdmin
    .from('categorias')
    .select('id, nombre, tipo')
    .order('nombre', { ascending: true })

  const categorias: Categoria[] = (categoriasData || []) as Categoria[]
  const catMap = new Map(categorias.map((c) => [c.id, c]))

  // 4. Obtener usuarios y tiempos históricos para promedios previos en milisegundos
  const { data: usuariosData } = await supabaseAdmin
    .from('usuarios')
    .select('id, nombres, cedula, email')

  const usuariosMap = new Map<string, { id: string; nombres: string; cedula?: string }>()
  usuariosData?.forEach((u: any) => {
    usuariosMap.set(u.id, {
      id: u.id,
      nombres: u.nombres || 'Atleta Sin Nombre',
      cedula: u.cedula || undefined,
    })
  })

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

  // 5. Consolidar participantes y resultados por (evento_id, usuario_id) sin pérdida de campos
  interface RawConsolidatedRecord {
    id: string
    eventoId: string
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

  const consolidatedMap = new Map<string, RawConsolidatedRecord>()

  const mergeRecord = (
    eventoId: string,
    usuarioId: string,
    partial: Partial<RawConsolidatedRecord> & { id: string }
  ) => {
    const key = `${eventoId}:${usuarioId}`
    const existing = consolidatedMap.get(key)
    if (!existing) {
      consolidatedMap.set(key, {
        id: partial.id,
        eventoId,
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
      consolidatedMap.set(key, {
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

  const { data: resultadosData } = await supabaseAdmin
    .from('resultados_eventos')
    .select('*')

  const { data: inscripcionesData } = await supabaseAdmin
    .from('inscripciones_eventos')
    .select('*')

  const { data: participantesData } = await supabaseAdmin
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

  resultadosData?.forEach((r: any) => {
    if (!r.evento_id || !r.usuario_id) return
    mergeRecord(r.evento_id, r.usuario_id, {
      id: r.id,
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

  participantesData?.forEach((p: any) => {
    const targetEventoId = p.evento_id || p.simulacion_id
    if (!targetEventoId || !p.usuario_id) return
    const catRel = Array.isArray(p.categorias) ? p.categorias[0] : p.categorias
    const catObj = p.categoria_id ? catMap.get(p.categoria_id) || catRel : catRel

    mergeRecord(targetEventoId, p.usuario_id, {
      id: p.id,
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

  inscripcionesData?.forEach((ins: any) => {
    if (!ins.evento_id || !ins.usuario_id) return
    mergeRecord(ins.evento_id, ins.usuario_id, {
      id: ins.id,
      dorsal: ins.dorsal,
      heatAsignado: ins.heat_asignado,
      salidaAsignada: ins.salida_asignada,
      partnerNombres: ins.partner_nombres,
      modalidadDirecta: ins.modalidad,
      tiempoMs: null,
    })
  })

  const itemsPorEvento: Record<string, AtletaLeaderboardItem[]> = {}

  consolidatedMap.forEach((rec) => {
    const usr = usuariosMap.get(rec.usuarioId)
    const testsMs = tiemposMsMap.get(rec.usuarioId) || []
    const sumaMs = testsMs.reduce((acc, v) => acc + v, 0)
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
      inferirModalidadDesdeCategoria(
        rec.categoriaNombre,
        rec.categoriaTipoRaw,
        rec.partnerNombres,
        rec.modalidadDirecta
      )

    const list = itemsPorEvento[rec.eventoId] || []
    list.push({
      id: `${rec.eventoId}-${rec.usuarioId}`,
      eventoId: rec.eventoId,
      usuarioId: rec.usuarioId,
      dorsal: rec.dorsal || null,
      posicion: null,
      nombres: usr?.nombres || 'Atleta Sin Nombre',
      partnerNombres: rec.partnerNombres?.trim() || null,
      cedula: usr?.cedula,
      modalidad,
      categoriaId: rec.categoriaId || modalidad,
      categoriaNombre,
      categoriaTipo,
      heatAsignado: rec.heatAsignado?.trim() || 'Sin Asignar',
      salidaAsignada: rec.salidaAsignada?.trim() || null,
      promedioMs: promMs,
      promedioFormato: formatMsToTime(promMs),
      tiempoMs: resultadoMs,
      tiempoFormato: resultadoMs ? formatMsToTime(resultadoMs) : null,
      diferenciaMs: diffMs,
      diferenciaTexto: formatDiffMs(diffMs),
    })
    itemsPorEvento[rec.eventoId] = list
  })

  return (
    <div className="p-6 md:p-8 space-y-8 max-w-7xl mx-auto">
      {/* Header de la Vista */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Link
              href="/admin/dashboard"
              className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Volver al Dashboard</span>
            </Link>
            <span className="text-zinc-600">/</span>
            <span className="px-2.5 py-0.5 rounded-lg bg-[#02D7E5]/10 border border-[#02D7E5]/30 text-[#02D7E5] font-bold text-[10px] uppercase tracking-widest">
              Leaderboard Multi-Evento
            </span>
          </div>

          <h1 className="text-3xl font-bold text-white tracking-tight mt-1">
            Leaderboard Oficial (Precisión en Milisegundos)
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Selector dinámico de Tests y Simulacros (activos e históricos), filtrable por tipo y modalidad, ordenado estrictamente por tiempo_ms ASC.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-zinc-950/80 border border-zinc-800 text-xs font-semibold text-zinc-300">
            <ShieldCheck className="w-4 h-4 text-[#02D7E5]" />
            <span>HH:MM:SS.mmm</span>
          </div>
        </div>
      </header>

      {eventosList.length === 0 ? (
        <div className="p-5 rounded-3xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs text-zinc-300 space-y-1">
            <p className="font-bold text-white text-sm">
              No hay ningún evento registrado
            </p>
            <p className="text-zinc-400">
              Crea un Test o Simulacro en el Gestor Multi-Evento para consultar y publicar el Leaderboard.
            </p>
            <div className="pt-2">
              <Link
                href="/admin/eventos"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 text-black font-bold text-xs hover:bg-amber-400 transition-colors"
              >
                Ir a Gestión de Eventos
              </Link>
            </div>
          </div>
        </div>
      ) : (
        <LeaderboardOficialClient
          eventos={eventosList}
          initialEventoId={initialEventoId || eventosList[0]?.id || null}
          categorias={categorias}
          itemsPorEvento={itemsPorEvento}
        />
      )}
    </div>
  )
}
