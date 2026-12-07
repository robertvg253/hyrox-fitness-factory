import { createClient } from '@/src/utils/supabase/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'

export interface AdminAuthResult {
  ok: boolean
  userId?: string
  rol?: 'admin' | 'superadmin'
  error?: string
}

export function getSupabaseAdminClient() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

/**
 * Valida en servidor que la sesión actual pertenece a un administrador autenticado
 * con rol 'admin' o 'superadmin' en public.usuarios.
 */
export async function verificarAdminAutenticado(): Promise<AdminAuthResult> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { ok: false, error: 'Sesión no autenticada.' }
  }

  const supabaseAdmin = getSupabaseAdminClient()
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

  return {
    ok: true,
    userId: user.id,
    rol: rol as 'admin' | 'superadmin',
  }
}
