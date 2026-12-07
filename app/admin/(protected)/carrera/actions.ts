'use server'

import { createClient } from '@/src/utils/supabase/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { revalidatePath } from 'next/cache'
import { parseTimeToMs, formatMsToTime } from '@/src/utils/time'

function getAdminClient() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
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

/**
 * Arrancar la competición:
 * Única fuente de verdad: public.eventos (estado -> 'INSCRIPCIONES_CERRADAS') + sincronización con public.simulaciones ('EN_CURSO').
 */
export async function arrancarSimulacion(simulacionId: string) {
  try {
    const auth = await verificarAdminAutenticado()
    if (!auth.ok) return { success: false, error: auth.error }

    const supabaseAdmin = getAdminClient()

    // 1. Actualizar estado en public.eventos (Única Fuente de Verdad)
    const { error: errUpdateEv } = await supabaseAdmin
      .from('eventos')
      .update({
        estado: 'INSCRIPCIONES_CERRADAS',
        updated_at: new Date().toISOString()
      })
      .eq('id', simulacionId)

    if (errUpdateEv) throw errUpdateEv

    // 2. Sincronizar con tabla legacy public.simulaciones
    try {
      await supabaseAdmin
        .from('simulaciones')
        .update({ estado: 'EN_CURSO' })
        .eq('id', simulacionId)
    } catch {
      // Ignorar si no existe en simulaciones
    }

    revalidatePath('/admin/carrera')
    revalidatePath('/admin/eventos')
    revalidatePath('/admin/dashboard')
    revalidatePath('/admin/heats')
    revalidatePath('/admin/leaderboard')
    revalidatePath('/dashboard')
    revalidatePath('/dashboard/competicion')

    return { success: true }
  } catch (err: any) {
    console.error('[arrancarSimulacion] Excepción:', err)
    return { success: false, error: err.message || 'Error al iniciar la carrera.' }
  }
}

/**
 * Finalizar la competición:
 * Única fuente de verdad: public.eventos (estado -> 'FINALIZADO') + sincronización con public.simulaciones ('FINALIZADA').
 */
export async function finalizarSimulacion(simulacionId: string) {
  try {
    const auth = await verificarAdminAutenticado()
    if (!auth.ok) return { success: false, error: auth.error }

    const supabaseAdmin = getAdminClient()

    const { error } = await supabaseAdmin
      .from('eventos')
      .update({
        estado: 'FINALIZADO',
        updated_at: new Date().toISOString()
      })
      .eq('id', simulacionId)

    if (error) throw error

    try {
      await supabaseAdmin
        .from('simulaciones')
        .update({ estado: 'FINALIZADA' })
        .eq('id', simulacionId)
    } catch {
      // Ignorar si no existe en simulaciones
    }

    revalidatePath('/admin/carrera')
    revalidatePath('/admin/eventos')
    revalidatePath('/admin/dashboard')
    revalidatePath('/admin/heats')
    revalidatePath('/admin/leaderboard')
    revalidatePath('/dashboard')
    revalidatePath('/dashboard/competicion')

    return { success: true }
  } catch (err: any) {
    console.error('[finalizarSimulacion] Excepción:', err)
    return { success: false, error: err.message || 'Error al finalizar la carrera.' }
  }
}

/**
 * Guardar tiempo oficial de competición para un atleta en milisegundos (HH:MM:SS.mmm -> tiempo_ms)
 */
export async function guardarTiempoResultado(
  simulacionId: string,
  usuarioId: string,
  tiempoTexto: string
) {
  try {
    const auth = await verificarAdminAutenticado()
    if (!auth.ok) return { success: false, error: auth.error }

    const parsed = parseTimeToMs(tiempoTexto)
    if (!parsed.valid || typeof parsed.tiempoMs !== 'number' || parsed.tiempoMs <= 0) {
      return {
        success: false,
        error:
          parsed.error ||
          'Ingresa un tiempo válido en formato HH:MM:SS.mmm (ej. 00:42:30.250).'
      }
    }

    const tiempoMs = parsed.tiempoMs
    const segundos = Math.max(1, Math.round(tiempoMs / 1000))
    const supabaseAdmin = getAdminClient()

    // 1. Verificar si ya existe en participantes_simulacion
    const { data: existente } = await supabaseAdmin
      .from('participantes_simulacion')
      .select('id, dorsal, heat_asignado, partner_nombres, modalidad')
      .eq('simulacion_id', simulacionId)
      .eq('usuario_id', usuarioId)
      .maybeSingle()

    if (existente?.id) {
      const { error } = await supabaseAdmin
        .from('participantes_simulacion')
        .update({
          tiempo_resultado_segundos: segundos,
          tiempo_ms: tiempoMs,
          asistio: true
        })
        .eq('id', existente.id)

      if (error) {
        // Fallback si la columna tiempo_ms aún no existe antes de correr la migración SQL
        const { error: fallbackErr } = await supabaseAdmin
          .from('participantes_simulacion')
          .update({
            tiempo_resultado_segundos: segundos,
            asistio: true
          })
          .eq('id', existente.id)
        if (fallbackErr) throw fallbackErr
      }
    } else {
      const { error } = await supabaseAdmin
        .from('participantes_simulacion')
        .insert({
          simulacion_id: simulacionId,
          usuario_id: usuarioId,
          tiempo_resultado_segundos: segundos,
          tiempo_ms: tiempoMs,
          asistio: true
        })

      if (error) {
        const { error: fallbackErr } = await supabaseAdmin
          .from('participantes_simulacion')
          .insert({
            simulacion_id: simulacionId,
            usuario_id: usuarioId,
            tiempo_resultado_segundos: segundos,
            asistio: true
          })
        if (fallbackErr) throw fallbackErr
      }
    }

    // 2. Sincronizar idempotentemente en public.resultados_eventos si la tabla existe
    try {
      await supabaseAdmin.from('resultados_eventos').upsert(
        {
          evento_id: simulacionId,
          usuario_id: usuarioId,
          modalidad: (existente?.modalidad as any) || 'INDIVIDUAL_M',
          dorsal: existente?.dorsal || null,
          heat_asignado: existente?.heat_asignado || null,
          partner_nombres: existente?.partner_nombres || null,
          tiempo_ms: tiempoMs,
          estado_participacion: 'CLASIFICADO',
          updated_at: new Date().toISOString()
        },
        { onConflict: 'evento_id,usuario_id' }
      )
    } catch {
      // Ignorar si la migración SQL aún no se ha aplicado
    }

    revalidatePath('/admin/carrera')
    revalidatePath('/admin/eventos')
    revalidatePath('/admin/dashboard')
    revalidatePath('/admin/leaderboard')
    revalidatePath('/dashboard')
    revalidatePath('/dashboard/competicion')

    return {
      success: true,
      segundos,
      tiempoMs,
      formateado: formatMsToTime(tiempoMs)
    }
  } catch (err: any) {
    console.error('[guardarTiempoResultado] Excepción:', err)
    return { success: false, error: err.message || 'Error al guardar el tiempo.' }
  }
}
