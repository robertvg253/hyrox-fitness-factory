'use server'

import { createClient } from '@/src/utils/supabase/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { revalidatePath } from 'next/cache'
import {
  Evento,
  ModalidadEvento,
  MODALIDADES_EVENTO,
} from '@/src/types'
import { enviarCorreoBienvenidaAtleta } from '@/src/lib/notifications'

const VALID_MODALIDADES: ModalidadEvento[] = MODALIDADES_EVENTO.map(
  (m) => m.code
)

function getAdminClient() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

/**
 * Consulta los eventos con inscripciones abiertas Y fecha futura/actual en public.eventos.
 * Jamás retorna eventos cuya fecha ya pasó.
 */
export async function obtenerEventosAbiertosRegistro(): Promise<{
  success: boolean
  eventos: Evento[]
  error?: string
}> {
  const supabaseAdmin = getAdminClient()
  const ahoraIso = new Date().toISOString()

  try {
    const { data, error } = await supabaseAdmin
      .from('eventos')
      .select(
        'id, nombre, tipo, estado, fecha_evento, modalidades_activas, descripcion, ubicacion, tabla_liberada, heats_liberados, created_at'
      )
      .eq('estado', 'INSCRIPCIONES_ABIERTAS')
      .gte('fecha_evento', ahoraIso)
      .order('fecha_evento', { ascending: true })

    if (error) {
      console.error('[obtenerEventosAbiertosRegistro] Error:', error)
      return { success: true, eventos: [] }
    }

    const ahoraMs = Date.now()
    const eventos: Evento[] = (data || [])
      .filter((ev: any) => {
        if (!ev.fecha_evento) return false
        const fechaMs = new Date(ev.fecha_evento).getTime()
        return Number.isFinite(fechaMs) && fechaMs >= ahoraMs
      })
      .map((ev: any) => ({
        id: ev.id,
        nombre: ev.nombre,
        tipo: ev.tipo === 'TEST' ? 'TEST' : 'SIMULACRO',
        estado: ev.estado,
        fecha_evento: ev.fecha_evento || null,
        modalidades_activas: Array.isArray(ev.modalidades_activas)
          ? (ev.modalidades_activas as ModalidadEvento[]).filter((m) =>
              VALID_MODALIDADES.includes(m)
            )
          : VALID_MODALIDADES,
        descripcion: ev.descripcion || null,
        ubicacion: ev.ubicacion || null,
        tabla_liberada: Boolean(ev.tabla_liberada),
        heats_liberados: Boolean(ev.heats_liberados),
        created_at: ev.created_at,
      }))

    return { success: true, eventos }
  } catch (err: any) {
    console.error('[obtenerEventosAbiertosRegistro] Excepción:', err)
    return { success: true, eventos: [] }
  }
}

/**
 * Evalúa disponibilidad de Cédula y Email antes de enviar el OTP por correo.
 */
export async function evaluarDisponibilidadRegistro(params: {
  cedula: string
  email: string
  website?: string
}): Promise<{
  success: boolean
  error?: string
}> {
  // Protección Honeypot anti-bot: rechazar silenciosamente sin tocar BD ni enviar OTP
  if (params.website && params.website.trim().length > 0) {
    return {
      success: false,
      error: 'No se pudo procesar la solicitud.',
    }
  }

  const supabaseAdmin = getAdminClient()
  const cedulaNormalizada = params.cedula.replace(/[\s\-\.]/g, '').toUpperCase()
  const emailNormalizado = params.email.trim().toLowerCase()

  try {
    const { data: usuarioExistente } = await supabaseAdmin
      .from('usuarios')
      .select('id, cedula, email')
      .or(`cedula.eq.${cedulaNormalizada},email.ilike.${emailNormalizado}`)
      .limit(1)
      .maybeSingle()

    if (usuarioExistente) {
      const esMismoEmail =
        usuarioExistente.email?.toLowerCase() === emailNormalizado
      return {
        success: false,
        error: esMismoEmail
          ? 'Ya existe un atleta registrado con este correo electrónico.'
          : 'Esta cédula de identidad ya se encuentra registrada en el sistema.',
      }
    }

    return { success: true }
  } catch (err: any) {
    console.error('[evaluarDisponibilidadRegistro] Excepción:', err)
    return {
      success: false,
      error: err.message || 'Error verificando disponibilidad.',
    }
  }
}

export interface RegistroAutonomoPayload {
  cedula: string
  nombres: string
  email: string
  telefono: string
  tallaFranela: string
  fechaNacimiento: string
  password: string
  aceptoTerminos: boolean
  /** Campo Honeypot anti-bot (debe llegar siempre vacío) */
  website?: string
  /** Opcionales (solo modalidades Individuales directas; duplas se invitan desde el panel) */
  eventoId?: string | null
  modalidad?: ModalidadEvento | null
}

/**
 * Server Action Principal: Registro Libre de Atletas verificado mediante OTP de Correo (Supabase Auth).
 * - Exige sesión/verificación OTP previa del correo en auth.users.
 * - Asigna la contraseña elegida y metadata al usuario autenticado.
 * - Inserta perfil en public.usuarios con acepto_terminos = true y acepto_privacidad_at.
 * - Opcionalmente inscribe en public.inscripciones_eventos (solo modalidades individuales en eventos abiertos y futuros).
 * - Dispara webhook BIENVENIDA_ATLETA hacia n8n de forma no bloqueante.
 */
export async function registrarAtletaAutonomo(
  payload: RegistroAutonomoPayload
): Promise<{
  success: boolean
  error?: string
  email?: string
  inscritoEnEvento?: boolean
}> {
  const supabase = await createClient()
  const supabaseAdmin = getAdminClient()

  const cedulaNormalizada = payload.cedula
    .replace(/[\s\-\.]/g, '')
    .toUpperCase()
  const emailAtleta = payload.email.trim().toLowerCase()
  const nombresAtleta = payload.nombres.trim()

  try {
    // 0. Protección Honeypot anti-bot: rechazar silenciosamente sin escribir en BD ni enviar correo
    if (payload.website && payload.website.trim().length > 0) {
      return {
        success: false,
        error: 'No se pudo procesar la solicitud.',
      }
    }

    // 1. Validar consentimiento explícito de políticas de privacidad
    if (!payload.aceptoTerminos) {
      return {
        success: false,
        error:
          'Debes leer y aceptar las Políticas de Privacidad para crear tu cuenta oficial.',
      }
    }

    if (!cedulaNormalizada || cedulaNormalizada.length < 6) {
      return {
        success: false,
        error: 'Ingresa un documento de identidad válido.',
      }
    }

    if (!nombresAtleta || nombresAtleta.length < 3) {
      return {
        success: false,
        error: 'Ingresa tus nombres y apellidos completos.',
      }
    }

    if (!emailAtleta || !emailAtleta.includes('@')) {
      return {
        success: false,
        error: 'Ingresa un correo electrónico válido.',
      }
    }

    if (!payload.tallaFranela) {
      return {
        success: false,
        error: 'Selecciona tu talla de franela.',
      }
    }

    if (!payload.password || payload.password.length < 8) {
      return {
        success: false,
        error: 'La contraseña debe tener al menos 8 caracteres.',
      }
    }

    // 2. Verificar que el usuario haya validado su correo con OTP de Supabase Auth
    const {
      data: { user: authSessionUser },
    } = await supabase.auth.getUser()

    if (
      !authSessionUser ||
      (authSessionUser.email || '').trim().toLowerCase() !== emailAtleta
    ) {
      return {
        success: false,
        error:
          'Debes verificar tu correo electrónico con el código OTP antes de completar el registro.',
      }
    }

    // 3. Validar evento y modalidad opcionales (solo modalidades individuales; las duplas requieren invitación a compañero)
    let eventoValido: {
      id: string
      nombre: string
      fecha_evento: string | null
    } | null = null
    let modalidadValida: ModalidadEvento | null = null

    if (payload.eventoId && payload.modalidad) {
      if (!VALID_MODALIDADES.includes(payload.modalidad)) {
        return {
          success: false,
          error: 'La modalidad seleccionada no es válida.',
        }
      }

      if (payload.modalidad.startsWith('DUPLA_')) {
        return {
          success: false,
          error:
            'Las inscripciones en modalidad Dupla requieren enviar invitación a tu compañero desde tu panel de atleta.',
        }
      }

      const { data: ev, error: evErr } = await supabaseAdmin
        .from('eventos')
        .select('id, nombre, estado, fecha_evento, modalidades_activas')
        .eq('id', payload.eventoId)
        .maybeSingle()

      const esFechaFutura =
        Boolean(ev?.fecha_evento) &&
        new Date(ev!.fecha_evento).getTime() >= Date.now()

      if (
        evErr ||
        !ev ||
        ev.estado !== 'INSCRIPCIONES_ABIERTAS' ||
        !esFechaFutura
      ) {
        return {
          success: false,
          error:
            'El evento seleccionado ya no tiene inscripciones abiertas o su fecha ya pasó. Puedes omitir este paso y crear tu cuenta.',
        }
      }

      const modsActivas: ModalidadEvento[] = Array.isArray(
        ev.modalidades_activas
      )
        ? ev.modalidades_activas
        : VALID_MODALIDADES

      if (!modsActivas.includes(payload.modalidad)) {
        return {
          success: false,
          error: 'La modalidad elegida no está habilitada para este evento.',
        }
      }

      eventoValido = {
        id: ev.id,
        nombre: ev.nombre,
        fecha_evento: ev.fecha_evento || null,
      }
      modalidadValida = payload.modalidad
    }

    // 4. Verificar que la cédula o correo no pertenezcan a otro usuario en public.usuarios
    const { data: userPrevio } = await supabaseAdmin
      .from('usuarios')
      .select('id, email, cedula')
      .or(`cedula.eq.${cedulaNormalizada},email.ilike.${emailAtleta}`)
      .neq('id', authSessionUser.id)
      .limit(1)
      .maybeSingle()

    if (userPrevio) {
      return {
        success: false,
        error: 'Ya existe una cuenta registrada con este correo o cédula.',
      }
    }

    const ahoraIso = new Date().toISOString()

    // 5. Actualizar contraseña y metadata en auth.users para el usuario ya verificado por OTP
    const { error: updateAuthErr } =
      await supabaseAdmin.auth.admin.updateUserById(authSessionUser.id, {
        password: payload.password,
        email_confirm: true,
        user_metadata: {
          name: nombresAtleta,
          fecha_nacimiento: payload.fechaNacimiento,
          talla_franela: payload.tallaFranela,
          telefono: payload.telefono,
          acepto_terminos: true,
          acepto_privacidad_at: ahoraIso,
        },
      })

    if (updateAuthErr) {
      console.error(
        '[registrarAtletaAutonomo] Error actualizando credenciales:',
        updateAuthErr
      )
      return {
        success: false,
        error: `No se pudo configurar tu contraseña: ${updateAuthErr.message}`,
      }
    }

    // 6. Insertar/actualizar perfil en public.usuarios con consentimiento explícito
    const usuarioInsertData: Record<string, any> = {
      id: authSessionUser.id,
      nombres: nombresAtleta,
      cedula: cedulaNormalizada,
      telefono: payload.telefono,
      email: emailAtleta,
      talla_franela: payload.tallaFranela,
      rol: 'atleta',
      acepto_terminos: true,
      acepto_privacidad_at: ahoraIso,
    }

    let { error: userInsertErr } = await supabaseAdmin
      .from('usuarios')
      .upsert(usuarioInsertData)

    if (
      userInsertErr &&
      (userInsertErr.message?.includes('acepto_privacidad_at') ||
        userInsertErr.message?.includes('acepto_terminos'))
    ) {
      console.warn(
        '[registrarAtletaAutonomo] Aviso: columnas de privacidad pendientes de migración en BD.'
      )
      delete usuarioInsertData.acepto_privacidad_at
      if (userInsertErr.message?.includes('acepto_terminos')) {
        delete usuarioInsertData.acepto_terminos
      }
      const retry = await supabaseAdmin
        .from('usuarios')
        .upsert(usuarioInsertData)
      userInsertErr = retry.error
    }

    if (userInsertErr) {
      console.error(
        '[registrarAtletaAutonomo] Error insertando usuario:',
        userInsertErr
      )
      return {
        success: false,
        error: `Error al crear el perfil: ${userInsertErr.message}`,
      }
    }

    // 7. Inscripción opcional a evento abierto y futuro (solo individual)
    let inscritoEnEvento = false
    if (eventoValido && modalidadValida) {
      const { error: insErr } = await supabaseAdmin
        .from('inscripciones_eventos')
        .upsert(
          {
            evento_id: eventoValido.id,
            usuario_id: authSessionUser.id,
            modalidad: modalidadValida,
            estado: 'CONFIRMADA',
          },
          { onConflict: 'evento_id,usuario_id' }
        )

      if (insErr) {
        console.error(
          '[registrarAtletaAutonomo] Aviso al inscribir en evento opcional:',
          insErr
        )
      } else {
        inscritoEnEvento = true
      }
    }

    // 8. Enviar correo directo de bienvenida vía SMTP (no bloqueante)
    await enviarCorreoBienvenidaAtleta({
      atleta: {
        id: authSessionUser.id,
        nombre: nombresAtleta,
        email: emailAtleta,
      },
      evento_inscrito:
        inscritoEnEvento && eventoValido && modalidadValida
          ? {
              id: eventoValido.id,
              nombre: eventoValido.nombre,
              fecha: eventoValido.fecha_evento,
              modalidad: modalidadValida,
            }
          : null,
    })

    revalidatePath('/dashboard')
    revalidatePath('/dashboard/competicion')
    revalidatePath('/admin/atletas')
    revalidatePath('/admin/eventos')

    return {
      success: true,
      email: emailAtleta,
      inscritoEnEvento,
    }
  } catch (err: any) {
    console.error('[registrarAtletaAutonomo] Excepción crítica:', err)
    return {
      success: false,
      error: err.message || 'Error inesperado durante el registro.',
    }
  }
}
