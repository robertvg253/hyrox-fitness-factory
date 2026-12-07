'use server'

import crypto from 'node:crypto'
import { createClient } from '@/src/utils/supabase/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { revalidatePath } from 'next/cache'
import {
  ConfiguracionHeat,
  EstadoEvento,
  ModalidadEvento,
  TipoEvento,
  MODALIDADES_EVENTO,
  MODALIDADES_LABELS,
} from '@/src/types'
import {
  parseTimeToMs,
  formatMsToTime,
  formatHora12h,
  FechaHoraCaracasParts,
  buildVenezuelaTimestamp,
  normalizarFechaEventoVenezuela,
} from '@/src/utils/time'

function getAdminClient() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

const VALID_TIPOS: TipoEvento[] = ['TEST', 'SIMULACRO']
const VALID_ESTADOS: EstadoEvento[] = [
  'BORRADOR',
  'INSCRIPCIONES_ABIERTAS',
  'INSCRIPCIONES_CERRADAS',
  'FINALIZADO',
  'ARCHIVADO',
]
const VALID_MODALIDADES: ModalidadEvento[] = MODALIDADES_EVENTO.map((m) => m.code)

function revalidateAllEventPaths(eventoId?: string, usuarioId?: string) {
  revalidatePath('/admin/eventos')
  if (eventoId) {
    revalidatePath(`/admin/eventos/${eventoId}`)
    revalidatePath(`/dashboard/leaderboard/${eventoId}`)
  }
  if (usuarioId) {
    revalidatePath(`/admin/atletas/${usuarioId}`)
    revalidatePath(`/dashboard/atletas/${usuarioId}`)
  }
  revalidatePath('/admin/dashboard')
  revalidatePath('/admin/carrera')
  revalidatePath('/admin/leaderboard')
  revalidatePath('/admin/atletas')
  revalidatePath('/dashboard')
  revalidatePath('/dashboard/competicion')
  revalidatePath('/dashboard/perfil')
  revalidatePath('/dashboard/atletas')
}

async function verificarAdminAutenticado(): Promise<{
  ok: boolean
  userId?: string
  error?: string
}> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { ok: false, error: 'Sesión no autenticada.' }
  }

  const supabaseAdmin = getAdminClient()
  const { data: usuario } = await supabaseAdmin
    .from('usuarios')
    .select('id, rol')
    .eq('id', user.id)
    .maybeSingle()

  const rol = (usuario?.rol || '').toLowerCase().trim()
  if (rol !== 'admin' && rol !== 'superadmin') {
    return {
      ok: false,
      error: 'Acceso denegado. Se requiere rol de Administrador.',
    }
  }

  return { ok: true, userId: user.id }
}

function sanitizarConfiguracionHeats(
  rawHeats?: ConfiguracionHeat[] | null
): ConfiguracionHeat[] {
  if (!Array.isArray(rawHeats)) return []
  return rawHeats
    .filter((h) => h && VALID_MODALIDADES.includes(h.modalidad))
    .map((h, idx) => {
      const numero = idx + 1
      const capacidad = Math.max(
        1,
        Math.min(100, Number(h.capacidad_maxima) || 10)
      )
      const horaNorm = h.hora_salida ? formatHora12h(h.hora_salida) : null
      return {
        id: h.id || `heat-${numero}`,
        numero,
        nombre: `Heat ${numero} - ${MODALIDADES_LABELS[h.modalidad]}`,
        modalidad: h.modalidad,
        capacidad_maxima: capacidad,
        hora_salida: horaNorm || null,
      }
    })
}

function mapEstadoEventoASimulacion(
  estado: EstadoEvento
): 'PENDIENTE' | 'EN_CURSO' | 'FINALIZADA' {
  if (estado === 'FINALIZADO' || estado === 'ARCHIVADO') return 'FINALIZADA'
  if (estado === 'INSCRIPCIONES_CERRADAS') return 'EN_CURSO'
  return 'PENDIENTE'
}

export interface CrearEventoPayload {
  nombre: string
  tipo: TipoEvento
  estado: EstadoEvento
  fecha_evento: string | null
  fecha_evento_parts?: FechaHoraCaracasParts | null
  modalidades_activas: ModalidadEvento[]
  configuracion_heats?: ConfiguracionHeat[]
  descripcion?: string | null
}

/**
 * 1. Crear Nuevo Evento (Test o Simulacro) con soporte opcional de configuracion_heats
 */
export async function crearEventoAction(payload: CrearEventoPayload) {
  try {
    const auth = await verificarAdminAutenticado()
    if (!auth.ok) return { success: false, error: auth.error }

    const nombre = (payload.nombre || '').trim()
    if (!nombre) {
      return { success: false, error: 'El nombre del evento es obligatorio.' }
    }

    if (!VALID_TIPOS.includes(payload.tipo)) {
      return {
        success: false,
        error: 'Tipo de evento inválido (TEST o SIMULACRO).',
      }
    }

    if (!VALID_ESTADOS.includes(payload.estado)) {
      return { success: false, error: 'Estado de evento inválido.' }
    }

    const modalidades = Array.from(
      new Set(
        (payload.modalidades_activas || []).filter((m) =>
          VALID_MODALIDADES.includes(m)
        )
      )
    )

    if (modalidades.length === 0) {
      return {
        success: false,
        error: 'Debes habilitar al menos una modalidad para el evento.',
      }
    }

    const heatsSanitizados = sanitizarConfiguracionHeats(
      payload.configuracion_heats
    )

    const fechaEventoVenezuela = payload.fecha_evento_parts?.fecha
      ? buildVenezuelaTimestamp(payload.fecha_evento_parts)
      : normalizarFechaEventoVenezuela(payload.fecha_evento)

    const supabaseAdmin = getAdminClient()

    const insertData: Record<string, any> = {
      nombre,
      tipo: payload.tipo,
      estado: payload.estado,
      fecha_evento: fechaEventoVenezuela,
      modalidades_activas: modalidades,
      configuracion_heats: heatsSanitizados,
      descripcion: payload.descripcion?.trim() || null,
      tabla_liberada: payload.estado === 'FINALIZADO',
      heats_liberados: false,
    }

    let { data: nuevoEvento, error } = await supabaseAdmin
      .from('eventos')
      .insert(insertData)
      .select('*')
      .single()

    // Fallback por si aún no se ha corrido la migración SQL de configuracion_heats
    if (error && error.message?.includes('configuracion_heats')) {
      delete insertData.configuracion_heats
      const retry = await supabaseAdmin
        .from('eventos')
        .insert(insertData)
        .select('*')
        .single()
      nuevoEvento = retry.data
      error = retry.error
    }

    if (error) {
      console.error('[crearEventoAction] Error insertando en public.eventos:', error)
      return {
        success: false,
        error: 'No se pudo crear el evento: ' + error.message,
      }
    }

    if (nuevoEvento?.id && payload.tipo === 'SIMULACRO') {
      try {
        await supabaseAdmin.from('simulaciones').upsert({
          id: nuevoEvento.id,
          nombre: nuevoEvento.nombre,
          estado: mapEstadoEventoASimulacion(payload.estado),
          tabla_liberada: Boolean(nuevoEvento.tabla_liberada),
          heats_liberados: Boolean(nuevoEvento.heats_liberados),
        })
      } catch (syncErr) {
        console.warn('[crearEventoAction] Aviso sincronización simulaciones:', syncErr)
      }
    }

    revalidateAllEventPaths(nuevoEvento?.id)
    return { success: true, data: nuevoEvento }
  } catch (err: any) {
    console.error('[crearEventoAction] Excepción:', err)
    return {
      success: false,
      error: err.message || 'Error inesperado al crear el evento.',
    }
  }
}

export interface ActualizarEventoPayload {
  id: string
  nombre: string
  tipo: TipoEvento
  estado: EstadoEvento
  fecha_evento: string | null
  fecha_evento_parts?: FechaHoraCaracasParts | null
  modalidades_activas: ModalidadEvento[]
  configuracion_heats?: ConfiguracionHeat[]
  descripcion?: string | null
  tabla_liberada?: boolean
}

/**
 * 2. Actualizar Evento Existente (nombre, fecha, estado, modalidades, descripcion y configuracion_heats)
 */
export async function actualizarEventoAction(payload: ActualizarEventoPayload) {
  try {
    const auth = await verificarAdminAutenticado()
    if (!auth.ok) return { success: false, error: auth.error }

    if (!payload.id) {
      return { success: false, error: 'ID de evento requerido.' }
    }

    const nombre = (payload.nombre || '').trim()
    if (!nombre) {
      return { success: false, error: 'El nombre del evento es obligatorio.' }
    }

    const modalidades = Array.from(
      new Set(
        (payload.modalidades_activas || []).filter((m) =>
          VALID_MODALIDADES.includes(m)
        )
      )
    )

    if (modalidades.length === 0) {
      return {
        success: false,
        error: 'El evento debe tener al menos una modalidad activa.',
      }
    }

    const fechaEventoVenezuela = payload.fecha_evento_parts?.fecha
      ? buildVenezuelaTimestamp(payload.fecha_evento_parts)
      : normalizarFechaEventoVenezuela(payload.fecha_evento)

    const supabaseAdmin = getAdminClient()

    const updatePayload: Record<string, any> = {
      nombre,
      tipo: payload.tipo,
      estado: payload.estado,
      fecha_evento: fechaEventoVenezuela,
      modalidades_activas: modalidades,
      descripcion: payload.descripcion?.trim() || null,
      ...(Array.isArray(payload.configuracion_heats)
        ? {
          configuracion_heats: sanitizarConfiguracionHeats(
            payload.configuracion_heats
          ),
        }
        : {}),
      ...(typeof payload.tabla_liberada === 'boolean'
        ? { tabla_liberada: payload.tabla_liberada }
        : {}),
      updated_at: new Date().toISOString(),
    }

    let { data, error } = await supabaseAdmin
      .from('eventos')
      .update(updatePayload)
      .eq('id', payload.id)
      .select('*')
      .single()

    if (error && error.message?.includes('configuracion_heats')) {
      delete updatePayload.configuracion_heats
      const retry = await supabaseAdmin
        .from('eventos')
        .update(updatePayload)
        .eq('id', payload.id)
        .select('*')
        .single()
      data = retry.data
      error = retry.error
    }

    if (error) {
      console.error('[actualizarEventoAction] Error:', error)
      return {
        success: false,
        error: 'Error al actualizar el evento: ' + error.message,
      }
    }

    try {
      await supabaseAdmin
        .from('simulaciones')
        .update({
          nombre,
          estado: mapEstadoEventoASimulacion(payload.estado),
          ...(typeof payload.tabla_liberada === 'boolean'
            ? { tabla_liberada: payload.tabla_liberada }
            : {}),
        })
        .eq('id', payload.id)
    } catch {
      // Ignorar si no existe en simulaciones
    }

    revalidateAllEventPaths(payload.id)
    return { success: true, data }
  } catch (err: any) {
    console.error('[actualizarEventoAction] Excepción:', err)
    return {
      success: false,
      error: err.message || 'Error inesperado al actualizar el evento.',
    }
  }
}

/**
 * 3. Guardar Exclusivamente la Estructura Parametrizada de Heats de un Evento
 */
export async function guardarConfiguracionHeatsEventoAction(
  eventoId: string,
  configuracionHeats: ConfiguracionHeat[]
) {
  try {
    const auth = await verificarAdminAutenticado()
    if (!auth.ok) return { success: false, error: auth.error }

    if (!eventoId) {
      return { success: false, error: 'ID de evento requerido.' }
    }

    const heatsSanitizados = sanitizarConfiguracionHeats(configuracionHeats)
    const supabaseAdmin = getAdminClient()

    const { error } = await supabaseAdmin
      .from('eventos')
      .update({
        configuracion_heats: heatsSanitizados,
        updated_at: new Date().toISOString(),
      })
      .eq('id', eventoId)

    if (error) {
      return {
        success: false,
        error:
          'No se pudo guardar la configuración de heats. Verifica haber ejecutado la migración SQL: ' +
          error.message,
      }
    }

    revalidateAllEventPaths(eventoId)
    return { success: true, configuracion_heats: heatsSanitizados }
  } catch (err: any) {
    return {
      success: false,
      error: err.message || 'Error al guardar la configuración de heats.',
    }
  }
}

/**
 * 4. Cambio Rápido de Estado del Evento (incluyendo ARCHIVADO)
 */
export async function cambiarEstadoEventoAction(
  eventoId: string,
  nuevoEstado: EstadoEvento
) {
  try {
    const auth = await verificarAdminAutenticado()
    if (!auth.ok) return { success: false, error: auth.error }

    if (!eventoId || !VALID_ESTADOS.includes(nuevoEstado)) {
      return { success: false, error: 'Parámetros de estado inválidos.' }
    }

    const supabaseAdmin = getAdminClient()

    const { error } = await supabaseAdmin
      .from('eventos')
      .update({
        estado: nuevoEstado,
        ...(nuevoEstado === 'ARCHIVADO' ? { tabla_liberada: false } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq('id', eventoId)

    if (error) {
      console.error('[cambiarEstadoEventoAction] Error:', error)
      return {
        success: false,
        error: 'No se pudo cambiar el estado: ' + error.message,
      }
    }

    try {
      await supabaseAdmin
        .from('simulaciones')
        .update({
          estado: mapEstadoEventoASimulacion(nuevoEstado),
          ...(nuevoEstado === 'ARCHIVADO' ? { tabla_liberada: false } : {}),
        })
        .eq('id', eventoId)
    } catch {
      // Ignorar si no existe en simulaciones
    }

    revalidateAllEventPaths(eventoId)
    return { success: true, estado: nuevoEstado }
  } catch (err: any) {
    console.error('[cambiarEstadoEventoAction] Excepción:', err)
    return {
      success: false,
      error: err.message || 'Error inesperado al cambiar estado.',
    }
  }
}

/**
 * 5. Eliminar Evento Permanentemente (Solo Admin / SuperAdmin)
 */
export async function eliminarEventoAction(eventoId: string) {
  try {
    const auth = await verificarAdminAutenticado()
    if (!auth.ok) return { success: false, error: auth.error }

    if (!eventoId) {
      return { success: false, error: 'ID de evento requerido para eliminar.' }
    }

    const supabaseAdmin = getAdminClient()

    // 1. Limpiar espejo en tablas legacy si existiera
    try {
      await supabaseAdmin
        .from('participantes_simulacion')
        .delete()
        .or(`simulacion_id.eq.${eventoId},evento_id.eq.${eventoId}`)

      await supabaseAdmin
        .from('simulaciones')
        .delete()
        .eq('id', eventoId)
    } catch {
      // Ignorar si no existen registros legacy
    }

    // 2. Eliminar inscripciones y resultados del evento (respaldo explícito a ON DELETE CASCADE)
    await supabaseAdmin
      .from('resultados_eventos')
      .delete()
      .eq('evento_id', eventoId)

    await supabaseAdmin
      .from('inscripciones_eventos')
      .delete()
      .eq('evento_id', eventoId)

    // 3. Eliminar el evento en public.eventos
    const { error } = await supabaseAdmin
      .from('eventos')
      .delete()
      .eq('id', eventoId)

    if (error) {
      console.error('[eliminarEventoAction] Error:', error)
      return {
        success: false,
        error: 'No se pudo eliminar el evento: ' + error.message,
      }
    }

    revalidateAllEventPaths()
    return { success: true }
  } catch (err: any) {
    console.error('[eliminarEventoAction] Excepción:', err)
    return {
      success: false,
      error: err.message || 'Error inesperado al eliminar el evento.',
    }
  }
}

/**
 * 6. Toggle Rápido de Modalidades Activas de un Evento
 */
export async function actualizarModalidadesEventoAction(
  eventoId: string,
  modalidadesActivas: ModalidadEvento[]
) {
  try {
    const auth = await verificarAdminAutenticado()
    if (!auth.ok) return { success: false, error: auth.error }

    const limpias = Array.from(
      new Set(
        (modalidadesActivas || []).filter((m) => VALID_MODALIDADES.includes(m))
      )
    )

    if (limpias.length === 0) {
      return {
        success: false,
        error: 'El evento debe mantener al menos una modalidad habilitada.',
      }
    }

    const supabaseAdmin = getAdminClient()

    const { error } = await supabaseAdmin
      .from('eventos')
      .update({
        modalidades_activas: limpias,
        updated_at: new Date().toISOString(),
      })
      .eq('id', eventoId)

    if (error) {
      return {
        success: false,
        error: 'No se pudieron actualizar las modalidades: ' + error.message,
      }
    }

    revalidateAllEventPaths(eventoId)
    return { success: true, modalidades_activas: limpias }
  } catch (err: any) {
    return {
      success: false,
      error: err.message || 'Error inesperado al actualizar modalidades.',
    }
  }
}

/**
 * 7. Toggle de Publicación de Tabla de Resultados (tabla_liberada)
 */
export async function toggleTablaLiberadaEventoAction(
  eventoId: string,
  liberar: boolean
) {
  try {
    const auth = await verificarAdminAutenticado()
    if (!auth.ok) return { success: false, error: auth.error }

    const supabaseAdmin = getAdminClient()

    const { error } = await supabaseAdmin
      .from('eventos')
      .update({
        tabla_liberada: liberar,
        updated_at: new Date().toISOString(),
      })
      .eq('id', eventoId)

    if (error) {
      return {
        success: false,
        error: 'Error al cambiar visibilidad del ranking: ' + error.message,
      }
    }

    try {
      await supabaseAdmin
        .from('simulaciones')
        .update({ tabla_liberada: liberar })
        .eq('id', eventoId)
    } catch {
      // Ignorar si no existe en simulaciones
    }

    revalidateAllEventPaths(eventoId)
    return { success: true, tabla_liberada: liberar }
  } catch (err: any) {
    return {
      success: false,
      error: err.message || 'Error al actualizar visibilidad.',
    }
  }
}

interface MiembroEquipoResuelto {
  usuarioId: string
  equipoId: string | null
  partnerUsuarioId: string | null
  partnerNombres: string | null
  dorsal: string | null
  heatAsignado: string | null
  salidaAsignada: string | null
}

/**
 * Resuelve todos los integrantes vinculados por equipo_id (o partner_usuario_id)
 * dentro de un evento para que cualquier actualización de dorsal, heat, salida o tiempo_ms
 * se sincronice atómicamente en ambos atletas.
 */
async function resolverMiembrosEquipoAdmin(
  supabaseAdmin: ReturnType<typeof getAdminClient>,
  eventoId: string,
  usuarioId: string,
  equipoIdParam?: string | null
): Promise<MiembroEquipoResuelto[]> {
  let equipoId = equipoIdParam || null

  const { data: insActual } = await supabaseAdmin
    .from('inscripciones_eventos')
    .select(
      'usuario_id, equipo_id, partner_usuario_id, partner_nombres, dorsal, heat_asignado, salida_asignada'
    )
    .eq('evento_id', eventoId)
    .eq('usuario_id', usuarioId)
    .maybeSingle()

  if (!equipoId && insActual?.equipo_id) {
    equipoId = insActual.equipo_id
  }

  if (equipoId) {
    const { data: miembrosEquipo } = await supabaseAdmin
      .from('inscripciones_eventos')
      .select(
        'usuario_id, equipo_id, partner_usuario_id, partner_nombres, dorsal, heat_asignado, salida_asignada'
      )
      .eq('evento_id', eventoId)
      .eq('equipo_id', equipoId)

    if (miembrosEquipo && miembrosEquipo.length > 0) {
      return miembrosEquipo.map((m: any) => ({
        usuarioId: m.usuario_id,
        equipoId: m.equipo_id || equipoId,
        partnerUsuarioId: m.partner_usuario_id || null,
        partnerNombres: m.partner_nombres || null,
        dorsal: m.dorsal || null,
        heatAsignado: m.heat_asignado || null,
        salidaAsignada: m.salida_asignada || null,
      }))
    }
  }

  if (insActual?.partner_usuario_id) {
    const { data: parRows } = await supabaseAdmin
      .from('inscripciones_eventos')
      .select(
        'usuario_id, equipo_id, partner_usuario_id, partner_nombres, dorsal, heat_asignado, salida_asignada'
      )
      .eq('evento_id', eventoId)
      .in('usuario_id', [usuarioId, insActual.partner_usuario_id])

    if (parRows && parRows.length > 0) {
      return parRows.map((m: any) => ({
        usuarioId: m.usuario_id,
        equipoId: m.equipo_id || equipoId,
        partnerUsuarioId: m.partner_usuario_id || null,
        partnerNombres: m.partner_nombres || null,
        dorsal: m.dorsal || null,
        heatAsignado: m.heat_asignado || null,
        salidaAsignada: m.salida_asignada || null,
      }))
    }
  }

  return [
    {
      usuarioId,
      equipoId,
      partnerUsuarioId: insActual?.partner_usuario_id || null,
      partnerNombres: insActual?.partner_nombres || null,
      dorsal: insActual?.dorsal || null,
      heatAsignado: insActual?.heat_asignado || null,
      salidaAsignada: insActual?.salida_asignada || null,
    },
  ]
}

/**
 * 8. Registrar / Actualizar Tiempo Oficial en Milisegundos (HH:MM:SS.mmm -> tiempo_ms BIGINT)
 *    Si el atleta pertenece a una dupla (equipo_id), sincroniza el MISMO tiempo_ms, dorsal y heat
 *    en las filas de ambos integrantes en public.resultados_eventos.
 */
export async function registrarTiempoEventoMsAction(payload: {
  eventoId: string
  usuarioId: string
  equipoId?: string | null
  modalidad: ModalidadEvento
  tiempoTexto: string
  dorsal?: string | null
  heatAsignado?: string | null
  partnerNombres?: string | null
}) {
  try {
    const auth = await verificarAdminAutenticado()
    if (!auth.ok) return { success: false, error: auth.error }

    const parsed = parseTimeToMs(payload.tiempoTexto)
    if (
      !parsed.valid ||
      typeof parsed.tiempoMs !== 'number' ||
      parsed.tiempoMs <= 0
    ) {
      return {
        success: false,
        error:
          parsed.error ||
          'Tiempo inválido. Ingresa un formato HH:MM:SS.mmm válido (ej. 00:42:15.250).',
      }
    }

    const tiempoMs = parsed.tiempoMs
    const tiempoSegundos = Math.max(1, Math.round(tiempoMs / 1000))
    const modalidadValida: ModalidadEvento = VALID_MODALIDADES.includes(
      payload.modalidad
    )
      ? payload.modalidad
      : 'INDIVIDUAL_M'

    const supabaseAdmin = getAdminClient()
    const miembros = await resolverMiembrosEquipoAdmin(
      supabaseAdmin,
      payload.eventoId,
      payload.usuarioId,
      payload.equipoId
    )

    const nowIso = new Date().toISOString()

    // Upsert sincronizado en resultados_eventos para todos los miembros del equipo (1 individual o 2 dupla)
    const filasResultados = miembros.map((m) => ({
      evento_id: payload.eventoId,
      usuario_id: m.usuarioId,
      modalidad: modalidadValida,
      tiempo_ms: tiempoMs,
      dorsal: payload.dorsal ?? m.dorsal ?? null,
      heat_asignado: payload.heatAsignado ?? m.heatAsignado ?? null,
      salida_asignada: m.salidaAsignada ?? null,
      partner_nombres:
        miembros.length > 1
          ? m.partnerNombres || null
          : payload.partnerNombres ?? m.partnerNombres ?? null,
      estado_participacion: 'CLASIFICADO',
      updated_at: nowIso,
    }))

    const { error: resErr } = await supabaseAdmin
      .from('resultados_eventos')
      .upsert(filasResultados, { onConflict: 'evento_id,usuario_id' })

    if (resErr) {
      console.warn(
        '[registrarTiempoEventoMsAction] Aviso upsert resultados_eventos:',
        resErr
      )
    }

    // Sincronizar participantes_simulacion legacy para cada integrante si aplica
    for (const m of miembros) {
      try {
        const { data: partExistente } = await supabaseAdmin
          .from('participantes_simulacion')
          .select('id')
          .eq('simulacion_id', payload.eventoId)
          .eq('usuario_id', m.usuarioId)
          .maybeSingle()

        if (partExistente?.id) {
          await supabaseAdmin
            .from('participantes_simulacion')
            .update({
              tiempo_resultado_segundos: tiempoSegundos,
              tiempo_ms: tiempoMs,
              modalidad: modalidadValida,
              asistio: true,
            })
            .eq('id', partExistente.id)
        }
      } catch {
        // Ignorar si no aplica
      }
      revalidateAllEventPaths(payload.eventoId, m.usuarioId)
    }

    return {
      success: true,
      tiempoMs,
      formatted: formatMsToTime(tiempoMs),
    }
  } catch (err: any) {
    console.error('[registrarTiempoEventoMsAction] Excepción:', err)
    return {
      success: false,
      error: err.message || 'Error al registrar el tiempo en milisegundos.',
    }
  }
}

/**
 * 9. Toggle de Visibilidad de Heats del Evento (heats_liberados en public.eventos + sync simulaciones)
 */
export async function toggleHeatsLiberadosEventoAction(
  eventoId: string,
  liberar: boolean
) {
  try {
    const auth = await verificarAdminAutenticado()
    if (!auth.ok) return { success: false, error: auth.error }

    const supabaseAdmin = getAdminClient()

    const { error } = await supabaseAdmin
      .from('eventos')
      .update({
        heats_liberados: liberar,
        updated_at: new Date().toISOString(),
      })
      .eq('id', eventoId)

    if (error) {
      return {
        success: false,
        error: 'Error al cambiar visibilidad de heats: ' + error.message,
      }
    }

    try {
      await supabaseAdmin
        .from('simulaciones')
        .update({ heats_liberados: liberar })
        .eq('id', eventoId)
    } catch {
      // Ignorar si no existe en simulaciones
    }

    revalidateAllEventPaths(eventoId)
    return { success: true, heats_liberados: liberar }
  } catch (err: any) {
    return {
      success: false,
      error: err.message || 'Error al actualizar visibilidad de heats.',
    }
  }
}

/**
 * 10. Inscribir o Actualizar Atleta / Dupla en un Evento desde el Workspace Admin
 *     - Si es una dupla con partnerUsuarioId (alta manual o edición), crea/actualiza AMBAS filas
 *       bajo el mismo equipo_id respetando el orden [Titular] & [Compañero].
 *     - Si el atleta ya pertenece a un equipo_id (ej. Drag & Drop de Heat o edición de Dorsal),
 *       sincroniza dorsal, heat_asignado, salida_asignada y modalidad en AMBAS filas.
 */
export async function guardarParticipanteEventoAdminAction(payload: {
  eventoId: string
  usuarioId: string
  equipoId?: string | null
  partnerUsuarioId?: string | null
  modalidad: ModalidadEvento
  dorsal?: string | null
  heatAsignado?: string | null
  salidaAsignada?: string | null
  partnerNombres?: string | null
}) {
  try {
    const auth = await verificarAdminAutenticado()
    if (!auth.ok) return { success: false, error: auth.error }

    if (!payload.eventoId || !payload.usuarioId) {
      return { success: false, error: 'Evento y atleta son obligatorios.' }
    }

    const modalidadValida: ModalidadEvento = VALID_MODALIDADES.includes(
      payload.modalidad
    )
      ? payload.modalidad
      : 'INDIVIDUAL_M'

    const dorsalLimpio = payload.dorsal?.trim() || null
    const heatLimpio = payload.heatAsignado?.trim() || null
    const salidaLimpia = payload.salidaAsignada?.trim()
      ? formatHora12h(payload.salidaAsignada.trim())
      : null
    const partnerLimpio = payload.partnerNombres?.trim() || null
    const nowIso = new Date().toISOString()

    const supabaseAdmin = getAdminClient()

    // Caso A: Inscripción o edición explícita de una Dupla con 2 atletas registrados
    const partnerIdValido =
      modalidadValida.startsWith('DUPLA_') &&
      payload.partnerUsuarioId &&
      payload.partnerUsuarioId !== payload.usuarioId
        ? payload.partnerUsuarioId
        : null

    if (partnerIdValido) {
      const miembrosPrevios = await resolverMiembrosEquipoAdmin(
        supabaseAdmin,
        payload.eventoId,
        payload.usuarioId,
        payload.equipoId
      )
      const equipoIdFinal =
        payload.equipoId ||
        miembrosPrevios.find((m) => m.equipoId)?.equipoId ||
        crypto.randomUUID()

      const { data: perfiles } = await supabaseAdmin
        .from('usuarios')
        .select('id, nombres')
        .in('id', [payload.usuarioId, partnerIdValido])

      const nombreTitular =
        perfiles?.find((p: any) => p.id === payload.usuarioId)?.nombres ||
        'Atleta'
      const nombrePartner =
        perfiles?.find((p: any) => p.id === partnerIdValido)?.nombres ||
        partnerLimpio ||
        'Compañero'

      const { error: insErr } = await supabaseAdmin
        .from('inscripciones_eventos')
        .upsert(
          [
            {
              evento_id: payload.eventoId,
              usuario_id: payload.usuarioId,
              modalidad: modalidadValida,
              estado: 'CONFIRMADA',
              equipo_id: equipoIdFinal,
              partner_usuario_id: partnerIdValido,
              partner_nombres: nombrePartner,
              dorsal: dorsalLimpio,
              heat_asignado: heatLimpio,
              salida_asignada: salidaLimpia,
              updated_at: nowIso,
            },
            {
              evento_id: payload.eventoId,
              usuario_id: partnerIdValido,
              modalidad: modalidadValida,
              estado: 'CONFIRMADA',
              equipo_id: equipoIdFinal,
              partner_usuario_id: payload.usuarioId,
              partner_nombres: nombreTitular,
              dorsal: dorsalLimpio,
              heat_asignado: heatLimpio,
              salida_asignada: salidaLimpia,
              updated_at: nowIso,
            },
          ],
          { onConflict: 'evento_id,usuario_id' }
        )

      if (insErr) {
        return {
          success: false,
          error: 'Error al guardar inscripción de la dupla: ' + insErr.message,
        }
      }

      // Preservar titularidad [Titular] & [Compañero] en invitaciones_duplas
      try {
        const { data: invExistente } = await supabaseAdmin
          .from('invitaciones_duplas')
          .select('id')
          .eq('evento_id', payload.eventoId)
          .eq('equipo_id', equipoIdFinal)
          .maybeSingle()

        if (!invExistente?.id) {
          await supabaseAdmin.from('invitaciones_duplas').insert({
            evento_id: payload.eventoId,
            modalidad: modalidadValida,
            remitente_id: payload.usuarioId,
            destinatario_id: partnerIdValido,
            estado: 'ACEPTADA',
            equipo_id: equipoIdFinal,
          })
        }
      } catch {
        // No crítico si ya existe
      }

      const paresSync = [
        { uid: payload.usuarioId, pNombre: nombrePartner },
        { uid: partnerIdValido, pNombre: nombreTitular },
      ]
      for (const item of paresSync) {
        await supabaseAdmin
          .from('resultados_eventos')
          .update({
            modalidad: modalidadValida,
            dorsal: dorsalLimpio,
            heat_asignado: heatLimpio,
            salida_asignada: salidaLimpia,
            partner_nombres: item.pNombre,
            updated_at: nowIso,
          })
          .eq('evento_id', payload.eventoId)
          .eq('usuario_id', item.uid)

        try {
          await supabaseAdmin
            .from('participantes_simulacion')
            .update({
              dorsal: dorsalLimpio,
              heat_asignado: heatLimpio,
              salida_asignada: salidaLimpia,
              partner_nombres: item.pNombre,
              modalidad: modalidadValida,
            })
            .eq('simulacion_id', payload.eventoId)
            .eq('usuario_id', item.uid)
        } catch {
          // Ignorar si no aplica
        }
        revalidateAllEventPaths(payload.eventoId, item.uid)
      }

      return { success: true, equipoId: equipoIdFinal }
    }

    // Caso B: Actualización de participante individual O de dupla ya existente (Drag & Drop, Dorsal, Heat)
    const miembros = await resolverMiembrosEquipoAdmin(
      supabaseAdmin,
      payload.eventoId,
      payload.usuarioId,
      payload.equipoId
    )

    if (miembros.length > 1) {
      const filasUpsert = miembros.map((m) => ({
        evento_id: payload.eventoId,
        usuario_id: m.usuarioId,
        modalidad: modalidadValida,
        estado: 'CONFIRMADA',
        equipo_id: m.equipoId,
        partner_usuario_id: m.partnerUsuarioId,
        partner_nombres: m.partnerNombres,
        dorsal: dorsalLimpio,
        heat_asignado: heatLimpio,
        salida_asignada: salidaLimpia,
        updated_at: nowIso,
      }))

      const { error: insErr } = await supabaseAdmin
        .from('inscripciones_eventos')
        .upsert(filasUpsert, { onConflict: 'evento_id,usuario_id' })

      if (insErr) {
        return {
          success: false,
          error: 'Error al sincronizar datos de la dupla: ' + insErr.message,
        }
      }

      for (const m of miembros) {
        await supabaseAdmin
          .from('resultados_eventos')
          .update({
            modalidad: modalidadValida,
            dorsal: dorsalLimpio,
            heat_asignado: heatLimpio,
            salida_asignada: salidaLimpia,
            partner_nombres: m.partnerNombres,
            updated_at: nowIso,
          })
          .eq('evento_id', payload.eventoId)
          .eq('usuario_id', m.usuarioId)

        try {
          await supabaseAdmin
            .from('participantes_simulacion')
            .update({
              dorsal: dorsalLimpio,
              heat_asignado: heatLimpio,
              salida_asignada: salidaLimpia,
              partner_nombres: m.partnerNombres,
              modalidad: modalidadValida,
            })
            .eq('simulacion_id', payload.eventoId)
            .eq('usuario_id', m.usuarioId)
        } catch {
          // Ignorar si no aplica
        }
        revalidateAllEventPaths(payload.eventoId, m.usuarioId)
      }

      return { success: true }
    }

    // Inscripción / edición individual simple
    const { error: insErr } = await supabaseAdmin
      .from('inscripciones_eventos')
      .upsert(
        {
          evento_id: payload.eventoId,
          usuario_id: payload.usuarioId,
          modalidad: modalidadValida,
          estado: 'CONFIRMADA',
          dorsal: dorsalLimpio,
          heat_asignado: heatLimpio,
          salida_asignada: salidaLimpia,
          partner_nombres: partnerLimpio,
          updated_at: nowIso,
        },
        { onConflict: 'evento_id,usuario_id' }
      )

    if (insErr) {
      return {
        success: false,
        error: 'Error al guardar inscripción del atleta: ' + insErr.message,
      }
    }

    await supabaseAdmin
      .from('resultados_eventos')
      .update({
        modalidad: modalidadValida,
        dorsal: dorsalLimpio,
        heat_asignado: heatLimpio,
        salida_asignada: salidaLimpia,
        partner_nombres: partnerLimpio,
        updated_at: nowIso,
      })
      .eq('evento_id', payload.eventoId)
      .eq('usuario_id', payload.usuarioId)

    try {
      await supabaseAdmin
        .from('participantes_simulacion')
        .update({
          dorsal: dorsalLimpio,
          heat_asignado: heatLimpio,
          salida_asignada: salidaLimpia,
          partner_nombres: partnerLimpio,
          modalidad: modalidadValida,
        })
        .eq('simulacion_id', payload.eventoId)
        .eq('usuario_id', payload.usuarioId)
    } catch {
      // Ignorar si no aplica
    }

    revalidateAllEventPaths(payload.eventoId, payload.usuarioId)
    return { success: true }
  } catch (err: any) {
    return {
      success: false,
      error: err.message || 'Error al guardar datos del participante.',
    }
  }
}

/**
 * 11. Auto-Asignar Heats Respetando Estrictamente `evento.configuracion_heats`
 */
export async function autoAsignarHeatsPorEventoAction(eventoId: string) {
  try {
    const auth = await verificarAdminAutenticado()
    if (!auth.ok) return { success: false, error: auth.error }

    const supabaseAdmin = getAdminClient()

    // 1. Obtener evento y su configuracion_heats
    const { data: evData, error: evErr } = await supabaseAdmin
      .from('eventos')
      .select('id, nombre, configuracion_heats')
      .eq('id', eventoId)
      .maybeSingle()

    if (evErr || !evData) {
      return {
        success: false,
        error: 'No se pudo consultar la configuración del evento.',
      }
    }

    const heatsConfigurados = sanitizarConfiguracionHeats(
      evData.configuracion_heats
    )

    if (heatsConfigurados.length === 0) {
      return {
        success: false,
        error:
          'Primero debes parametrizar y guardar la estructura de Heats del evento antes de auto-asignar atletas.',
      }
    }

    // 2. Obtener inscritos / participantes de ESTE evento (agrupando duplas por equipo_id en 1 solo cupo)
    const { data: inscripciones } = await supabaseAdmin
      .from('inscripciones_eventos')
      .select('id, usuario_id, modalidad, dorsal, partner_nombres, equipo_id, partner_usuario_id')
      .eq('evento_id', eventoId)

    const { data: resultadosEv } = await supabaseAdmin
      .from('resultados_eventos')
      .select('id, usuario_id, modalidad, dorsal, partner_nombres')
      .eq('evento_id', eventoId)

    const { data: partSim } = await supabaseAdmin
      .from('participantes_simulacion')
      .select('id, usuario_id, modalidad, dorsal, partner_nombres')
      .or(`simulacion_id.eq.${eventoId},evento_id.eq.${eventoId}`)

    interface UnidadCompetitiva {
      key: string
      usuarioIds: string[]
      modalidad: ModalidadEvento
    }

    const unidadesMap = new Map<string, UnidadCompetitiva>()
    const usuariosProcesados = new Set<string>()

    inscripciones?.forEach((i: any) => {
      if (!i.usuario_id) return
      const mod: ModalidadEvento = VALID_MODALIDADES.includes(i.modalidad)
        ? i.modalidad
        : 'INDIVIDUAL_M'
      const unitKey = i.equipo_id ? `eq:${i.equipo_id}` : `usr:${i.usuario_id}`
      const existente = unidadesMap.get(unitKey)
      if (!existente) {
        unidadesMap.set(unitKey, {
          key: unitKey,
          usuarioIds: [i.usuario_id],
          modalidad: mod,
        })
      } else if (!existente.usuarioIds.includes(i.usuario_id)) {
        existente.usuarioIds.push(i.usuario_id)
      }
      usuariosProcesados.add(i.usuario_id)
    })

    resultadosEv?.forEach((r: any) => {
      if (r.usuario_id && !usuariosProcesados.has(r.usuario_id)) {
        unidadesMap.set(`usr:${r.usuario_id}`, {
          key: `usr:${r.usuario_id}`,
          usuarioIds: [r.usuario_id],
          modalidad: VALID_MODALIDADES.includes(r.modalidad)
            ? r.modalidad
            : 'INDIVIDUAL_M',
        })
        usuariosProcesados.add(r.usuario_id)
      }
    })

    partSim?.forEach((p: any) => {
      if (p.usuario_id && !usuariosProcesados.has(p.usuario_id)) {
        unidadesMap.set(`usr:${p.usuario_id}`, {
          key: `usr:${p.usuario_id}`,
          usuarioIds: [p.usuario_id],
          modalidad: VALID_MODALIDADES.includes(p.modalidad)
            ? p.modalidad
            : 'INDIVIDUAL_M',
        })
        usuariosProcesados.add(p.usuario_id)
      }
    })

    if (unidadesMap.size === 0) {
      return {
        success: false,
        error: 'Este evento aún no tiene atletas inscritos para asignar heats.',
      }
    }

    // 3. Obtener promedios históricos de los atletas inscritos
    const userIds = Array.from(usuariosProcesados)
    const { data: tiempos } = await supabaseAdmin
      .from('tiempos_historicos')
      .select('usuario_id, tiempo_segundos, tiempo_ms')
      .in('usuario_id', userIds)

    const promMap = new Map<string, number>()
    const rawTiempos = new Map<string, number[]>()
    tiempos?.forEach((t: any) => {
      const ms =
        typeof t.tiempo_ms === 'number' && t.tiempo_ms > 0
          ? t.tiempo_ms
          : typeof t.tiempo_segundos === 'number' && t.tiempo_segundos > 0
            ? t.tiempo_segundos * 1000
            : 0
      if (ms > 0 && t.usuario_id) {
        const arr = rawTiempos.get(t.usuario_id) || []
        arr.push(ms)
        rawTiempos.set(t.usuario_id, arr)
      }
    })
    rawTiempos.forEach((arr, uid) => {
      const sum = arr.reduce((a, b) => a + b, 0)
      promMap.set(uid, Math.round(sum / arr.length))
    })

    const getUnidadPromedio = (u: UnidadCompetitiva): number => {
      const vals = u.usuarioIds
        .map((uid) => promMap.get(uid) || 0)
        .filter((v) => v > 0)
      if (vals.length === 0) return 0
      return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length)
    }

    // 4. Asignar equipos/atletas respetando estrictamente la modalidad y capacidad_maxima (1 dupla = 1 cupo)
    let totalAsignados = 0
    let totalSinCupo = 0
    const detalleSinCupo: string[] = []

    for (const modObj of MODALIDADES_EVENTO) {
      const unidadesModalidad = Array.from(unidadesMap.values()).filter(
        (u) => u.modalidad === modObj.code
      )
      if (unidadesModalidad.length === 0) continue

      unidadesModalidad.sort((a, b) => {
        const promA = getUnidadPromedio(a)
        const promB = getUnidadPromedio(b)
        if (!promA && promB) return 1
        if (promA && !promB) return -1
        return promA - promB
      })

      const heatsDeModalidad = heatsConfigurados
        .filter((h) => h.modalidad === modObj.code)
        .sort((a, b) => a.numero - b.numero)

      let cursorUnidad = 0

      for (const heatCfg of heatsDeModalidad) {
        const cupos = Math.max(1, heatCfg.capacidad_maxima || 10)
        const asignadosAEsteHeat = unidadesModalidad.slice(
          cursorUnidad,
          cursorUnidad + cupos
        )
        cursorUnidad += asignadosAEsteHeat.length

        for (const unidad of asignadosAEsteHeat) {
          totalAsignados++
          for (const uid of unidad.usuarioIds) {
            await persistirAsignacionHeatAtleta(
              supabaseAdmin,
              eventoId,
              uid,
              unidad.modalidad,
              heatCfg.nombre,
              heatCfg.hora_salida || null
            )
          }
        }
      }

      const sobrantes = unidadesModalidad.slice(cursorUnidad)
      if (sobrantes.length > 0) {
        totalSinCupo += sobrantes.length
        detalleSinCupo.push(`${sobrantes.length} en ${modObj.label}`)
        for (const unidadSobrante of sobrantes) {
          for (const uid of unidadSobrante.usuarioIds) {
            await persistirAsignacionHeatAtleta(
              supabaseAdmin,
              eventoId,
              uid,
              unidadSobrante.modalidad,
              null,
              null
            )
          }
        }
      }
    }

    revalidateAllEventPaths(eventoId)
    return {
      success: true,
      totalAsignados,
      totalSinCupo,
      detalleSinCupo,
      totalHeats: heatsConfigurados.length,
    }
  } catch (err: any) {
    return {
      success: false,
      error: err.message || 'Error al auto-asignar heats del evento.',
    }
  }
}

async function persistirAsignacionHeatAtleta(
  supabaseAdmin: any,
  eventoId: string,
  usuarioId: string,
  modalidad: ModalidadEvento,
  heatNombre: string | null,
  horaSalida: string | null
) {
  await supabaseAdmin
    .from('inscripciones_eventos')
    .upsert(
      {
        evento_id: eventoId,
        usuario_id: usuarioId,
        modalidad,
        estado: 'CONFIRMADA',
        heat_asignado: heatNombre,
        salida_asignada: horaSalida,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'evento_id,usuario_id' }
    )

  await supabaseAdmin
    .from('resultados_eventos')
    .update({
      heat_asignado: heatNombre,
      salida_asignada: horaSalida,
      updated_at: new Date().toISOString(),
    })
    .eq('evento_id', eventoId)
    .eq('usuario_id', usuarioId)

  try {
    await supabaseAdmin
      .from('participantes_simulacion')
      .update({
        heat_asignado: heatNombre,
        salida_asignada: horaSalida,
      })
      .or(`simulacion_id.eq.${eventoId},evento_id.eq.${eventoId}`)
      .eq('usuario_id', usuarioId)
  } catch {
    // Ignorar si no aplica
  }
}
