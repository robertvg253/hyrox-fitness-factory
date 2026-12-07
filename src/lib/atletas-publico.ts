import { createClient as createAdminClient } from '@supabase/supabase-js'
import { ModalidadEvento, MODALIDADES_LABELS, TipoEvento } from '@/src/types'
import { formatMsToTime, resolveTiempoMs } from '@/src/utils/time'

function getAdminClient() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

export interface AtletaPublicoListado {
  id: string
  nombres: string
  eventosCompletados: number
}

export interface MarcaPublicaAtleta {
  id: string
  eventoId: string
  eventoNombre: string
  eventoTipo: TipoEvento
  fecha: string | null
  modalidadLabel: string
  partnerNombres: string | null
  tiempoMs: number
  tiempoFormato: string
  esPR: boolean
}

export interface PerfilPublicoAtleta {
  id: string
  nombres: string
  prMs: number
  prFormateado: string
  promedioMs: number
  promedioFormateado: string
  eventosCompletados: number
  marcas: MarcaPublicaAtleta[]
}

/**
 * Directorio público interno para atletas autenticados (/dashboard/atletas).
 * PRIVACIDAD ESTRICTA:
 * - Jamás selecciona correo, cédula, teléfono ni datos sensibles.
 * - Solo cuenta eventos oficiales con tabla_liberada = true y estado <> 'ARCHIVADO'.
 */
export async function obtenerDirectorioPublicoAtletas(): Promise<
  AtletaPublicoListado[]
> {
  const supabaseAdmin = getAdminClient()

  // 1. Obtener únicamente eventos con tabla liberada y no archivados
  const { data: eventosLiberados } = await supabaseAdmin
    .from('eventos')
    .select('id')
    .eq('tabla_liberada', true)
    .neq('estado', 'ARCHIVADO')

  const liberadosIds = (eventosLiberados || []).map((e: any) => e.id as string)
  const liberadosSet = new Set<string>(liberadosIds)

  // 2. Obtener únicamente id y nombres de atletas (cero PII)
  const { data: usuariosAtletas } = await supabaseAdmin
    .from('usuarios')
    .select('id, nombres')
    .ilike('rol', 'atleta')
    .order('nombres', { ascending: true })

  // 3. Contar eventos oficiales completados (tiempo_ms > 0) únicamente en eventos liberados
  const eventosPorAtleta = new Map<string, Set<string>>()

  if (liberadosIds.length > 0) {
    const [{ data: resultadosLib }, { data: partLegacyLib }] = await Promise.all([
      supabaseAdmin
        .from('resultados_eventos')
        .select('usuario_id, evento_id, tiempo_ms')
        .in('evento_id', liberadosIds)
        .gt('tiempo_ms', 0),
      supabaseAdmin
        .from('participantes_simulacion')
        .select('usuario_id, simulacion_id, evento_id, tiempo_ms, tiempo_resultado_segundos'),
    ])

    ;(resultadosLib || []).forEach((r: any) => {
      if (r.usuario_id && r.evento_id && liberadosSet.has(r.evento_id)) {
        const set = eventosPorAtleta.get(r.usuario_id) || new Set<string>()
        set.add(r.evento_id)
        eventosPorAtleta.set(r.usuario_id, set)
      }
    })

    ;(partLegacyLib || []).forEach((p: any) => {
      const evId = p.evento_id || p.simulacion_id
      const ms = resolveTiempoMs(p.tiempo_ms, p.tiempo_resultado_segundos)
      if (p.usuario_id && evId && liberadosSet.has(evId) && ms && ms > 0) {
        const set = eventosPorAtleta.get(p.usuario_id) || new Set<string>()
        set.add(evId)
        eventosPorAtleta.set(p.usuario_id, set)
      }
    })
  }

  return (usuariosAtletas || [])
    .filter((u: any) => Boolean(u.id && u.nombres))
    .map((u: any) => ({
      id: u.id as string,
      nombres: (u.nombres as string).trim(),
      eventosCompletados: eventosPorAtleta.get(u.id)?.size || 0,
    }))
}

/**
 * Perfil deportivo público de solo lectura de un atleta (/dashboard/atletas/[id]).
 * PRIVACIDAD ESTRICTA:
 * - Solo consulta { id, nombres } del atleta.
 * - Solo retorna resultados pertenecientes a eventos con tabla_liberada = true y estado <> 'ARCHIVADO'.
 */
export async function obtenerPerfilPublicoAtleta(
  atletaId: string
): Promise<PerfilPublicoAtleta | null> {
  if (!atletaId) return null

  const supabaseAdmin = getAdminClient()

  // 1. Obtener solo id y nombres (nunca correo, cédula ni teléfono)
  const { data: usuario } = await supabaseAdmin
    .from('usuarios')
    .select('id, nombres')
    .eq('id', atletaId)
    .ilike('rol', 'atleta')
    .maybeSingle()

  if (!usuario) return null

  // 2. Consultar exclusivamente eventos con tabla_liberada = true y estado <> 'ARCHIVADO'
  const { data: eventosLiberados } = await supabaseAdmin
    .from('eventos')
    .select('id, nombre, tipo, fecha_evento, created_at')
    .eq('tabla_liberada', true)
    .neq('estado', 'ARCHIVADO')

  const eventosMap = new Map<
    string,
    {
      id: string
      nombre: string
      tipo: TipoEvento
      fecha: string | null
    }
  >()

  ;(eventosLiberados || []).forEach((ev: any) => {
    eventosMap.set(ev.id, {
      id: ev.id,
      nombre: ev.nombre,
      tipo: ev.tipo === 'TEST' ? 'TEST' : 'SIMULACRO',
      fecha: ev.fecha_evento || ev.created_at || null,
    })
  })

  const liberadosIds = Array.from(eventosMap.keys())
  const marcasMap = new Map<string, MarcaPublicaAtleta>()

  if (liberadosIds.length > 0) {
    const [{ data: resultadosData }, { data: partLegacyData }] =
      await Promise.all([
        supabaseAdmin
          .from('resultados_eventos')
          .select('id, evento_id, modalidad, tiempo_ms, partner_nombres')
          .eq('usuario_id', atletaId)
          .in('evento_id', liberadosIds)
          .gt('tiempo_ms', 0),
        supabaseAdmin
          .from('participantes_simulacion')
          .select(
            'id, simulacion_id, evento_id, modalidad, tiempo_ms, tiempo_resultado_segundos, partner_nombres, categorias:categoria_id(nombre)'
          )
          .eq('usuario_id', atletaId),
      ])

    ;(resultadosData || []).forEach((r: any) => {
      const ev = eventosMap.get(r.evento_id)
      if (!ev || typeof r.tiempo_ms !== 'number' || r.tiempo_ms <= 0) return

      const modLabel =
        (r.modalidad && MODALIDADES_LABELS[r.modalidad as ModalidadEvento]) ||
        'Oficial'

      marcasMap.set(ev.id, {
        id: r.id,
        eventoId: ev.id,
        eventoNombre: ev.nombre,
        eventoTipo: ev.tipo,
        fecha: ev.fecha,
        modalidadLabel: modLabel,
        partnerNombres: r.partner_nombres?.trim() || null,
        tiempoMs: r.tiempo_ms,
        tiempoFormato: formatMsToTime(r.tiempo_ms),
        esPR: false,
      })
    })

    ;(partLegacyData || []).forEach((p: any) => {
      const evId = p.evento_id || p.simulacion_id
      if (!evId || !eventosMap.has(evId) || marcasMap.has(evId)) return

      const ms = resolveTiempoMs(p.tiempo_ms, p.tiempo_resultado_segundos)
      if (!ms || ms <= 0) return

      const ev = eventosMap.get(evId)!
      const catRel = Array.isArray(p.categorias)
        ? p.categorias[0]
        : p.categorias
      const modLabel =
        (p.modalidad && MODALIDADES_LABELS[p.modalidad as ModalidadEvento]) ||
        catRel?.nombre ||
        'Oficial'

      marcasMap.set(ev.id, {
        id: p.id,
        eventoId: ev.id,
        eventoNombre: ev.nombre,
        eventoTipo: ev.tipo,
        fecha: ev.fecha,
        modalidadLabel: modLabel,
        partnerNombres: p.partner_nombres?.trim() || null,
        tiempoMs: ms,
        tiempoFormato: formatMsToTime(ms),
        esPR: false,
      })
    })
  }

  const marcas = Array.from(marcasMap.values()).sort((a, b) => {
    const tA = a.fecha ? new Date(a.fecha).getTime() : 0
    const tB = b.fecha ? new Date(b.fecha).getTime() : 0
    return tB - tA
  })

  const tiemposValidos = marcas.map((m) => m.tiempoMs).filter((ms) => ms > 0)
  const prMs = tiemposValidos.length > 0 ? Math.min(...tiemposValidos) : 0
  const promedioMs =
    tiemposValidos.length > 0
      ? Math.round(
          tiemposValidos.reduce((acc, v) => acc + v, 0) / tiemposValidos.length
        )
      : 0

  marcas.forEach((m) => {
    if (prMs > 0 && m.tiempoMs === prMs) {
      m.esPR = true
    }
  })

  return {
    id: usuario.id,
    nombres: usuario.nombres || 'Atleta Hyrox',
    prMs,
    prFormateado: formatMsToTime(prMs),
    promedioMs,
    promedioFormateado: formatMsToTime(promedioMs),
    eventosCompletados: marcas.length,
    marcas,
  }
}
