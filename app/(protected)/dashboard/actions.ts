'use server'

import crypto from 'crypto'
import { createClient } from '@/src/utils/supabase/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { revalidatePath } from 'next/cache'
import {
  ModalidadDupla,
  ModalidadEvento,
  MODALIDADES_EVENTO,
  SexoAtleta,
} from '@/src/types'
import {
  normalizarSexo,
  obtenerSexoCompaneroRequerido,
  validarModalidadIndividualSexo,
  validarCompatibilidadDupla,
} from '@/src/lib/sexo-rules'
import {
  enviarCorreoInvitacionDupla,
  enviarCorreoRespuestaDupla,
} from '@/src/lib/notifications'

const VALID_MODALIDADES: ModalidadEvento[] = MODALIDADES_EVENTO.map(
  (m) => m.code
)
const VALID_MODALIDADES_DUPLA: ModalidadDupla[] = [
  'DUPLA_M',
  'DUPLA_F',
  'DUPLA_MIXTA',
]

function getAdminClient() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

function esFechaEventoVigente(fechaIso: string | null | undefined): boolean {
  if (!fechaIso) return false
  const ms = new Date(fechaIso).getTime()
  return Number.isFinite(ms) && ms >= Date.now()
}

/**
 * Resuelve el sexo ('M' | 'F' | null) de un usuario consultando public.usuarios.sexo
 * y usando auth.users.user_metadata.sexo como respaldo.
 */
async function obtenerSexoUsuarioAdmin(
  supabaseAdmin: ReturnType<typeof getAdminClient>,
  userId: string
): Promise<SexoAtleta | null> {
  const { data, error } = await supabaseAdmin
    .from('usuarios')
    .select('sexo')
    .eq('id', userId)
    .maybeSingle()

  const dbSexo = !error ? normalizarSexo((data as any)?.sexo) : null
  if (dbSexo) return dbSexo

  try {
    const { data: authInfo } = await supabaseAdmin.auth.admin.getUserById(userId)
    return normalizarSexo(authInfo?.user?.user_metadata?.sexo)
  } catch {
    return null
  }
}

/**
 * Permite a atletas históricos con `sexo = null` definir y guardar su categoría competitiva ('M' | 'F').
 */
export async function actualizarSexoAtletaAction(sexo: SexoAtleta): Promise<{
  success: boolean
  sexo?: SexoAtleta
  error?: string
}> {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return { success: false, error: 'Debes iniciar sesión para actualizar tu categoría.' }
    }

    const sexoValido = normalizarSexo(sexo)
    if (!sexoValido) {
      return { success: false, error: 'Categoría competitiva inválida. Selecciona Hombre o Mujer.' }
    }

    const supabaseAdmin = getAdminClient()

    // 1. Guardar en auth.users user_metadata preservando los campos previos
    const currentMeta = (user.user_metadata || {}) as Record<string, any>
    await supabaseAdmin.auth.admin.updateUserById(user.id, {
      user_metadata: {
        ...currentMeta,
        sexo: sexoValido,
      },
    })

    // 2. Guardar en public.usuarios.sexo
    const { error: updErr } = await supabaseAdmin
      .from('usuarios')
      .update({ sexo: sexoValido })
      .eq('id', user.id)

    if (updErr && !updErr.message?.includes('sexo')) {
      return {
        success: false,
        error: 'No se pudo guardar tu categoría competitiva: ' + updErr.message,
      }
    }

    revalidatePath('/dashboard')
    revalidatePath('/dashboard/perfil')
    revalidatePath('/dashboard/competicion')
    revalidatePath('/admin/atletas')
    revalidatePath(`/admin/atletas/${user.id}`)

    return { success: true, sexo: sexoValido }
  } catch (err: any) {
    console.error('[actualizarSexoAtletaAction] Excepción:', err)
    return {
      success: false,
      error: err.message || 'Error inesperado al guardar tu categoría.',
    }
  }
}

export async function obtenerEstadoAtleta() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { success: false, error: 'No autenticado' }
  }

  const { data: usuario, error: userError } = await supabase
    .from('usuarios')
    .select('id, nombres, cedula, telefono, email, talla_franela, rol')
    .eq('id', user.id)
    .maybeSingle()

  if (userError) {
    return { success: false, error: userError.message }
  }

  return { success: true, data: usuario }
}

export interface InscribirseEnEventoPayload {
  eventoId: string
  modalidad: ModalidadEvento
}

/**
 * Inscripción idempotente para modalidades INDIVIDUALES en eventos con estado 'INSCRIPCIONES_ABIERTAS'
 * y fecha futura/actual.
 * REGLA DE ORO: Las modalidades DUPLA_* NO pueden inscribirse directamente aquí;
 * deben crear una invitación en public.invitaciones_duplas vía enviarInvitacionDuplaAction.
 */
export async function inscribirseEnEventoAction(
  payload: InscribirseEnEventoPayload
) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return { success: false, error: 'Debes iniciar sesión para inscribirte.' }
    }

    if (!payload.eventoId) {
      return { success: false, error: 'Evento no especificado.' }
    }

    if (!VALID_MODALIDADES.includes(payload.modalidad)) {
      return { success: false, error: 'Modalidad seleccionada inválida.' }
    }

    if (payload.modalidad.startsWith('DUPLA_')) {
      return {
        success: false,
        error:
          'Para competir en Dupla debes seleccionar a un compañero registrado y enviarle una invitación.',
      }
    }

    const supabaseAdmin = getAdminClient()

    // 0. Blindaje estricto de categoría competitiva (sexo del atleta vs modalidad)
    const sexoAtleta = await obtenerSexoUsuarioAdmin(supabaseAdmin, user.id)
    const validacionSexo = validarModalidadIndividualSexo(
      sexoAtleta,
      payload.modalidad
    )
    if (!validacionSexo.valid) {
      return {
        success: false,
        error: validacionSexo.error,
      }
    }

    // 1. Verificar evento abierto y con fecha vigente (>= ahora)
    const { data: evento, error: evError } = await supabaseAdmin
      .from('eventos')
      .select('id, nombre, tipo, estado, fecha_evento, modalidades_activas')
      .eq('id', payload.eventoId)
      .maybeSingle()

    if (evError || !evento) {
      return {
        success: false,
        error: 'El evento solicitado no existe o no se encuentra disponible.',
      }
    }

    if (
      evento.estado !== 'INSCRIPCIONES_ABIERTAS' ||
      !esFechaEventoVigente(evento.fecha_evento)
    ) {
      return {
        success: false,
        error:
          'Las inscripciones para este evento no están disponibles o la fecha ya pasó.',
      }
    }

    const modalidadesHabilitadas: ModalidadEvento[] = Array.isArray(
      evento.modalidades_activas
    )
      ? evento.modalidades_activas
      : VALID_MODALIDADES

    if (!modalidadesHabilitadas.includes(payload.modalidad)) {
      return {
        success: false,
        error:
          'La modalidad seleccionada no está habilitada para este evento.',
      }
    }

    // 2. Bloqueo estricto si el atleta ya tiene una inscripción activa (individual o dupla) en este evento
    const { data: existente } = await supabaseAdmin
      .from('inscripciones_eventos')
      .select('*')
      .eq('evento_id', payload.eventoId)
      .eq('usuario_id', user.id)
      .neq('estado', 'CANCELADA')
      .maybeSingle()

    if (existente?.id) {
      revalidatePath('/dashboard')
      revalidatePath('/dashboard/competicion')
      return {
        success: false,
        alreadyRegistered: true,
        error: 'Ya tienes una inscripción activa en este evento.',
        data: existente,
      }
    }

    // 3. Insertar inscripción individual en public.inscripciones_eventos
    const { data: nuevaInscripcion, error: insError } = await supabaseAdmin
      .from('inscripciones_eventos')
      .insert({
        evento_id: payload.eventoId,
        usuario_id: user.id,
        modalidad: payload.modalidad,
        estado: 'CONFIRMADA',
      })
      .select('*')
      .single()

    if (insError) {
      if (insError.code === '23505') {
        const { data: recuperada } = await supabaseAdmin
          .from('inscripciones_eventos')
          .select('*')
          .eq('evento_id', payload.eventoId)
          .eq('usuario_id', user.id)
          .maybeSingle()

        revalidatePath('/dashboard')
        revalidatePath('/dashboard/competicion')
        return {
          success: true,
          alreadyRegistered: true,
          data: recuperada,
        }
      }

      console.error('[inscribirseEnEventoAction] Error:', insError)
      return {
        success: false,
        error: 'No se pudo procesar tu inscripción: ' + insError.message,
      }
    }

    // Cancelar invitaciones pendientes del atleta en ese evento si existían
    try {
      await supabaseAdmin
        .from('invitaciones_duplas')
        .update({ estado: 'CANCELADA' })
        .eq('evento_id', payload.eventoId)
        .eq('estado', 'PENDIENTE')
        .or(`remitente_id.eq.${user.id},destinatario_id.eq.${user.id}`)
    } catch {
      // No crítico
    }

    revalidatePath('/dashboard')
    revalidatePath('/dashboard/competicion')
    revalidatePath('/admin/eventos')
    revalidatePath(`/admin/eventos/${payload.eventoId}`)

    return {
      success: true,
      alreadyRegistered: false,
      data: nuevaInscripcion,
    }
  } catch (err: any) {
    console.error('[inscribirseEnEventoAction] Excepción:', err)
    return {
      success: false,
      error: err.message || 'Error inesperado al procesar la inscripción.',
    }
  }
}

// ============================================================================
// SISTEMA DE INVITACIONES INTERNAS PARA DUPLAS
// ============================================================================

export interface AtletaCandidatoDupla {
  id: string
  nombres: string
  email: string
  sexo: SexoAtleta | null
}

function normalizarTextoBusqueda(raw: string): string {
  return (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

/**
 * Busca atletas registrados disponibles para invitar como compañero en un evento.
 * - Retorna { id, nombres, email, sexo } para diferenciar atletas con el mismo nombre.
 * - Filtra estrictamente por sexo compatible cuando se indica modalidad:
 *   DUPLA_M -> 'M', DUPLA_F -> 'F', DUPLA_MIXTA -> sexo opuesto al remitente.
 */
export async function buscarAtletasParaDuplaAction(
  eventoId: string,
  busqueda: string,
  modalidad?: ModalidadDupla
): Promise<{
  success: boolean
  atletas: AtletaCandidatoDupla[]
  error?: string
}> {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return { success: false, atletas: [], error: 'Sesión no autenticada.' }
    }

    const q = normalizarTextoBusqueda(busqueda)
    const supabaseAdmin = getAdminClient()

    // Determinar sexo requerido del compañero si se especificó modalidad
    let sexoRequerido: SexoAtleta | null = null
    if (modalidad && VALID_MODALIDADES_DUPLA.includes(modalidad)) {
      const sexoRemitente = await obtenerSexoUsuarioAdmin(supabaseAdmin, user.id)
      sexoRequerido = obtenerSexoCompaneroRequerido(sexoRemitente, modalidad)
      if (!sexoRequerido) {
        return { success: true, atletas: [] }
      }
    }

    // Obtener usuarios ya inscritos en este evento para excluirlos
    const { data: inscritosEv } = await supabaseAdmin
      .from('inscripciones_eventos')
      .select('usuario_id')
      .eq('evento_id', eventoId)

    const inscritosSet = new Set<string>(
      (inscritosEv || []).map((i: any) => i.usuario_id).filter(Boolean)
    )
    inscritosSet.add(user.id)

    let usuariosRes = await supabaseAdmin
      .from('usuarios')
      .select('id, nombres, email, sexo, rol')
      .ilike('rol', 'atleta')
      .neq('id', user.id)
      .order('nombres', { ascending: true })

    if (usuariosRes.error && usuariosRes.error.message?.includes('sexo')) {
      const retry = await supabaseAdmin
        .from('usuarios')
        .select('id, nombres, email, rol')
        .ilike('rol', 'atleta')
        .neq('id', user.id)
        .order('nombres', { ascending: true })
      usuariosRes = retry as any
    }

    if (usuariosRes.error) {
      return {
        success: false,
        atletas: [],
        error: 'Error buscando atletas registrados.',
      }
    }

    const atletas: AtletaCandidatoDupla[] = (usuariosRes.data || [])
      .filter((u: any) => {
        if (!u.id || !u.nombres || inscritosSet.has(u.id)) return false
        const uSexo = normalizarSexo(u.sexo)
        if (sexoRequerido && uSexo !== sexoRequerido) return false
        if (!q) return true
        const nombreNorm = normalizarTextoBusqueda(u.nombres)
        const emailNorm = normalizarTextoBusqueda(u.email || '')
        return nombreNorm.includes(q) || emailNorm.includes(q)
      })
      .slice(0, 30)
      .map((u: any) => ({
        id: u.id,
        nombres: (u.nombres || '').trim(),
        email: (u.email || '').trim().toLowerCase(),
        sexo: normalizarSexo(u.sexo),
      }))

    return { success: true, atletas }
  } catch (err: any) {
    console.error('[buscarAtletasParaDuplaAction] Excepción:', err)
    return {
      success: false,
      atletas: [],
      error: err.message || 'Error inesperado buscando atletas.',
    }
  }
}

/**
 * Envía una invitación interna de Dupla (estado = 'PENDIENTE').
 * REGLA DE ORO: NO inscribe todavía a ninguno de los dos en inscripciones_eventos.
 * Dispara el webhook INVITACION_DUPLA hacia n8n.
 */
export async function enviarInvitacionDuplaAction(payload: {
  eventoId: string
  modalidad: ModalidadDupla
  destinatarioId: string
}): Promise<{
  success: boolean
  invitacionId?: string
  error?: string
}> {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return { success: false, error: 'Debes iniciar sesión para invitar.' }
    }

    if (!payload.eventoId || !payload.destinatarioId) {
      return {
        success: false,
        error: 'Debes seleccionar un evento y un compañero registrado.',
      }
    }

    if (!VALID_MODALIDADES_DUPLA.includes(payload.modalidad)) {
      return { success: false, error: 'Modalidad de dupla inválida.' }
    }

    if (payload.destinatarioId === user.id) {
      return {
        success: false,
        error: 'No puedes enviarte una invitación de dupla a ti mismo.',
      }
    }

    const supabaseAdmin = getAdminClient()

    // 1. Validar evento abierto y futuro
    const { data: evento } = await supabaseAdmin
      .from('eventos')
      .select('id, nombre, estado, fecha_evento, modalidades_activas')
      .eq('id', payload.eventoId)
      .maybeSingle()

    if (
      !evento ||
      evento.estado !== 'INSCRIPCIONES_ABIERTAS' ||
      !esFechaEventoVigente(evento.fecha_evento)
    ) {
      return {
        success: false,
        error:
          'Este evento no tiene inscripciones abiertas o su fecha ya pasó.',
      }
    }

    const modsActivas: ModalidadEvento[] = Array.isArray(
      evento.modalidades_activas
    )
      ? evento.modalidades_activas
      : VALID_MODALIDADES

    if (!modsActivas.includes(payload.modalidad)) {
      return {
        success: false,
        error: 'Esta modalidad de dupla no está habilitada en este evento.',
      }
    }

    // 2. Obtener datos de remitente y destinatario
    const { data: perfiles } = await supabaseAdmin
      .from('usuarios')
      .select('id, nombres, email')
      .in('id', [user.id, payload.destinatarioId])

    const remitente = perfiles?.find((p) => p.id === user.id)
    const destinatario = perfiles?.find((p) => p.id === payload.destinatarioId)

    if (!remitente || !destinatario) {
      return {
        success: false,
        error: 'No se encontró el perfil del atleta seleccionado.',
      }
    }

    // 2.5 Validación cruzada estricta de Sexo / Categoría Competitiva
    const [sexoRemitente, sexoDestinatario] = await Promise.all([
      obtenerSexoUsuarioAdmin(supabaseAdmin, user.id),
      obtenerSexoUsuarioAdmin(supabaseAdmin, payload.destinatarioId),
    ])
    const compatibilidad = validarCompatibilidadDupla(
      sexoRemitente,
      sexoDestinatario,
      payload.modalidad
    )
    if (!compatibilidad.valid) {
      return {
        success: false,
        error: compatibilidad.error,
      }
    }

    // 3. Validar que NINGUNO de los dos tenga ya una inscripción activa en este evento
    const { data: inscripcionesExistentes } = await supabaseAdmin
      .from('inscripciones_eventos')
      .select('id, usuario_id')
      .eq('evento_id', payload.eventoId)
      .neq('estado', 'CANCELADA')
      .in('usuario_id', [user.id, payload.destinatarioId])

    if (inscripcionesExistentes && inscripcionesExistentes.length > 0) {
      const yaEstoyInscrito = inscripcionesExistentes.some(
        (i) => i.usuario_id === user.id
      )
      return {
        success: false,
        error: yaEstoyInscrito
          ? 'Ya te encuentras inscrito en este evento.'
          : `${destinatario.nombres} ya se encuentra inscrito en este evento.`,
      }
    }

    // 4. Protecciones anti-spam en invitaciones de dupla:
    //    4.1 Validar que no exista ya una invitación PENDIENTE hacia este mismo destinatario en este evento
    const { data: duplicadaMismoDestino } = await supabaseAdmin
      .from('invitaciones_duplas')
      .select('id')
      .eq('evento_id', payload.eventoId)
      .eq('remitente_id', user.id)
      .eq('destinatario_id', payload.destinatarioId)
      .eq('estado', 'PENDIENTE')
      .maybeSingle()

    if (duplicadaMismoDestino?.id) {
      return {
        success: false,
        error: `Ya enviaste una invitación pendiente a ${destinatario.nombres} para este evento.`,
      }
    }

    //    4.2 Validar que el remitente no tenga otra invitación PENDIENTE activa en este evento
    const { data: pendienteExistente } = await supabaseAdmin
      .from('invitaciones_duplas')
      .select('id, destinatario_id')
      .eq('evento_id', payload.eventoId)
      .eq('remitente_id', user.id)
      .eq('estado', 'PENDIENTE')
      .maybeSingle()

    if (pendienteExistente?.id) {
      return {
        success: false,
        error:
          'Ya tienes una invitación pendiente en este evento. Cancélala si deseas invitar a otro compañero.',
      }
    }

    //    4.3 Límite anti-spam: máximo 5 invitaciones enviadas por remitente para un mismo evento
    const { count: totalEnviadasEvento } = await supabaseAdmin
      .from('invitaciones_duplas')
      .select('id', { count: 'exact', head: true })
      .eq('evento_id', payload.eventoId)
      .eq('remitente_id', user.id)

    if ((totalEnviadasEvento ?? 0) >= 5) {
      return {
        success: false,
        error:
          'Has alcanzado el límite máximo de 5 invitaciones enviadas para este evento.',
      }
    }

    // 5. Crear invitación en public.invitaciones_duplas (SIN inscribir todavía)
    const { data: nuevaInv, error: invErr } = await supabaseAdmin
      .from('invitaciones_duplas')
      .insert({
        evento_id: payload.eventoId,
        modalidad: payload.modalidad,
        remitente_id: user.id,
        destinatario_id: payload.destinatarioId,
        estado: 'PENDIENTE',
      })
      .select('id')
      .single()

    if (invErr || !nuevaInv?.id) {
      console.error('[enviarInvitacionDuplaAction] Error:', invErr)
      return {
        success: false,
        error:
          'No se pudo crear la invitación. Verifica haber aplicado la migración SQL del Bloque 1.',
      }
    }

    // 6. Enviar correo directo de invitación de dupla vía SMTP (no bloqueante)
    await enviarCorreoInvitacionDupla({
      invitacion_id: nuevaInv.id,
      remitente: { nombre: remitente.nombres || 'Atleta Hyrox' },
      destinatario: {
        nombre: destinatario.nombres || 'Atleta Hyrox',
        email: destinatario.email || '',
      },
      evento: {
        id: evento.id,
        nombre: evento.nombre,
        fecha: evento.fecha_evento || null,
      },
      modalidad: payload.modalidad,
    })

    revalidatePath('/dashboard')
    revalidatePath('/dashboard/competicion')

    return { success: true, invitacionId: nuevaInv.id }
  } catch (err: any) {
    console.error('[enviarInvitacionDuplaAction] Excepción:', err)
    return {
      success: false,
      error: err.message || 'Error inesperado enviando la invitación.',
    }
  }
}

/**
 * Acepta una invitación de Dupla:
 * - Actualiza estado a 'ACEPTADA' con un equipo_id único.
 * - Inserta atómicamente a AMBOS atletas en public.inscripciones_eventos vinculados por
 *   equipo_id, partner_usuario_id y partner_nombres.
 */
export async function aceptarInvitacionDuplaAction(
  invitacionId: string
): Promise<{
  success: boolean
  error?: string
}> {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return { success: false, error: 'Debes iniciar sesión.' }
    }

    const supabaseAdmin = getAdminClient()

    // 1. Obtener invitación
    const { data: inv, error: invErr } = await supabaseAdmin
      .from('invitaciones_duplas')
      .select('*')
      .eq('id', invitacionId)
      .maybeSingle()

    if (invErr || !inv) {
      return { success: false, error: 'La invitación no existe.' }
    }

    if (inv.destinatario_id !== user.id) {
      return {
        success: false,
        error: 'No tienes permiso para aceptar esta invitación.',
      }
    }

    if (inv.estado !== 'PENDIENTE') {
      return {
        success: false,
        error: `Esta invitación ya fue ${inv.estado.toLowerCase()}.`,
      }
    }

    // 2. Verificar que el evento siga abierto y vigente
    const { data: evento } = await supabaseAdmin
      .from('eventos')
      .select('id, nombre, estado, fecha_evento')
      .eq('id', inv.evento_id)
      .maybeSingle()

    if (
      !evento ||
      evento.estado !== 'INSCRIPCIONES_ABIERTAS' ||
      !esFechaEventoVigente(evento.fecha_evento)
    ) {
      return {
        success: false,
        error:
          'Este evento ya cerró inscripciones o su fecha ya pasó.',
      }
    }

    // 3. Verificar que ninguno de los dos esté ya inscrito en este evento
    const { data: yaInscritos } = await supabaseAdmin
      .from('inscripciones_eventos')
      .select('id, usuario_id')
      .eq('evento_id', inv.evento_id)
      .neq('estado', 'CANCELADA')
      .in('usuario_id', [inv.remitente_id, inv.destinatario_id])

    if (yaInscritos && yaInscritos.length > 0) {
      const soyYo = yaInscritos.some((i) => i.usuario_id === user.id)
      return {
        success: false,
        error: soyYo
          ? 'Ya estás inscrito en este evento.'
          : 'Tu compañero ya se inscribió en este evento con otra modalidad o dupla.',
      }
    }

    // 3.5 Validación cruzada estricta de Sexo / Categoría Competitiva antes de confirmar la dupla
    const [sexoRemitente, sexoDestinatario] = await Promise.all([
      obtenerSexoUsuarioAdmin(supabaseAdmin, inv.remitente_id),
      obtenerSexoUsuarioAdmin(supabaseAdmin, inv.destinatario_id),
    ])
    const compatibilidad = validarCompatibilidadDupla(
      sexoRemitente,
      sexoDestinatario,
      inv.modalidad as ModalidadDupla
    )
    if (!compatibilidad.valid) {
      return {
        success: false,
        error: compatibilidad.error,
      }
    }

    // 4. Obtener nombres y correos de ambos atletas (para notificar al remitente)
    const { data: perfiles } = await supabaseAdmin
      .from('usuarios')
      .select('id, nombres, email')
      .in('id', [inv.remitente_id, inv.destinatario_id])

    const perfilRemitente = perfiles?.find((p) => p.id === inv.remitente_id)
    const perfilDestinatario = perfiles?.find(
      (p) => p.id === inv.destinatario_id
    )
    const nombreRemitente = perfilRemitente?.nombres || 'Atleta'
    const nombreDestinatario = perfilDestinatario?.nombres || 'Atleta'

    const equipoId = crypto.randomUUID()

    // 5. Actualizar invitación a ACEPTADA con lock optimista sobre estado = PENDIENTE
    const { data: updatedInv, error: updErr } = await supabaseAdmin
      .from('invitaciones_duplas')
      .update({
        estado: 'ACEPTADA',
        equipo_id: equipoId,
      })
      .eq('id', inv.id)
      .eq('estado', 'PENDIENTE')
      .select('id')
      .maybeSingle()

    if (updErr || !updatedInv?.id) {
      return {
        success: false,
        error: 'No se pudo procesar la invitación (posiblemente ya fue respondida).',
      }
    }

    // 6. Insertar atómicamente a ambos atletas en inscripciones_eventos
    const filasInscripcion = [
      {
        evento_id: inv.evento_id,
        usuario_id: inv.remitente_id,
        modalidad: inv.modalidad,
        estado: 'CONFIRMADA',
        equipo_id: equipoId,
        partner_usuario_id: inv.destinatario_id,
        partner_nombres: nombreDestinatario,
      },
      {
        evento_id: inv.evento_id,
        usuario_id: inv.destinatario_id,
        modalidad: inv.modalidad,
        estado: 'CONFIRMADA',
        equipo_id: equipoId,
        partner_usuario_id: inv.remitente_id,
        partner_nombres: nombreRemitente,
      },
    ]

    const { error: insErr } = await supabaseAdmin
      .from('inscripciones_eventos')
      .insert(filasInscripcion)

    if (insErr) {
      // Rollback de la invitación si falla el insert atómico
      await supabaseAdmin
        .from('invitaciones_duplas')
        .update({ estado: 'PENDIENTE', equipo_id: null })
        .eq('id', inv.id)

      console.error('[aceptarInvitacionDuplaAction] Error insertando dupla:', insErr)
      return {
        success: false,
        error: 'No se pudo completar la inscripción de la dupla: ' + insErr.message,
      }
    }

    // 7. Cancelar otras invitaciones pendientes de ambos atletas en el mismo evento
    try {
      await supabaseAdmin
        .from('invitaciones_duplas')
        .update({ estado: 'CANCELADA' })
        .eq('evento_id', inv.evento_id)
        .eq('estado', 'PENDIENTE')
        .neq('id', inv.id)
        .or(
          `remitente_id.eq.${inv.remitente_id},destinatario_id.eq.${inv.remitente_id},remitente_id.eq.${inv.destinatario_id},destinatario_id.eq.${inv.destinatario_id}`
        )
    } catch {
      // No crítico
    }

    // 8. Notificar por correo al remitente que su dupla aceptó la invitación (no bloqueante)
    if (perfilRemitente?.email) {
      await enviarCorreoRespuestaDupla({
        decision: 'ACEPTADA',
        remitente: {
          nombre: nombreRemitente,
          email: perfilRemitente.email,
        },
        destinatario: {
          nombre: nombreDestinatario,
        },
        evento: {
          id: evento.id,
          nombre: evento.nombre,
          fecha: evento.fecha_evento || null,
        },
        modalidad: inv.modalidad as ModalidadDupla,
      })
    }

    revalidatePath('/dashboard')
    revalidatePath('/dashboard/competicion')
    revalidatePath('/admin/eventos')
    revalidatePath(`/admin/eventos/${inv.evento_id}`)

    return { success: true }
  } catch (err: any) {
    console.error('[aceptarInvitacionDuplaAction] Excepción:', err)
    return {
      success: false,
      error: err.message || 'Error inesperado al aceptar la invitación.',
    }
  }
}

/**
 * Rechaza una invitación de Dupla y notifica por correo a quien envió la invitación (remitente).
 * Valida obligatoriamente evento_id, estado INSCRIPCIONES_ABIERTAS y fecha futura.
 */
export async function rechazarInvitacionDuplaAction(
  invitacionId: string
): Promise<{
  success: boolean
  error?: string
}> {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return { success: false, error: 'Debes iniciar sesión.' }
    }

    const supabaseAdmin = getAdminClient()

    const { data: inv } = await supabaseAdmin
      .from('invitaciones_duplas')
      .select('id, evento_id, modalidad, remitente_id, destinatario_id, estado')
      .eq('id', invitacionId)
      .maybeSingle()

    if (!inv || !inv.evento_id || inv.destinatario_id !== user.id) {
      return {
        success: false,
        error: 'Invitación no encontrada o sin permisos.',
      }
    }

    if (inv.estado !== 'PENDIENTE') {
      return {
        success: false,
        error: 'Esta invitación ya fue respondida anteriormente.',
      }
    }

    // Validar que el evento asociado exista, esté abierto y sea futuro
    const { data: evento } = await supabaseAdmin
      .from('eventos')
      .select('id, nombre, estado, fecha_evento')
      .eq('id', inv.evento_id)
      .maybeSingle()

    if (
      !evento ||
      evento.estado !== 'INSCRIPCIONES_ABIERTAS' ||
      !esFechaEventoVigente(evento.fecha_evento)
    ) {
      return {
        success: false,
        error:
          'Este evento ya cerró inscripciones o su fecha ya pasó.',
      }
    }

    const { error } = await supabaseAdmin
      .from('invitaciones_duplas')
      .update({ estado: 'RECHAZADA' })
      .eq('id', inv.id)
      .eq('evento_id', inv.evento_id)
      .eq('estado', 'PENDIENTE')

    if (error) {
      return {
        success: false,
        error: 'No se pudo rechazar la invitación.',
      }
    }

    // Notificar por correo al remitente que su invitación fue rechazada (no bloqueante)
    try {
      const { data: perfiles } = await supabaseAdmin
        .from('usuarios')
        .select('id, nombres, email')
        .in('id', [inv.remitente_id, inv.destinatario_id])

      const perfilRemitente = perfiles?.find((p) => p.id === inv.remitente_id)
      const perfilDestinatario = perfiles?.find(
        (p) => p.id === inv.destinatario_id
      )

      if (perfilRemitente?.email) {
        await enviarCorreoRespuestaDupla({
          decision: 'RECHAZADA',
          remitente: {
            nombre: perfilRemitente.nombres || 'Atleta Hyrox',
            email: perfilRemitente.email,
          },
          destinatario: {
            nombre: perfilDestinatario?.nombres || 'Atleta Hyrox',
          },
          evento: {
            id: evento.id,
            nombre: evento.nombre,
            fecha: evento.fecha_evento || null,
          },
          modalidad: inv.modalidad as ModalidadDupla,
        })
      }
    } catch {
      // No crítico
    }

    revalidatePath('/dashboard')
    revalidatePath('/dashboard/competicion')
    return { success: true }
  } catch (err: any) {
    console.error('[rechazarInvitacionDuplaAction] Excepción:', err)
    return {
      success: false,
      error: err.message || 'Error inesperado al rechazar invitación.',
    }
  }
}

/**
 * Permite al remitente cancelar su invitación pendiente para invitar a otro compañero.
 * Valida obligatoriamente evento_id vigente.
 */
export async function cancelarInvitacionDuplaAction(
  invitacionId: string
): Promise<{
  success: boolean
  error?: string
}> {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return { success: false, error: 'Debes iniciar sesión.' }
    }

    const supabaseAdmin = getAdminClient()

    const { data: inv } = await supabaseAdmin
      .from('invitaciones_duplas')
      .select('id, evento_id, remitente_id, estado')
      .eq('id', invitacionId)
      .maybeSingle()

    if (!inv || !inv.evento_id || inv.remitente_id !== user.id) {
      return {
        success: false,
        error: 'Invitación no encontrada o sin permisos.',
      }
    }

    const { data: evento } = await supabaseAdmin
      .from('eventos')
      .select('id, estado, fecha_evento')
      .eq('id', inv.evento_id)
      .maybeSingle()

    if (
      !evento ||
      evento.estado !== 'INSCRIPCIONES_ABIERTAS' ||
      !esFechaEventoVigente(evento.fecha_evento)
    ) {
      return {
        success: false,
        error:
          'Este evento ya cerró inscripciones o su fecha ya pasó.',
      }
    }

    const { error } = await supabaseAdmin
      .from('invitaciones_duplas')
      .update({ estado: 'CANCELADA' })
      .eq('id', inv.id)
      .eq('evento_id', inv.evento_id)
      .eq('remitente_id', user.id)
      .eq('estado', 'PENDIENTE')

    if (error) {
      return {
        success: false,
        error: 'No se pudo cancelar la invitación.',
      }
    }

    revalidatePath('/dashboard')
    revalidatePath('/dashboard/competicion')
    return { success: true }
  } catch (err: any) {
    return {
      success: false,
      error: err.message || 'Error al cancelar invitación.',
    }
  }
}
