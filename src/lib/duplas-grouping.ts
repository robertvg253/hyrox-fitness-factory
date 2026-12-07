import { createClient as createAdminClient } from '@supabase/supabase-js'
import {
  ModalidadEvento,
  MODALIDADES_EVENTO,
  MODALIDADES_LABELS,
} from '@/src/types'
import { formatMsToTime, formatDiffMs, resolveTiempoMs } from '@/src/utils/time'

const ALL_MODALIDADES: ModalidadEvento[] = MODALIDADES_EVENTO.map((m) => m.code)

export interface UsuarioBasicoMapItem {
  id: string
  nombres: string
  cedula?: string
  email?: string
}

export interface RawParticipanteAgrupable {
  id: string
  eventoId: string
  usuarioId: string
  equipoId?: string | null
  partnerUsuarioId?: string | null
  partnerNombres?: string | null
  dorsal?: string | null
  heatAsignado?: string | null
  salidaAsignada?: string | null
  modalidad: ModalidadEvento
  categoriaId?: string | null
  categoriaNombre?: string | null
  categoriaTipo: 'individual' | 'dupla'
  tiempoMs: number | null
  promedioMs: number
  createdAt?: string | null
}

export interface ParticipanteAgrupadoResultado {
  id: string
  eventoId: string
  equipoId: string | null
  usuarioId: string
  partnerUsuarioId: string | null
  nombres: string
  partnerNombres: string | null
  cedula?: string
  partnerCedula?: string
  /** Cédulas combinadas para vista Admin: ej. "V19191919 • V10842836" */
  cedulasTexto?: string
  email?: string
  dorsal: string | null
  modalidad: ModalidadEvento
  categoriaId: string
  categoriaNombre: string
  categoriaTipo: 'individual' | 'dupla'
  heatAsignado: string | null
  salidaAsignada: string | null
  promedioMs: number
  promedioFormato: string
  tiempoMs: number | null
  tiempoFormato: string | null
  diferenciaMs: number | null
  diferenciaTexto: string
}

function getAdminClient() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

export function inferirModalidadOficial(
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

/**
 * Agrupa registros por (eventoId, equipoId) para que cada dupla sea EXACTAMENTE 1 equipo competitivo:
 * - 1º: quien envió la invitación (remitente_id en invitaciones_duplas para ese equipo_id) o titular por orden de creación.
 * - 2º: compañero/destinatario.
 * - Combina ambas cédulas en `cedulasTexto` ("V19191919 • V10842836").
 * - Consolida 1 dorsal, 1 heat, 1 hora de salida y 1 tiempo_ms por equipo.
 */
export function agruparRegistrosPorEquipo(params: {
  registros: RawParticipanteAgrupable[]
  usuariosMap: Map<string, UsuarioBasicoMapItem>
  remitentesPorEquipo: Map<string, string>
}): ParticipanteAgrupadoResultado[] {
  const { registros, usuariosMap, remitentesPorEquipo } = params

  const grupos = new Map<string, RawParticipanteAgrupable[]>()

  for (const reg of registros) {
    let groupKey: string
    if (reg.equipoId) {
      groupKey = `${reg.eventoId}:eq:${reg.equipoId}`
    } else if (
      reg.categoriaTipo === 'dupla' &&
      reg.partnerUsuarioId &&
      reg.partnerUsuarioId !== reg.usuarioId
    ) {
      const pairKey = [reg.usuarioId, reg.partnerUsuarioId].sort().join('__')
      groupKey = `${reg.eventoId}:pair:${pairKey}`
    } else {
      groupKey = `${reg.eventoId}:usr:${reg.usuarioId}`
    }

    const list = grupos.get(groupKey) || []
    list.push(reg)
    grupos.set(groupKey, list)
  }

  const resultado: ParticipanteAgrupadoResultado[] = []

  grupos.forEach((miembros) => {
    const first = miembros[0]
    const equipoId = miembros.find((m) => m.equipoId)?.equipoId || null
    const remitenteId = equipoId ? remitentesPorEquipo.get(equipoId) : undefined

    // Ordenar miembros: 1º remitente/titular, 2º destinatario/compañero
    const ordenados = [...miembros].sort((a, b) => {
      if (remitenteId) {
        if (a.usuarioId === remitenteId && b.usuarioId !== remitenteId) return -1
        if (b.usuarioId === remitenteId && a.usuarioId !== remitenteId) return 1
      }
      const tA = a.createdAt ? new Date(a.createdAt).getTime() : Number.MAX_SAFE_INTEGER
      const tB = b.createdAt ? new Date(b.createdAt).getTime() : Number.MAX_SAFE_INTEGER
      if (tA !== tB) return tA - tB
      return a.usuarioId.localeCompare(b.usuarioId)
    })

    const titular = ordenados[0]
    const companero = ordenados.length > 1 ? ordenados[1] : null

    const usrTitular = usuariosMap.get(titular.usuarioId)
    const partnerUsuarioId =
      companero?.usuarioId || titular.partnerUsuarioId || null
    const usrCompanero = partnerUsuarioId
      ? usuariosMap.get(partnerUsuarioId)
      : undefined

    const nombresTitular = usrTitular?.nombres || 'Atleta Sin Nombre'
    const partnerNombres =
      usrCompanero?.nombres ||
      titular.partnerNombres?.trim() ||
      null

    const cedula1 = usrTitular?.cedula?.trim() || undefined
    const cedula2 = usrCompanero?.cedula?.trim() || undefined
    const cedulasTexto =
      cedula1 && cedula2
        ? `${cedula1} • ${cedula2}`
        : cedula1 || cedula2 || undefined

    // Campos compartidos de equipo (tomar el primer valor válido disponible)
    const dorsal =
      ordenados.find((m) => m.dorsal?.trim())?.dorsal?.trim() || null
    const heatAsignado =
      ordenados.find((m) => m.heatAsignado?.trim())?.heatAsignado?.trim() ||
      null
    const salidaAsignada =
      ordenados.find((m) => m.salidaAsignada?.trim())?.salidaAsignada?.trim() ||
      null
    const tiempoMs =
      ordenados.find((m) => typeof m.tiempoMs === 'number' && m.tiempoMs > 0)
        ?.tiempoMs ?? null

    // Promedio previo: si ambos miembros tienen promedio, promediar; si solo uno tiene, usar ese
    const promediosValidos = ordenados
      .map((m) => m.promedioMs)
      .filter((ms) => typeof ms === 'number' && ms > 0)
    const promedioMs =
      promediosValidos.length > 0
        ? Math.round(
            promediosValidos.reduce((acc, v) => acc + v, 0) /
              promediosValidos.length
          )
        : 0

    const diffMs =
      tiempoMs !== null && promedioMs > 0 ? tiempoMs - promedioMs : null

    const modalidad = titular.modalidad
    const categoriaTipo: 'individual' | 'dupla' =
      modalidad.startsWith('DUPLA_') || Boolean(companero || partnerNombres)
        ? 'dupla'
        : 'individual'

    resultado.push({
      id: equipoId
        ? `${first.eventoId}-eq-${equipoId}`
        : `${first.eventoId}-${titular.usuarioId}`,
      eventoId: first.eventoId,
      equipoId,
      usuarioId: titular.usuarioId,
      partnerUsuarioId,
      nombres: nombresTitular,
      partnerNombres,
      cedula: cedula1,
      partnerCedula: cedula2,
      cedulasTexto,
      email: usrTitular?.email,
      dorsal,
      modalidad,
      categoriaId: titular.categoriaId || modalidad,
      categoriaNombre:
        titular.categoriaNombre || MODALIDADES_LABELS[modalidad] || modalidad,
      categoriaTipo,
      heatAsignado,
      salidaAsignada,
      promedioMs,
      promedioFormato: formatMsToTime(promedioMs),
      tiempoMs,
      tiempoFormato: tiempoMs ? formatMsToTime(tiempoMs) : null,
      diferenciaMs: diffMs,
      diferenciaTexto: formatDiffMs(diffMs),
    })
  })

  return resultado
}

/**
 * Consulta canónica de participantes agrupados por equipo_id para un evento específico.
 * Utilizada por /admin/eventos/[id] y verificada directamente en el script E2E.
 */
export async function obtenerParticipantesAgrupadosEvento(
  eventoId: string
): Promise<{
  participantes: ParticipanteAgrupadoResultado[]
  directorioAtletas: UsuarioBasicoMapItem[]
}> {
  const supabaseAdmin = getAdminClient()

  const [
    { data: categoriasData },
    { data: usuariosData },
    { data: todosTiempos },
    { data: inscripcionesEv },
    { data: resultadosEv },
    { data: participantesSim },
    { data: invitacionesAceptadas },
  ] = await Promise.all([
    supabaseAdmin
      .from('categorias')
      .select('id, nombre, tipo')
      .order('nombre', { ascending: true }),
    supabaseAdmin
      .from('usuarios')
      .select('id, nombres, cedula, email, rol')
      .order('nombres', { ascending: true }),
    supabaseAdmin
      .from('tiempos_historicos')
      .select('usuario_id, tiempo_segundos, tiempo_ms'),
    supabaseAdmin
      .from('inscripciones_eventos')
      .select('*')
      .eq('evento_id', eventoId),
    supabaseAdmin
      .from('resultados_eventos')
      .select('*')
      .eq('evento_id', eventoId),
    supabaseAdmin
      .from('participantes_simulacion')
      .select(
        `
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
      `
      )
      .or(`simulacion_id.eq.${eventoId},evento_id.eq.${eventoId}`),
    supabaseAdmin
      .from('invitaciones_duplas')
      .select('equipo_id, remitente_id')
      .eq('evento_id', eventoId)
      .eq('estado', 'ACEPTADA')
      .not('equipo_id', 'is', null),
  ])

  const catMap = new Map<string, any>((categoriasData || []).map((c: any) => [c.id, c]))

  const directorioAtletas: UsuarioBasicoMapItem[] = (usuariosData || []).map(
    (u: any) => ({
      id: u.id,
      nombres: u.nombres || 'Atleta Sin Nombre',
      cedula: u.cedula || undefined,
      email: u.email || undefined,
    })
  )
  const usuariosMap = new Map(directorioAtletas.map((a) => [a.id, a]))

  const tiemposMsMap = new Map<string, number[]>()
  ;(todosTiempos || []).forEach((t: any) => {
    const ms = resolveTiempoMs(t.tiempo_ms, t.tiempo_segundos)
    if (t.usuario_id && ms && ms > 0) {
      const list = tiemposMsMap.get(t.usuario_id) || []
      list.push(ms)
      tiemposMsMap.set(t.usuario_id, list)
    }
  })

  const remitentesPorEquipo = new Map<string, string>()
  ;(invitacionesAceptadas || []).forEach((inv: any) => {
    if (inv.equipo_id && inv.remitente_id) {
      remitentesPorEquipo.set(inv.equipo_id, inv.remitente_id)
    }
  })

  interface RawPerUser {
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

  const partMap = new Map<string, RawPerUser>()

  const mergeUser = (usuarioId: string, partial: Partial<RawPerUser>) => {
    const existing = partMap.get(usuarioId)
    if (!existing) {
      partMap.set(usuarioId, {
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
      partMap.set(usuarioId, {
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

  ;(inscripcionesEv || []).forEach((ins: any) => {
    if (!ins.usuario_id || ins.estado === 'CANCELADA') return
    mergeUser(ins.usuario_id, {
      equipoId: ins.equipo_id || null,
      partnerUsuarioId: ins.partner_usuario_id || null,
      dorsal: ins.dorsal,
      heatAsignado: ins.heat_asignado,
      salidaAsignada: ins.salida_asignada,
      partnerNombres: ins.partner_nombres,
      modalidadDirecta: ins.modalidad,
      createdAt: ins.created_at || null,
    })
  })

  ;(resultadosEv || []).forEach((r: any) => {
    if (!r.usuario_id) return
    mergeUser(r.usuario_id, {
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

  ;(participantesSim || []).forEach((p: any) => {
    if (!p.usuario_id) return
    const catRel = Array.isArray(p.categorias) ? p.categorias[0] : p.categorias
    const catObj = p.categoria_id ? catMap.get(p.categoria_id) || catRel : catRel

    mergeUser(p.usuario_id, {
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

  const registrosPlanos: RawParticipanteAgrupable[] = Array.from(
    partMap.values()
  ).map((rec) => {
    const testsMs = tiemposMsMap.get(rec.usuarioId) || []
    const sumaMs = testsMs.reduce((a, b) => a + b, 0)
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
      id: `${eventoId}-${rec.usuarioId}`,
      eventoId,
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
      tiempoMs: rec.tiempoMs,
      promedioMs: promMs,
      createdAt: rec.createdAt,
    }
  })

  const participantes = agruparRegistrosPorEquipo({
    registros: registrosPlanos,
    usuariosMap,
    remitentesPorEquipo,
  })

  // Ordenar por promedio previo (más rápidos primero)
  participantes.sort((a, b) => {
    if (!a.promedioMs && b.promedioMs) return 1
    if (a.promedioMs && !b.promedioMs) return -1
    if (a.promedioMs !== b.promedioMs) return a.promedioMs - b.promedioMs
    return a.nombres.localeCompare(b.nombres)
  })

  return { participantes, directorioAtletas }
}
