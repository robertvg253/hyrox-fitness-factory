'use server'

import { createClient } from '@/src/utils/supabase/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { revalidatePath } from 'next/cache'
import { SexoAtleta } from '@/src/types'
import { normalizarSexo } from '@/src/lib/sexo-rules'
import { enviarCorreoBienvenidaAtleta } from '@/src/lib/notifications'

function getAdminClient() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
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
  sexo: SexoAtleta
  email: string
  telefono: string
  tallaFranela: string
  fechaNacimiento: string
  password: string
  aceptoTerminos: boolean
  /** Campo Honeypot anti-bot (debe llegar siempre vacío) */
  website?: string
}

/**
 * Server Action Principal: Registro Libre de Atletas verificado mediante OTP de Correo (Supabase Auth).
 * - Dedicado exclusivamente a crear y verificar la cuenta oficial del atleta (sin inscripción a eventos).
 * - Persiste sexo ('M' | 'F') en user_metadata y en public.usuarios.sexo.
 * - Dispara el correo general de bienvenida (evento_inscrito: null) vía SMTP.
 */
export async function registrarAtletaAutonomo(
  payload: RegistroAutonomoPayload
): Promise<{
  success: boolean
  error?: string
  email?: string
}> {
  const supabase = await createClient()
  const supabaseAdmin = getAdminClient()

  const cedulaNormalizada = payload.cedula
    .replace(/[\s\-\.]/g, '')
    .toUpperCase()
  const emailAtleta = payload.email.trim().toLowerCase()
  const nombresAtleta = payload.nombres.trim()
  const sexoValido = normalizarSexo(payload.sexo)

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

    if (!sexoValido) {
      return {
        success: false,
        error: 'Selecciona tu categoría competitiva (Hombre o Mujer).',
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

    // 3. Verificar que la cédula o correo no pertenezcan a otro usuario en public.usuarios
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

    // 4. Actualizar contraseña y metadata (incluyendo sexo) en auth.users
    const { error: updateAuthErr } =
      await supabaseAdmin.auth.admin.updateUserById(authSessionUser.id, {
        password: payload.password,
        email_confirm: true,
        user_metadata: {
          name: nombresAtleta,
          sexo: sexoValido,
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

    // 5. Insertar/actualizar perfil en public.usuarios con sexo y consentimiento explícito
    const usuarioInsertData: Record<string, any> = {
      id: authSessionUser.id,
      nombres: nombresAtleta,
      cedula: cedulaNormalizada,
      sexo: sexoValido,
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
        userInsertErr.message?.includes('acepto_terminos') ||
        userInsertErr.message?.includes('sexo'))
    ) {
      console.warn(
        '[registrarAtletaAutonomo] Aviso: columnas nuevas pendientes de migración en BD:',
        userInsertErr.message
      )
      if (userInsertErr.message?.includes('acepto_privacidad_at')) {
        delete usuarioInsertData.acepto_privacidad_at
      }
      if (userInsertErr.message?.includes('acepto_terminos')) {
        delete usuarioInsertData.acepto_terminos
      }
      if (userInsertErr.message?.includes('sexo')) {
        delete usuarioInsertData.sexo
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

    // 6. Enviar correo general de bienvenida de atleta vía SMTP (siempre evento_inscrito: null)
    await enviarCorreoBienvenidaAtleta({
      atleta: {
        id: authSessionUser.id,
        nombre: nombresAtleta,
        email: emailAtleta,
      },
      evento_inscrito: null,
    })

    revalidatePath('/dashboard')
    revalidatePath('/dashboard/competicion')
    revalidatePath('/dashboard/perfil')
    revalidatePath('/dashboard/atletas')
    revalidatePath('/admin/atletas')

    return {
      success: true,
      email: emailAtleta,
    }
  } catch (err: any) {
    console.error('[registrarAtletaAutonomo] Excepción crítica:', err)
    return {
      success: false,
      error: err.message || 'Error inesperado durante el registro.',
    }
  }
}
