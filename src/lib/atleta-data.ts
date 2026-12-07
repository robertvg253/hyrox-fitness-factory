import { createClient as createAdminClient } from '@supabase/supabase-js'
import {
  Evento,
  InscripcionEvento,
  ModalidadDupla,
  ModalidadEvento,
  MODALIDADES_EVENTO,
  MODALIDADES_LABELS,
} from '@/src/types'
import { formatMsToTime, resolveTiempoMs } from '@/src/utils/time'
import { InvitacionDuplaDetalle } from '@/components/dashboard/BandejaInvitacionesDupla'

const ALL_MODALIDADES: ModalidadEvento[] = MODALIDADES_EVENTO.map((m) => m.code)

function getAdminClient() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

export interface MarcaHistorialDeportivo {
  id: string
  eventoId: string | null
  nombre: string
  tipo: 'TEST' | 'SIMULACRO'
  fecha: string | null
  modalidadLabel: string
  tiempoMs: number | null
  tiempoFormato: string
  estado: 'CLASIFICADO' | 'DNF' | 'INSCRITO'
  esPR: boolean
}

export interface DatosPortalAtleta {
  usuario: {
    id: string
    nombres: string
    cedula: string | null
    email: string | null
    telefono: string | null
    talla_franela: string | null
  } | null
  todosEventos: Evento[]
  eventosAbiertosFuturos: Evento[]
  eventoConRankingReciente: Evento | null
  misInscripcionesMap: Record<string, InscripcionEvento>
  invitacionesRecibidas: InvitacionDuplaDetalle[]
  invitacionesEnviadas: InvitacionDuplaDetalle[]
  invitacionesEnviadasPorEvento: Record<string, InvitacionDuplaDetalle>
  historialCompleto: MarcaHistorialDeportivo[]
  prMs: number
  prFormateado: string
  promedioMs: number
  promedioFormateado: string
  eventosCompletados: number
  asignacionActiva: {
    eventoNombre: string | null
    modalidadLabel: string | null
    heatAsignado: string | null
    salidaAsignada: string | null
    dorsal: string | null
    partnerNombres: string | null
    ultimoTiempoMs: number | null
  }
}

/**
 * Carga consolidada del Portal del Atleta:
 * - Filtra estrictamente eventos con estado = 'INSCRIPCIONES_ABIERTAS' Y fecha_evento >= ahora.
 * - Incluye N Tests Y N Simulacros en métricas e historial completo.
 * - Carga invitaciones de dupla recibidas y enviadas.
 */
export async function obtenerDatosPortalAtleta(
  userId: string
): Promise<DatosPortalAtleta> {
  const supabaseAdmin = getAdminClient()
  const ahoraMs = Date.now()

  const [
    { data: usuarioData },
    { data: eventosData },
    { data: misInscripciones },
    { data: resultadosAtleta },
    { data: tiemposHist },
    { data: partLegacy },
    { data: invitacionesRaw },
  ] = await Promise.all([
    supabaseAdmin
      .from('usuarios')
      .select('id, nombres, cedula, email, telefono, talla_franela')
      .eq('id', userId)
      .maybeSingle(),
    supabaseAdmin
      .from('eventos')
      .select('*')
      .neq('estado', 'ARCHIVADO')
      .order('fecha_evento', { ascending: true }),
    supabaseAdmin
      .from('inscripciones_eventos')
      .select('*')
      .eq('usuario_id', userId),
    supabaseAdmin
      .from('resultados_eventos')
      .select('*, eventos:evento_id(id, nombre, tipo, fecha_evento)')
      .eq('usuario_id', userId)
      .order('created_at', { ascending: false }),
    supabaseAdmin
      .from('tiempos_historicos')
      .select('*')
      .eq('usuario_id', userId)
      .order('numero_test', { ascending: true }),
    supabaseAdmin
      .from('participantes_simulacion')
      .select('*, categorias:categoria_id(nombre)')
      .eq('usuario_id', userId)
      .order('id', { ascending: false }),
    supabaseAdmin
      .from('invitaciones_duplas')
      .select('*')
      .or(`remitente_id.eq.${userId},destinatario_id.eq.${userId}`)
      .order('created_at', { ascending: false }),
  ])

  const todosEventos: Evento[] = (eventosData || []).map((ev: any) => ({
    id: ev.id,
    nombre: ev.nombre,
    tipo: ev.tipo === 'TEST' ? 'TEST' : 'SIMULACRO',
    estado: ev.estado || 'BORRADOR',
    fecha_evento: ev.fecha_evento || null,
    modalidades_activas: Array.isArray(ev.modalidades_activas)
      ? ev.modalidades_activas
      : ALL_MODALIDADES,
    descripcion: ev.descripcion || null,
    ubicacion: ev.ubicacion || null,
    tabla_liberada: Boolean(ev.tabla_liberada),
    heats_liberados: Boolean(ev.heats_liberados),
    created_at: ev.created_at,
  }))

  const eventosMap = new Map<string, Evento>(
    todosEventos.map((e) => [e.id, e])
  )

  // BUGFIX CRÍTICO: Solo eventos con INSCRIPCIONES_ABIERTAS Y fecha_evento >= momento actual
  const eventosAbiertosFuturos = todosEventos.filter((ev) => {
    if (ev.estado !== 'INSCRIPCIONES_ABIERTAS') return false
    if (!ev.fecha_evento) return false
    const ms = new Date(ev.fecha_evento).getTime()
    return Number.isFinite(ms) && ms >= ahoraMs
  })

  // Evento más reciente con leaderboard liberado
  const eventosOrdenDesc = [...todosEventos].sort((a, b) => {
    const tA = new Date(a.fecha_evento || a.created_at || 0).getTime()
    const tB = new Date(b.fecha_evento || b.created_at || 0).getTime()
    return tB - tA
  })
  const eventoConRankingReciente =
    eventosOrdenDesc.find((e) => e.tabla_liberada) || null

  // Inscripciones del atleta
  const misInscripcionesMap: Record<string, InscripcionEvento> = {}
  ;(misInscripciones || []).forEach((ins: any) => {
    misInscripcionesMap[ins.evento_id] = ins as InscripcionEvento
  })

  // Enriquecer invitaciones de dupla (sin exponer correos ni cédulas)
  const invList = invitacionesRaw || []
  const userIdsInv = Array.from(
    new Set(
      invList
        .flatMap((i: any) => [i.remitente_id, i.destinatario_id])
        .filter(Boolean)
    )
  )

  const nombresInvMap = new Map<string, string>()
  if (userIdsInv.length > 0) {
    const { data: usuariosInv } = await supabaseAdmin
      .from('usuarios')
      .select('id, nombres')
      .in('id', userIdsInv)
    ;(usuariosInv || []).forEach((u: any) => {
      if (u.id) nombresInvMap.set(u.id, u.nombres || 'Atleta Hyrox')
    })
  }

  const invitacionesRecibidas: InvitacionDuplaDetalle[] = []
  const invitacionesEnviadas: InvitacionDuplaDetalle[] = []
  const invitacionesEnviadasPorEvento: Record<string, InvitacionDuplaDetalle> =
    {}

  invList.forEach((inv: any) => {
    const ev = eventosMap.get(inv.evento_id)
    const detalle: InvitacionDuplaDetalle = {
      id: inv.id,
      eventoId: inv.evento_id,
      eventoNombre: ev?.nombre || 'Competencia Hyrox',
      eventoFecha: ev?.fecha_evento || null,
      modalidad: inv.modalidad as ModalidadDupla,
      estado: inv.estado,
      remitenteId: inv.remitente_id,
      remitenteNombre: nombresInvMap.get(inv.remitente_id) || 'Atleta Hyrox',
      destinatarioId: inv.destinatario_id,
      destinatarioNombre:
        nombresInvMap.get(inv.destinatario_id) || 'Atleta Hyrox',
      createdAt: inv.created_at,
    }

    if (inv.destinatario_id === userId) {
      invitacionesRecibidas.push(detalle)
    }
    if (inv.remitente_id === userId) {
      invitacionesEnviadas.push(detalle)
      // Priorizar PENDIENTE para el estado de la tarjeta del evento
      const prev = invitacionesEnviadasPorEvento[inv.evento_id]
      if (!prev || detalle.estado === 'PENDIENTE') {
        invitacionesEnviadasPorEvento[inv.evento_id] = detalle
      }
    }
  })

  // ============================================================================
  // HISTORIAL DEPORTIVO COMPLETO UNIFICADO (N TESTS + N SIMULACROS)
  // ============================================================================
  const historialMap = new Map<string, MarcaHistorialDeportivo>()

  // 1. Resultados oficiales en public.resultados_eventos (TESTS y SIMULACROS)
  ;(resultadosAtleta || []).forEach((r: any) => {
    const evRel = Array.isArray(r.eventos) ? r.eventos[0] : r.eventos
    const evObj = evRel || eventosMap.get(r.evento_id)
    const tiempoMs =
      typeof r.tiempo_ms === 'number' && r.tiempo_ms > 0 ? r.tiempo_ms : null
    const key = r.evento_id ? `ev:${r.evento_id}` : `res:${r.id}`
    const modLabel =
      (r.modalidad && MODALIDADES_LABELS[r.modalidad as ModalidadEvento]) ||
      'Individual'

    historialMap.set(key, {
      id: r.id,
      eventoId: r.evento_id || null,
      nombre: evObj?.nombre || 'Evento Oficial Hyrox',
      tipo: evObj?.tipo === 'TEST' ? 'TEST' : 'SIMULACRO',
      fecha: evObj?.fecha_evento || r.created_at || null,
      modalidadLabel: modLabel,
      tiempoMs,
      tiempoFormato: tiempoMs ? formatMsToTime(tiempoMs) : '--:--:--.---',
      estado: tiempoMs ? 'CLASIFICADO' : 'DNF',
      esPR: false,
    })
  })

  // 2. Participaciones legacy en public.participantes_simulacion (si no estaban ya)
  ;(partLegacy || []).forEach((p: any) => {
    const evId = p.evento_id || p.simulacion_id
    const key = evId ? `ev:${evId}` : `part:${p.id}`
    const evObj = evId ? eventosMap.get(evId) : null
    const ms = resolveTiempoMs(p.tiempo_ms, p.tiempo_resultado_segundos)
    const catRel = Array.isArray(p.categorias) ? p.categorias[0] : p.categorias

    const existente = historialMap.get(key)
    if (!existente) {
      historialMap.set(key, {
        id: p.id,
        eventoId: evId || null,
        nombre: evObj?.nombre || 'Simulacro Hyrox',
        tipo: evObj?.tipo === 'TEST' ? 'TEST' : 'SIMULACRO',
        fecha: evObj?.fecha_evento || evObj?.created_at || null,
        modalidadLabel:
          (p.modalidad && MODALIDADES_LABELS[p.modalidad as ModalidadEvento]) ||
          catRel?.nombre ||
          'Simulacro',
        tiempoMs: ms,
        tiempoFormato: ms ? formatMsToTime(ms) : '--:--:--.---',
        estado: ms ? 'CLASIFICADO' : 'INSCRITO',
        esPR: false,
      })
    } else if (!existente.tiempoMs && ms) {
      existente.tiempoMs = ms
      existente.tiempoFormato = formatMsToTime(ms)
      existente.estado = 'CLASIFICADO'
    }
  })

  // 3. Tiempos históricos en public.tiempos_historicos (N Tests)
  ;(tiemposHist || []).forEach((t: any, idx: number) => {
    const ms = resolveTiempoMs(t.tiempo_ms, t.tiempo_segundos)
    if (!ms || ms <= 0) return

    const evObj = t.evento_id ? eventosMap.get(t.evento_id) : null
    const key = t.evento_id
      ? `ev:${t.evento_id}`
      : `test:${t.numero_test ?? idx + 1}`

    if (!historialMap.has(key)) {
      historialMap.set(key, {
        id: t.id || `hist-${idx}`,
        eventoId: t.evento_id || null,
        nombre: evObj?.nombre || `Test Oficial ${t.numero_test ?? idx + 1}`,
        tipo: 'TEST',
        fecha: evObj?.fecha_evento || t.creado_en || null,
        modalidadLabel:
          (t.modalidad && MODALIDADES_LABELS[t.modalidad as ModalidadEvento]) ||
          'Test Oficial',
        tiempoMs: ms,
        tiempoFormato: formatMsToTime(ms),
        estado: 'CLASIFICADO',
        esPR: false,
      })
    }
  })

  // 4. Inscripciones sin resultado todavía (aparecen como INSCRITO en el historial)
  Object.values(misInscripcionesMap).forEach((ins) => {
    const key = `ev:${ins.evento_id}`
    if (!historialMap.has(key)) {
      const evObj = eventosMap.get(ins.evento_id)
      if (!evObj) return
      historialMap.set(key, {
        id: ins.id,
        eventoId: ins.evento_id,
        nombre: evObj.nombre,
        tipo: evObj.tipo,
        fecha: evObj.fecha_evento || ins.created_at || null,
        modalidadLabel:
          MODALIDADES_LABELS[ins.modalidad] || ins.modalidad,
        tiempoMs: null,
        tiempoFormato: '--:--:--.---',
        estado: 'INSCRITO',
        esPR: false,
      })
    }
  })

  const historialCompleto = Array.from(historialMap.values()).sort((a, b) => {
    const tA = a.fecha ? new Date(a.fecha).getTime() : 0
    const tB = b.fecha ? new Date(b.fecha).getTime() : 0
    return tB - tA
  })

  // Cálculos consolidados (Tests + Simulacros completados con tiempo válido)
  const tiemposValidosMs = historialCompleto
    .map((h) => h.tiempoMs)
    .filter((ms): ms is number => typeof ms === 'number' && ms > 0)

  const prMs = tiemposValidosMs.length > 0 ? Math.min(...tiemposValidosMs) : 0
  const promedioMs =
    tiemposValidosMs.length > 0
      ? Math.round(
          tiemposValidosMs.reduce((acc, v) => acc + v, 0) /
            tiemposValidosMs.length
        )
      : 0

  historialCompleto.forEach((h) => {
    if (prMs > 0 && h.tiempoMs === prMs) {
      h.esPR = true
    }
  })

  // Asignación activa de pista (priorizar inscripción en evento próximo o con heat)
  const inscripcionesOrdenadas = Object.values(misInscripcionesMap).sort(
    (a, b) => {
      const evA = eventosMap.get(a.evento_id)
      const evB = eventosMap.get(b.evento_id)
      const tA = new Date(evA?.fecha_evento || a.created_at || 0).getTime()
      const tB = new Date(evB?.fecha_evento || b.created_at || 0).getTime()
      return tB - tA
    }
  )

  const insActiva =
    inscripcionesOrdenadas.find((i) => i.heat_asignado || i.dorsal) ||
    inscripcionesOrdenadas[0] ||
    null

  const partReciente = (partLegacy || [])[0] || null
  const resReciente = (resultadosAtleta || [])[0] || null
  const catRelLegacy = Array.isArray(partReciente?.categorias)
    ? partReciente?.categorias[0]
    : partReciente?.categorias

  const ultimoTiempoMs =
    historialCompleto.find((h) => h.tiempoMs && h.tiempoMs > 0)?.tiempoMs ||
    null

  return {
    usuario: usuarioData || null,
    todosEventos,
    eventosAbiertosFuturos,
    eventoConRankingReciente,
    misInscripcionesMap,
    invitacionesRecibidas,
    invitacionesEnviadas,
    invitacionesEnviadasPorEvento,
    historialCompleto,
    prMs,
    prFormateado: prMs > 0 ? formatMsToTime(prMs) : '--:--:--.---',
    promedioMs,
    promedioFormateado:
      promedioMs > 0 ? formatMsToTime(promedioMs) : '--:--:--.---',
    eventosCompletados: tiemposValidosMs.length,
    asignacionActiva: {
      eventoNombre: insActiva
        ? eventosMap.get(insActiva.evento_id)?.nombre || null
        : null,
      modalidadLabel:
        (insActiva?.modalidad && MODALIDADES_LABELS[insActiva.modalidad]) ||
        (resReciente?.modalidad &&
          MODALIDADES_LABELS[resReciente.modalidad as ModalidadEvento]) ||
        catRelLegacy?.nombre ||
        null,
      heatAsignado:
        insActiva?.heat_asignado ||
        resReciente?.heat_asignado ||
        partReciente?.heat_asignado ||
        null,
      salidaAsignada:
        insActiva?.salida_asignada ||
        resReciente?.salida_asignada ||
        partReciente?.salida_asignada ||
        null,
      dorsal:
        insActiva?.dorsal ||
        resReciente?.dorsal ||
        partReciente?.dorsal ||
        null,
      partnerNombres:
        insActiva?.partner_nombres ||
        resReciente?.partner_nombres ||
        partReciente?.partner_nombres ||
        null,
      ultimoTiempoMs,
    },
  }
}
