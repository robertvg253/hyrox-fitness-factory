'use server'

import crypto from 'node:crypto'
import { revalidatePath } from 'next/cache'
import {
  verificarAdminAutenticado,
  getSupabaseAdminClient,
} from '@/src/lib/admin-auth'
import { ModalidadEvento, MODALIDADES_EVENTO, SexoAtleta } from '@/src/types'
import { normalizarSexo } from '@/src/lib/sexo-rules'
import { parseTimeToMs, formatMsToTime } from '@/src/utils/time'

const VALID_MODALIDADES: ModalidadEvento[] = MODALIDADES_EVENTO.map((m) => m.code)

export interface CrearAtletaManualPayload {
  nombres: string
  sexo: SexoAtleta
  email: string
  cedula: string
  telefono?: string | null
  tallaFranela?: string | null
  password?: string | null
}

/**
 * Registra manualmente un atleta en auth.users + public.usuarios desde Admin.
 */
export async function crearAtletaManualAdminAction(
  payload: CrearAtletaManualPayload
): Promise<{
  success: boolean
  atletaId?: string
  error?: string
}> {
  try {
    const auth = await verificarAdminAutenticado()
    if (!auth.ok) return { success: false, error: auth.error }

    const nombres = (payload.nombres || '').trim()
    const sexoValido = normalizarSexo(payload.sexo)
    const email = (payload.email || '').trim().toLowerCase()
    const cedula = (payload.cedula || '')
      .replace(/[\s\-\.]/g, '')
      .toUpperCase()
    const telefono = payload.telefono?.trim() || null
    const talla = payload.tallaFranela?.trim().toUpperCase() || null

    if (nombres.length < 3) {
      return {
        success: false,
        error: 'El nombre completo del atleta debe tener al menos 3 caracteres.',
      }
    }

    if (!sexoValido) {
      return {
        success: false,
        error: 'Selecciona el sexo / categoría competitiva del atleta (Hombre o Mujer).',
      }
    }

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return {
        success: false,
        error: 'Ingresa un correo electrónico válido.',
      }
    }

    if (cedula.length < 5) {
      return {
        success: false,
        error: 'Ingresa una cédula de identidad válida.',
      }
    }

    const supabaseAdmin = getSupabaseAdminClient()

    // 1. Validar duplicados en public.usuarios
    const { data: existente } = await supabaseAdmin
      .from('usuarios')
      .select('id, email, cedula')
      .or(`cedula.eq.${cedula},email.ilike.${email}`)
      .limit(1)
      .maybeSingle()

    if (existente) {
      const esMismoEmail = existente.email?.toLowerCase() === email
      return {
        success: false,
        error: esMismoEmail
          ? 'Ya existe un usuario registrado con ese correo electrónico.'
          : 'Ya existe un usuario registrado con esa cédula de identidad.',
      }
    }

    // 2. Crear cuenta en auth.users para mantener integridad referencial y permitir acceso futuro
    const passwordFinal =
      payload.password && payload.password.trim().length >= 6
        ? payload.password.trim()
        : `Hyrox!${crypto.randomBytes(8).toString('hex')}`

    const { data: authCreated, error: authErr } =
      await supabaseAdmin.auth.admin.createUser({
        email,
        password: passwordFinal,
        email_confirm: true,
        user_metadata: {
          name: nombres,
          sexo: sexoValido,
          telefono,
          talla_franela: talla,
          created_by_admin: true,
        },
      })

    if (authErr || !authCreated?.user?.id) {
      console.error('[crearAtletaManualAdminAction] Error auth:', authErr)
      return {
        success: false,
        error:
          authErr?.message ||
          'No se pudo crear la cuenta del atleta en autenticación.',
      }
    }

    const nuevoId = authCreated.user.id

    // 3. Insertar perfil en public.usuarios
    const usuarioRow: Record<string, any> = {
      id: nuevoId,
      nombres,
      sexo: sexoValido,
      email,
      cedula,
      telefono,
      talla_franela: talla,
      rol: 'atleta',
      acepto_terminos: false,
      acepto_privacidad_at: null,
    }

    let { error: insErr } = await supabaseAdmin
      .from('usuarios')
      .upsert(usuarioRow)

    if (
      insErr &&
      (insErr.message?.includes('acepto_privacidad_at') ||
        insErr.message?.includes('acepto_terminos') ||
        insErr.message?.includes('sexo'))
    ) {
      if (insErr.message?.includes('acepto_privacidad_at')) {
        delete usuarioRow.acepto_privacidad_at
      }
      if (insErr.message?.includes('acepto_terminos')) {
        delete usuarioRow.acepto_terminos
      }
      if (insErr.message?.includes('sexo')) {
        delete usuarioRow.sexo
      }
      const retry = await supabaseAdmin.from('usuarios').upsert(usuarioRow)
      insErr = retry.error
    }

    if (insErr) {
      // Rollback en auth.users si falló el perfil en public.usuarios
      await supabaseAdmin.auth.admin.deleteUser(nuevoId)
      console.error('[crearAtletaManualAdminAction] Error usuarios:', insErr)
      return {
        success: false,
        error: 'No se pudo guardar el perfil del atleta: ' + insErr.message,
      }
    }

    revalidatePath('/admin/atletas')
    revalidatePath('/admin/dashboard')
    revalidatePath('/dashboard/atletas')

    return { success: true, atletaId: nuevoId }
  } catch (err: any) {
    console.error('[crearAtletaManualAdminAction] Excepción:', err)
    return {
      success: false,
      error: err.message || 'Error inesperado al registrar el atleta.',
    }
  }
}

export interface GuardarTiempoAtletaManualPayload {
  usuarioId: string
  eventoId: string
  modalidad: ModalidadEvento
  tiempoTexto: string
  dorsal?: string | null
  heatAsignado?: string | null
  partnerNombres?: string | null
}

/**
 * Carga o edita manualmente un tiempo oficial (HH:MM:SS.mmm) para un atleta
 * en cualquier evento existente (Test o Simulacro):
 * - Si el atleta no estaba inscrito en el evento, crea la fila en public.inscripciones_eventos.
 * - Persiste la marca en public.resultados_eventos (tiempo_ms BIGINT).
 * - Sincroniza public.participantes_simulacion si existe fila heredada.
 */
export async function guardarTiempoAtletaManualAdminAction(
  payload: GuardarTiempoAtletaManualPayload
): Promise<{
  success: boolean
  tiempoMs?: number
  formatted?: string
  inscritoAutomaticamente?: boolean
  error?: string
}> {
  try {
    const auth = await verificarAdminAutenticado()
    if (!auth.ok) return { success: false, error: auth.error }

    if (!payload.usuarioId || !payload.eventoId) {
      return {
        success: false,
        error: 'Debes seleccionar un evento y un atleta válidos.',
      }
    }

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
          'Formato de tiempo inválido. Usa HH:MM:SS.mmm (ej. 00:42:15.250).',
      }
    }

    const modalidadValida: ModalidadEvento = VALID_MODALIDADES.includes(
      payload.modalidad
    )
      ? payload.modalidad
      : 'INDIVIDUAL_M'

    const supabaseAdmin = getSupabaseAdminClient()

    // 1. Verificar existencia del evento y del atleta
    const [{ data: evento }, { data: atleta }] = await Promise.all([
      supabaseAdmin
        .from('eventos')
        .select('id, nombre')
        .eq('id', payload.eventoId)
        .maybeSingle(),
      supabaseAdmin
        .from('usuarios')
        .select('id, nombres')
        .eq('id', payload.usuarioId)
        .maybeSingle(),
    ])

    if (!evento) {
      return { success: false, error: 'El evento seleccionado no existe.' }
    }
    if (!atleta) {
      return { success: false, error: 'El atleta especificado no existe.' }
    }

    // 2. Verificar inscripción previa en public.inscripciones_eventos
    const { data: inscripcionPrevia } = await supabaseAdmin
      .from('inscripciones_eventos')
      .select('id, dorsal, heat_asignado, salida_asignada, partner_nombres')
      .eq('evento_id', payload.eventoId)
      .eq('usuario_id', payload.usuarioId)
      .maybeSingle()

    const dorsalFinal =
      payload.dorsal !== undefined
        ? payload.dorsal?.trim() || null
        : inscripcionPrevia?.dorsal || null
    const heatFinal =
      payload.heatAsignado !== undefined
        ? payload.heatAsignado?.trim() || null
        : inscripcionPrevia?.heat_asignado || null
    const partnerFinal =
      payload.partnerNombres !== undefined
        ? payload.partnerNombres?.trim() || null
        : inscripcionPrevia?.partner_nombres || null

    let inscritoAutomaticamente = false

    if (!inscripcionPrevia?.id) {
      const { error: insErr } = await supabaseAdmin
        .from('inscripciones_eventos')
        .insert({
          evento_id: payload.eventoId,
          usuario_id: payload.usuarioId,
          modalidad: modalidadValida,
          estado: 'CONFIRMADA',
          dorsal: dorsalFinal,
          heat_asignado: heatFinal,
          partner_nombres: partnerFinal,
        })

      if (insErr && insErr.code !== '23505') {
        console.error(
          '[guardarTiempoAtletaManualAdminAction] Error inscribiendo:',
          insErr
        )
        return {
          success: false,
          error:
            'No se pudo inscribir automáticamente al atleta en el evento: ' +
            insErr.message,
        }
      }
      inscritoAutomaticamente = true
    } else {
      await supabaseAdmin
        .from('inscripciones_eventos')
        .update({
          modalidad: modalidadValida,
          dorsal: dorsalFinal,
          heat_asignado: heatFinal,
          partner_nombres: partnerFinal,
          updated_at: new Date().toISOString(),
        })
        .eq('id', inscripcionPrevia.id)
    }

    // 3. Persistir marca oficial en public.resultados_eventos
    const tiempoMs = parsed.tiempoMs
    const tiempoSegundos = Math.max(1, Math.round(tiempoMs / 1000))

    const { error: resErr } = await supabaseAdmin
      .from('resultados_eventos')
      .upsert(
        {
          evento_id: payload.eventoId,
          usuario_id: payload.usuarioId,
          modalidad: modalidadValida,
          tiempo_ms: tiempoMs,
          dorsal: dorsalFinal,
          heat_asignado: heatFinal,
          salida_asignada: inscripcionPrevia?.salida_asignada || null,
          partner_nombres: partnerFinal,
          estado_participacion: 'CLASIFICADO',
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'evento_id,usuario_id' }
      )

    if (resErr) {
      console.error(
        '[guardarTiempoAtletaManualAdminAction] Error resultados_eventos:',
        resErr
      )
      return {
        success: false,
        error: 'No se pudo guardar el resultado oficial: ' + resErr.message,
      }
    }

    // 4. Sincronizar participantes_simulacion si existe registro heredado
    try {
      const { data: partLegacy } = await supabaseAdmin
        .from('participantes_simulacion')
        .select('id')
        .eq('simulacion_id', payload.eventoId)
        .eq('usuario_id', payload.usuarioId)
        .maybeSingle()

      if (partLegacy?.id) {
        await supabaseAdmin
          .from('participantes_simulacion')
          .update({
            tiempo_resultado_segundos: tiempoSegundos,
            tiempo_ms: tiempoMs,
            modalidad: modalidadValida,
            dorsal: dorsalFinal,
            asistio: true,
          })
          .eq('id', partLegacy.id)
      }
    } catch {
      // No crítico
    }

    // 5. Revalidar rutas Admin y Portal Atleta
    revalidatePath('/admin/atletas')
    revalidatePath(`/admin/atletas/${payload.usuarioId}`)
    revalidatePath('/admin/eventos')
    revalidatePath(`/admin/eventos/${payload.eventoId}`)
    revalidatePath('/admin/leaderboard')
    revalidatePath('/dashboard')
    revalidatePath('/dashboard/competicion')
    revalidatePath('/dashboard/perfil')
    revalidatePath('/dashboard/atletas')
    revalidatePath(`/dashboard/atletas/${payload.usuarioId}`)
    revalidatePath(`/dashboard/leaderboard/${payload.eventoId}`)

    return {
      success: true,
      tiempoMs,
      formatted: formatMsToTime(tiempoMs),
      inscritoAutomaticamente,
    }
  } catch (err: any) {
    console.error('[guardarTiempoAtletaManualAdminAction] Excepción:', err)
    return {
      success: false,
      error: err.message || 'Error inesperado al guardar el tiempo del atleta.',
    }
  }
}
