import { createClient } from '@/src/utils/supabase/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { AlertCircle, ArrowLeft } from 'lucide-react'
import LeaderboardPublicoClient, {
  AtletaPublicoItem,
} from './LeaderboardPublicoClient'
import {
  Categoria,
  Evento,
  ModalidadEvento,
  MODALIDADES_EVENTO,
} from '@/src/types'
import { formatMsToTime, resolveTiempoMs } from '@/src/utils/time'
import {
  agruparRegistrosPorEquipo,
  inferirModalidadOficial,
  RawParticipanteAgrupable,
} from '@/src/lib/duplas-grouping'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const ALL_MODALIDADES: ModalidadEvento[] = MODALIDADES_EVENTO.map((m) => m.code)

interface PageProps {
  params: Promise<{ id: string }>
}

export default async function LeaderboardPublicoPage({ params }: PageProps) {
  const resolvedParams = await params
  const { id } = resolvedParams

  if (!id) {
    redirect('/dashboard/competicion')
  }

  // 1. Validar autenticación de usuario
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const supabaseAdmin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  // 2. Consultar eventos, categorías, nombres públicos, resultados, inscripciones e invitaciones aceptadas
  const [
    { data: eventosData },
    { data: categoriasData },
    { data: directUsers },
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
    // Privacidad: solo id y nombres (cero cédula, correo ni teléfono en leaderboard público)
    supabaseAdmin.from('usuarios').select('id, nombres'),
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

  const eventoInicial =
    eventosList.find((e) => e.id === id) || eventosList[0] || null

  if (!eventoInicial) {
    return (
      <div className="p-4 space-y-4 max-w-md mx-auto">
        <Link
          href="/dashboard/competicion"
          className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Volver a Competición</span>
        </Link>
        <div className="p-6 rounded-3xl bg-zinc-950 border border-white/10 text-center space-y-3">
          <AlertCircle className="w-8 h-8 text-amber-400 mx-auto" />
          <h1 className="text-xl font-bold text-white">Evento no encontrado</h1>
          <p className="text-xs text-zinc-400">
            El evento o simulación solicitada no existe o no se encuentra disponible.
          </p>
        </div>
      </div>
    )
  }

  const categorias: Categoria[] = (categoriasData || []) as Categoria[]
  const catMap = new Map(categorias.map((c) => [c.id, c]))

  const usuariosMap = new Map<string, { id: string; nombres: string }>()
  directUsers?.forEach((u: any) => {
    usuariosMap.set(u.id, {
      id: u.id,
      nombres: u.nombres || 'Atleta Sin Nombre',
    })
  })

  const remitentesPorEquipo = new Map<string, string>()
  invitacionesAceptadas?.forEach((inv: any) => {
    if (inv.equipo_id && inv.remitente_id) {
      remitentesPorEquipo.set(inv.equipo_id, inv.remitente_id)
    }
  })

  // BLINDAJE ESTRICTO: Solo poblar items para eventos con tabla_liberada === true
  const eventosLiberadosSet = new Set(
    eventosList.filter((e) => Boolean(e.tabla_liberada)).map((e) => e.id)
  )

  interface RawPublicRecord {
    id: string
    eventoId: string
    usuarioId: string
    equipoId: string | null
    partnerUsuarioId: string | null
    dorsal: string | null
    partnerNombres: string | null
    categoriaId: string | null
    categoriaNombre: string | null
    categoriaTipoRaw: string | null
    modalidadDirecta: string | null
    tiempoMs: number | null
    createdAt: string | null
  }

  const consolidatedMap = new Map<string, RawPublicRecord>()

  const mergePublic = (
    eventoId: string,
    usuarioId: string,
    partial: Partial<RawPublicRecord> & { id: string }
  ) => {
    if (!eventosLiberadosSet.has(eventoId)) return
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
        partnerNombres: partial.partnerNombres ?? null,
        categoriaId: partial.categoriaId ?? null,
        categoriaNombre: partial.categoriaNombre ?? null,
        categoriaTipoRaw: partial.categoriaTipoRaw ?? null,
        modalidadDirecta: partial.modalidadDirecta ?? null,
        tiempoMs:
          typeof partial.tiempoMs === 'number' && partial.tiempoMs > 0
            ? partial.tiempoMs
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
        createdAt: existing.createdAt || partial.createdAt || null,
      })
    }
  }

  inscripcionesData?.forEach((ins: any) => {
    if (!ins.evento_id || !ins.usuario_id || ins.estado === 'CANCELADA') return
    mergePublic(ins.evento_id, ins.usuario_id, {
      id: ins.id,
      equipoId: ins.equipo_id || null,
      partnerUsuarioId: ins.partner_usuario_id || null,
      dorsal: ins.dorsal,
      partnerNombres: ins.partner_nombres,
      modalidadDirecta: ins.modalidad,
      tiempoMs: null,
      createdAt: ins.created_at || null,
    })
  })

  resultadosData?.forEach((r: any) => {
    if (!r.evento_id || !r.usuario_id) return
    mergePublic(r.evento_id, r.usuario_id, {
      id: r.id,
      dorsal: r.dorsal,
      partnerNombres: r.partner_nombres,
      modalidadDirecta: r.modalidad,
      tiempoMs: typeof r.tiempo_ms === 'number' ? r.tiempo_ms : null,
      createdAt: r.created_at || null,
    })
  })

  participantesData?.forEach((p: any) => {
    const targetEventoId = p.evento_id || p.simulacion_id
    if (!targetEventoId || !p.usuario_id) return
    const catRel = Array.isArray(p.categorias) ? p.categorias[0] : p.categorias
    const catObj = p.categoria_id ? catMap.get(p.categoria_id) || catRel : catRel

    mergePublic(targetEventoId, p.usuario_id, {
      id: p.id,
      dorsal: p.dorsal,
      partnerNombres: p.partner_nombres,
      categoriaId: p.categoria_id || catRel?.id || null,
      categoriaNombre: catRel?.nombre || catObj?.nombre || null,
      categoriaTipoRaw: catRel?.tipo || catObj?.tipo || null,
      modalidadDirecta: p.modalidad || null,
      tiempoMs: resolveTiempoMs(p.tiempo_ms, p.tiempo_resultado_segundos),
    })
  })

  const registrosPlanos: RawParticipanteAgrupable[] = Array.from(
    consolidatedMap.values()
  ).map((rec) => {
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
      modalidad,
      categoriaId: rec.categoriaId || modalidad,
      categoriaNombre,
      categoriaTipo,
      tiempoMs:
        typeof rec.tiempoMs === 'number' && rec.tiempoMs > 0
          ? rec.tiempoMs
          : null,
      promedioMs: 0,
      createdAt: rec.createdAt,
    }
  })

  const agrupados = agruparRegistrosPorEquipo({
    registros: registrosPlanos,
    usuariosMap,
    remitentesPorEquipo,
  })

  const itemsPorEvento: Record<string, AtletaPublicoItem[]> = {}
  agrupados.forEach((g) => {
    const list = itemsPorEvento[g.eventoId] || []
    list.push({
      id: g.id,
      eventoId: g.eventoId,
      equipoId: g.equipoId,
      usuarioId: g.usuarioId,
      partnerUsuarioId: g.partnerUsuarioId,
      dorsal: g.dorsal,
      nombres: g.nombres,
      partnerNombres: g.partnerNombres,
      modalidad: g.modalidad,
      categoriaId: g.categoriaId,
      categoriaNombre: g.categoriaNombre,
      categoriaTipo: g.categoriaTipo,
      tiempoMs: g.tiempoMs,
      tiempoFormato: formatMsToTime(g.tiempoMs, 'DNF'),
    })
    itemsPorEvento[g.eventoId] = list
  })

  return (
    <LeaderboardPublicoClient
      eventos={eventosList}
      initialEventoId={eventoInicial.id}
      categorias={categorias}
      itemsPorEvento={itemsPorEvento}
      currentUserId={user.id}
    />
  )
}
