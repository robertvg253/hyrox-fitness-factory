import { redirect } from 'next/navigation'
import Link from 'next/link'
import {
  verificarAdminAutenticado,
  getSupabaseAdminClient,
} from '@/src/lib/admin-auth'
import LeaderboardOficialClient, {
  AtletaLeaderboardItem,
} from './LeaderboardOficialClient'
import { ShieldCheck, ArrowLeft, AlertCircle } from 'lucide-react'
import {
  Categoria,
  Evento,
  ModalidadEvento,
  MODALIDADES_EVENTO,
} from '@/src/types'
import { resolveTiempoMs } from '@/src/utils/time'
import {
  agruparRegistrosPorEquipo,
  inferirModalidadOficial,
  RawParticipanteAgrupable,
} from '@/src/lib/duplas-grouping'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const ALL_MODALIDADES: ModalidadEvento[] = MODALIDADES_EVENTO.map((m) => m.code)

interface PageProps {
  searchParams?: Promise<{ eventoId?: string }>
}

export default async function LeaderboardPage({ searchParams }: PageProps) {
  const resolvedSearch = searchParams ? await searchParams : {}
  const initialEventoId = resolvedSearch?.eventoId || null

  // 1. Validar autenticación y rol de administrador
  const auth = await verificarAdminAutenticado()
  if (!auth.ok) {
    redirect('/admin/login')
  }

  const supabaseAdmin = getSupabaseAdminClient()

  // 2. Consultar eventos, categorías, usuarios, tiempos, inscripciones, resultados e invitaciones aceptadas
  const [
    { data: eventosData },
    { data: categoriasData },
    { data: usuariosData },
    { data: todosTiempos },
    { data: resultadosData },
    { data: inscripcionesData },
    { data: participantesData },
    { data: invitacionesAceptadas },
  ] = await Promise.all([
    supabaseAdmin
      .from('eventos')
      .select('*')
      .neq('estado', 'ARCHIVADO')
      .order('created_at', { ascending: false }),
    supabaseAdmin
      .from('categorias')
      .select('id, nombre, tipo')
      .order('nombre', { ascending: true }),
    supabaseAdmin.from('usuarios').select('id, nombres, cedula, email'),
    supabaseAdmin
      .from('tiempos_historicos')
      .select('usuario_id, tiempo_segundos, tiempo_ms'),
    supabaseAdmin.from('resultados_eventos').select('*'),
    supabaseAdmin.from('inscripciones_eventos').select('*'),
    supabaseAdmin.from('participantes_simulacion').select(`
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
    `),
    supabaseAdmin
      .from('invitaciones_duplas')
      .select('equipo_id, remitente_id')
      .eq('estado', 'ACEPTADA')
      .not('equipo_id', 'is', null),
  ])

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

  const categorias: Categoria[] = (categoriasData || []) as Categoria[]
  const catMap = new Map(categorias.map((c) => [c.id, c]))

  const usuariosMap = new Map<
    string,
    { id: string; nombres: string; cedula?: string; email?: string }
  >()
  usuariosData?.forEach((u: any) => {
    usuariosMap.set(u.id, {
      id: u.id,
      nombres: u.nombres || 'Atleta Sin Nombre',
      cedula: u.cedula || undefined,
      email: u.email || undefined,
    })
  })

  const tiemposMsMap = new Map<string, number[]>()
  todosTiempos?.forEach((t: any) => {
    const ms = resolveTiempoMs(t.tiempo_ms, t.tiempo_segundos)
    if (t.usuario_id && ms && ms > 0) {
      const list = tiemposMsMap.get(t.usuario_id) || []
      list.push(ms)
      tiemposMsMap.set(t.usuario_id, list)
    }
  })

  const remitentesPorEquipo = new Map<string, string>()
  invitacionesAceptadas?.forEach((inv: any) => {
    if (inv.equipo_id && inv.remitente_id) {
      remitentesPorEquipo.set(inv.equipo_id, inv.remitente_id)
    }
  })

  // 3. Consolidar por (evento_id, usuario_id) antes de agrupar duplas por equipo_id
  interface RawConsolidatedRecord {
    id: string
    eventoId: string
    usuarioId: string
    equipoId: string | null
    partnerUsuarioId: string | null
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
    createdAt: string | null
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
        equipoId: partial.equipoId ?? null,
        partnerUsuarioId: partial.partnerUsuarioId ?? null,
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
        createdAt: partial.createdAt ?? null,
      })
    } else {
      consolidatedMap.set(key, {
        ...existing,
        equipoId: existing.equipoId || partial.equipoId || null,
        partnerUsuarioId:
          existing.partnerUsuarioId || partial.partnerUsuarioId || null,
        dorsal: existing.dorsal || partial.dorsal || null,
        heatAsignado: existing.heatAsignado || partial.heatAsignado || null,
        salidaAsignada:
          existing.salidaAsignada || partial.salidaAsignada || null,
        partnerNombres:
          existing.partnerNombres || partial.partnerNombres || null,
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
        createdAt: existing.createdAt || partial.createdAt || null,
      })
    }
  }

  inscripcionesData?.forEach((ins: any) => {
    if (!ins.evento_id || !ins.usuario_id || ins.estado === 'CANCELADA') return
    mergeRecord(ins.evento_id, ins.usuario_id, {
      id: ins.id,
      equipoId: ins.equipo_id || null,
      partnerUsuarioId: ins.partner_usuario_id || null,
      dorsal: ins.dorsal,
      heatAsignado: ins.heat_asignado,
      salidaAsignada: ins.salida_asignada,
      partnerNombres: ins.partner_nombres,
      modalidadDirecta: ins.modalidad,
      tiempoMs: null,
      createdAt: ins.created_at || null,
    })
  })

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
      createdAt: r.created_at || null,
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

  // 4. Agrupar duplas por (eventoId, equipoId) en 1 solo equipo competitivo ordenado [Remitente] & [Destinatario]
  const registrosPlanos: RawParticipanteAgrupable[] = Array.from(
    consolidatedMap.values()
  ).map((rec) => {
    const testsMs = tiemposMsMap.get(rec.usuarioId) || []
    const sumaMs = testsMs.reduce((acc, v) => acc + v, 0)
    const promCalculadoMs =
      testsMs.length > 0 ? Math.round(sumaMs / testsMs.length) : 0
    const promMs =
      typeof rec.promedioPrevioMs === 'number' && rec.promedioPrevioMs > 0
        ? rec.promedioPrevioMs
        : promCalculadoMs

    const { modalidad, categoriaNombre, categoriaTipo } =
      inferirModalidadOficial(
        rec.categoriaNombre,
        rec.categoriaTipoRaw,
        rec.partnerNombres,
        rec.modalidadDirecta
      )

    return {
      id: rec.id,
      eventoId: rec.eventoId,
      usuarioId: rec.usuarioId,
      equipoId: rec.equipoId,
      partnerUsuarioId: rec.partnerUsuarioId,
      partnerNombres: rec.partnerNombres,
      dorsal: rec.dorsal,
      heatAsignado: rec.heatAsignado,
      salidaAsignada: rec.salidaAsignada,
      modalidad,
      categoriaId: rec.categoriaId || modalidad,
      categoriaNombre,
      categoriaTipo,
      tiempoMs:
        typeof rec.tiempoMs === 'number' && rec.tiempoMs > 0
          ? rec.tiempoMs
          : null,
      promedioMs: promMs,
      createdAt: rec.createdAt,
    }
  })

  const agrupados = agruparRegistrosPorEquipo({
    registros: registrosPlanos,
    usuariosMap,
    remitentesPorEquipo,
  })

  const itemsPorEvento: Record<string, AtletaLeaderboardItem[]> = {}
  agrupados.forEach((g) => {
    const list = itemsPorEvento[g.eventoId] || []
    list.push({
      id: g.id,
      eventoId: g.eventoId,
      equipoId: g.equipoId,
      usuarioId: g.usuarioId,
      partnerUsuarioId: g.partnerUsuarioId,
      dorsal: g.dorsal,
      posicion: null,
      nombres: g.nombres,
      partnerNombres: g.partnerNombres,
      cedula: g.cedula,
      partnerCedula: g.partnerCedula,
      cedulasTexto: g.cedulasTexto,
      modalidad: g.modalidad,
      categoriaId: g.categoriaId,
      categoriaNombre: g.categoriaNombre,
      categoriaTipo: g.categoriaTipo,
      heatAsignado: g.heatAsignado || 'Sin Asignar',
      salidaAsignada: g.salidaAsignada,
      promedioMs: g.promedioMs,
      promedioFormato: g.promedioFormato,
      tiempoMs: g.tiempoMs,
      tiempoFormato: g.tiempoFormato,
      diferenciaMs: g.diferenciaMs,
      diferenciaTexto: g.diferenciaTexto,
    })
    itemsPorEvento[g.eventoId] = list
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
