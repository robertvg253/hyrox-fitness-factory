import { createClient as createAdminClient } from '@supabase/supabase-js'
import {
  Evento,
  InscripcionEvento,
  ModalidadDupla,
  ModalidadEvento,
  MODALIDADES_EVENTO,
  MODALIDADES_LABELS,
  SexoAtleta,
} from '@/src/types'
import { normalizarSexo } from '@/src/lib/sexo-rules'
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

export interface ProximaAsignacionPista {
  eventoId: string
  eventoNombre: string
  eventoTipo: 'TEST' | 'SIMULACRO'
  eventoFecha: string
  modalidad: ModalidadEvento
  modalidadLabel: string
  heatAsignado: string | null
  salidaAsignada: string | null
  dorsal: string | null
  partnerNombres: string | null
}

export interface AtletaCompaneroDisponible {
  id: string
  nombres: string
  email: string
  sexo: SexoAtleta | null
}

export interface DatosPortalAtleta {
  usuario: {
    id: string
    nombres: string
    sexo: SexoAtleta | null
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
  /** Compañeros disponibles por evento abierto futuro para selector de duplas en /dashboard/competicion */
  companerosDisponiblesPorEvento: Record<string, AtletaCompaneroDisponible[]>
  historialCompleto: MarcaHistorialDeportivo[]
  prMs: number
  prFormateado: string
  promedioMs: number
  promedioFormateado: string
  eventosCompletados: number
  /** Exclusivamente el próximo evento futuro activo (LIMIT 1, ASC). Null si no tiene inscripción futura activa. */
  proximaAsignacion: ProximaAsignacionPista | null
  ultimoTiempoMs: number | null
}

/**
 * Consulta canónica de eventos disponibles para inscripción:
 * estrictamente estado = 'INSCRIPCIONES_ABIERTAS' Y fecha_evento >= now(), ordenados por fecha ASC.
 */
export async function obtenerEventosAbiertosFuturos(): Promise<Evento[]> {
  const supabaseAdmin = getAdminClient()
  const ahoraIso = new Date().toISOString()
  const ahoraMs = Date.now()

  const { data } = await supabaseAdmin
    .from('eventos')
    .select('*')
    .eq('estado', 'INSCRIPCIONES_ABIERTAS')
    .gte('fecha_evento', ahoraIso)
    .order('fecha_evento', { ascending: true })

  return (data || [])
    .filter((ev: any) => {
      if (!ev.fecha_evento) return false
      const ms = new Date(ev.fecha_evento).getTime()
      return Number.isFinite(ms) && ms >= ahoraMs
    })
    .map((ev: any) => ({
      id: ev.id,
      nombre: ev.nombre,
      tipo: ev.tipo === 'TEST' ? 'TEST' : 'SIMULACRO',
      estado: ev.estado,
      fecha_evento: ev.fecha_evento,
      modalidades_activas: Array.isArray(ev.modalidades_activas)
        ? ev.modalidades_activas
        : ALL_MODALIDADES,
      descripcion: ev.descripcion || null,
      ubicacion: ev.ubicacion || null,
      tabla_liberada: Boolean(ev.tabla_liberada),
      heats_liberados: Boolean(ev.heats_liberados),
      created_at: ev.created_at,
    }))
}

/**
 * Consulta estricta de "Asignación de Pista" para un atleta:
 * - Solo inscripciones del atleta asociadas a eventos con fecha_evento >= now()
 *   y estado distinto de 'FINALIZADO' y 'ARCHIVADO'.
 * - Ordenado ascendente por fecha_evento (el más próximo primero), LIMIT 1.
 * - Retorna null si no existe inscripción en ningún evento futuro activo.
 */
export async function obtenerProximaAsignacionPista(
  userId: string
): Promise<ProximaAsignacionPista | null> {
  const supabaseAdmin = getAdminClient()
  const ahoraIso = new Date().toISOString()
  const ahoraMs = Date.now()

  const { data, error } = await supabaseAdmin
    .from('inscripciones_eventos')
    .select(
      'evento_id, modalidad, heat_asignado, salida_asignada, dorsal, partner_nombres, estado, eventos:evento_id!inner(id, nombre, tipo, estado, fecha_evento)'
    )
    .eq('usuario_id', userId)
    .neq('estado', 'CANCELADA')
    .gte('eventos.fecha_evento', ahoraIso)
    .not('eventos.estado', 'in', '("FINALIZADO","ARCHIVADO")')

  if (error || !data || data.length === 0) {
    return null
  }

  // Filtrado defensivo en memoria y ordenamiento estricto ASC por fecha_evento -> tomar LIMIT 1
  const candidatas = data
    .map((row: any) => {
      const ev = Array.isArray(row.eventos) ? row.eventos[0] : row.eventos
      if (!ev || !ev.fecha_evento) return null
      if (ev.estado === 'FINALIZADO' || ev.estado === 'ARCHIVADO') return null
      const fechaMs = new Date(ev.fecha_evento).getTime()
      if (!Number.isFinite(fechaMs) || fechaMs < ahoraMs) return null
      return { row, ev, fechaMs }
    })
    .filter(
      (item): item is { row: any; ev: any; fechaMs: number } => item !== null
    )
    .sort((a, b) => a.fechaMs - b.fechaMs)

  const proxima = candidatas[0]
  if (!proxima) return null

  const mod = proxima.row.modalidad as ModalidadEvento
  return {
    eventoId: proxima.ev.id,
    eventoNombre: proxima.ev.nombre,
    eventoTipo: proxima.ev.tipo === 'TEST' ? 'TEST' : 'SIMULACRO',
    eventoFecha: proxima.ev.fecha_evento,
    modalidad: mod,
    modalidadLabel: MODALIDADES_LABELS[mod] || mod,
    heatAsignado: proxima.row.heat_asignado || null,
    salidaAsignada: proxima.row.salida_asignada || null,
    dorsal: proxima.row.dorsal || null,
    partnerNombres: proxima.row.partner_nombres || null,
  }
}

/**
 * Carga consolidada del Portal del Atleta:
 * - Filtra estrictamente eventos con estado = 'INSCRIPCIONES_ABIERTAS' Y fecha_evento >= ahora.
 * - Calcula proximaAsignacion estrictamente para el próximo evento futuro activo (LIMIT 1).
 * - Incluye N Tests Y N Simulacros en métricas e historial completo.
 */
export async function obtenerDatosPortalAtleta(
  userId: string
): Promise<DatosPortalAtleta> {
  const supabaseAdmin = getAdminClient()

  const [
    usuarioRes,
    { data: eventosData },
    eventosAbiertosFuturos,
    proximaAsignacion,
    { data: misInscripciones },
    { data: resultadosAtleta },
    { data: tiemposHist },
    { data: partLegacy },
    { data: invitacionesRaw },
  ] = await Promise.all([
    supabaseAdmin
      .from('usuarios')
      .select('id, nombres, sexo, cedula, email, telefono, talla_franela')
      .eq('id', userId)
      .maybeSingle(),
    supabaseAdmin
      .from('eventos')
      .select('*')
      .neq('estado', 'ARCHIVADO')
      .order('fecha_evento', { ascending: true }),
    obtenerEventosAbiertosFuturos(),
    obtenerProximaAsignacionPista(userId),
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

  // Fallback seguro si la columna sexo aún no se ha aplicado en BD
  let usuarioRow: any = usuarioRes.data
  if (usuarioRes.error && usuarioRes.error.message?.includes('sexo')) {
    const retryUsr = await supabaseAdmin
      .from('usuarios')
      .select('id, nombres, cedula, email, telefono, talla_franela')
      .eq('id', userId)
      .maybeSingle()
    usuarioRow = retryUsr.data
  }

  let sexoUsuario: SexoAtleta | null = normalizarSexo(usuarioRow?.sexo)
  if (!sexoUsuario) {
    try {
      const { data: authInfo } = await supabaseAdmin.auth.admin.getUserById(userId)
      sexoUsuario = normalizarSexo(authInfo?.user?.user_metadata?.sexo)
    } catch {
      // No crítico
    }
  }

  const usuarioNormalizado = usuarioRow
    ? {
        id: usuarioRow.id as string,
        nombres: usuarioRow.nombres as string,
        sexo: sexoUsuario,
        cedula: (usuarioRow.cedula as string | null) ?? null,
        email: (usuarioRow.email as string | null) ?? null,
        telefono: (usuarioRow.telefono as string | null) ?? null,
        talla_franela: (usuarioRow.talla_franela as string | null) ?? null,
      }
    : null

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

  // Evento más reciente con leaderboard liberado
  const eventosOrdenDesc = [...todosEventos].sort((a, b) => {
    const tA = new Date(a.fecha_evento || a.created_at || 0).getTime()
    const tB = new Date(b.fecha_evento || b.created_at || 0).getTime()
    return tB - tA
  })
  const eventoConRankingReciente =
    eventosOrdenDesc.find((e) => e.tabla_liberada) || null

  // Inscripciones activas del atleta (tanto individuales como duplas: remitente o destinatario)
  const misInscripcionesMap: Record<string, InscripcionEvento> = {}
  ;(misInscripciones || []).forEach((ins: any) => {
    if (ins.estado !== 'CANCELADA') {
      misInscripcionesMap[ins.evento_id] = ins as InscripcionEvento
    }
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
      const prev = invitacionesEnviadasPorEvento[inv.evento_id]
      if (!prev || detalle.estado === 'PENDIENTE') {
        invitacionesEnviadasPorEvento[inv.evento_id] = detalle
      }
    }
  })

  // Compañeros disponibles para selector de duplas en /dashboard/competicion (id, nombres, email)
  const companerosDisponiblesPorEvento: Record<
    string,
    AtletaCompaneroDisponible[]
  > = {}

  if (eventosAbiertosFuturos.length > 0) {
    const eventosAbiertosIds = eventosAbiertosFuturos.map((e) => e.id)
    const [todosAtletasRes, { data: inscritosAbiertos }] =
      await Promise.all([
        supabaseAdmin
          .from('usuarios')
          .select('id, nombres, email, sexo')
          .ilike('rol', 'atleta')
          .neq('id', userId)
          .order('nombres', { ascending: true }),
        supabaseAdmin
          .from('inscripciones_eventos')
          .select('evento_id, usuario_id')
          .in('evento_id', eventosAbiertosIds),
      ])

    let todosAtletas: any[] = todosAtletasRes.data || []
    if (
      todosAtletasRes.error &&
      todosAtletasRes.error.message?.includes('sexo')
    ) {
      const retryAtletas = await supabaseAdmin
        .from('usuarios')
        .select('id, nombres, email')
        .ilike('rol', 'atleta')
        .neq('id', userId)
        .order('nombres', { ascending: true })
      todosAtletas = retryAtletas.data || []
    }

    const inscritosPorEvento = new Map<string, Set<string>>()
    ;(inscritosAbiertos || []).forEach((row: any) => {
      if (!row.evento_id || !row.usuario_id) return
      const set = inscritosPorEvento.get(row.evento_id) || new Set<string>()
      set.add(row.usuario_id)
      inscritosPorEvento.set(row.evento_id, set)
    })

    const atletasValidos: AtletaCompaneroDisponible[] = todosAtletas
      .filter((u: any) => Boolean(u.id && u.nombres))
      .map((u: any) => ({
        id: u.id as string,
        nombres: (u.nombres as string).trim(),
        email: (u.email || '').trim().toLowerCase(),
        sexo: normalizarSexo(u.sexo),
      }))

    eventosAbiertosIds.forEach((evId) => {
      const ocupados = inscritosPorEvento.get(evId) || new Set<string>()
      companerosDisponiblesPorEvento[evId] = atletasValidos.filter(
        (a) => !ocupados.has(a.id)
      )
    })
  }

  // ============================================================================
  // HISTORIAL DEPORTIVO COMPLETO UNIFICADO (N TESTS + N SIMULACROS)
  // ============================================================================
  const historialMap = new Map<string, MarcaHistorialDeportivo>()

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
        modalidadLabel: MODALIDADES_LABELS[ins.modalidad] || ins.modalidad,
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

  const ultimoTiempoMs =
    historialCompleto.find((h) => h.tiempoMs && h.tiempoMs > 0)?.tiempoMs ||
    null

  return {
    usuario: usuarioNormalizado,
    todosEventos,
    eventosAbiertosFuturos,
    eventoConRankingReciente,
    misInscripcionesMap,
    invitacionesRecibidas,
    invitacionesEnviadas,
    invitacionesEnviadasPorEvento,
    companerosDisponiblesPorEvento,
    historialCompleto,
    prMs,
    prFormateado: prMs > 0 ? formatMsToTime(prMs) : '--:--:--.---',
    promedioMs,
    promedioFormateado:
      promedioMs > 0 ? formatMsToTime(promedioMs) : '--:--:--.---',
    eventosCompletados: tiemposValidosMs.length,
    proximaAsignacion,
    ultimoTiempoMs,
  }
}
