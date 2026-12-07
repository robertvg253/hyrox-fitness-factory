import { createClient } from '@/src/utils/supabase/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import RegistroTiemposCarreraClient, { AtletaCarrera } from './RegistroTiemposCarreraClient'
import { Timer, ShieldCheck, ArrowLeft, AlertCircle } from 'lucide-react'
import { formatMsToTime, resolveTiempoMs } from '@/src/utils/time'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export default async function CarreraPage() {
  const supabase = await createClient()

  // 1. Validar autenticación de administrador
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/admin/login')
  }

  // 2. Cliente administrativo (Service Role) para acceso a participantes y categorías sin bloqueo de RLS
  const supabaseAdmin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  // 3. ÚNICA FUENTE DE VERDAD: Obtener evento activo o más reciente desde public.eventos
  const { data: eventoReciente } = await supabaseAdmin
    .from('eventos')
    .select('id, nombre, tipo, estado, tabla_liberada, heats_liberados, created_at')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  const simulacionReciente = eventoReciente
    ? {
        id: eventoReciente.id,
        nombre: eventoReciente.nombre,
        estado:
          eventoReciente.estado === 'FINALIZADO'
            ? 'FINALIZADA'
            : eventoReciente.estado === 'INSCRIPCIONES_CERRADAS'
            ? 'EN_CURSO'
            : 'PENDIENTE',
        tabla_liberada: Boolean(eventoReciente.tabla_liberada),
        heats_liberados: Boolean(eventoReciente.heats_liberados),
        fecha_creacion: eventoReciente.created_at,
      }
    : null

  // 4. Obtener mapa de categorías de respaldo
  const { data: categoriasData } = await supabaseAdmin
    .from('categorias')
    .select('id, nombre, tipo')
  const catMap = new Map((categoriasData || []).map((c) => [c.id, c.nombre]))

  // 5. Obtener todos los atletas registrados
  const { data: usuariosAtletas } = await supabaseAdmin
    .from('usuarios')
    .select('id, nombres, cedula, rol')
    .order('creado_en', { ascending: false })

  const atletasList = usuariosAtletas || []

  // 6. Obtener tiempos históricos para calcular promedios
  const { data: todosTiempos } = await supabaseAdmin
    .from('tiempos_historicos')
    .select('usuario_id, tiempo_segundos')

  const tiemposMap = new Map<string, number[]>()
  todosTiempos?.forEach((t) => {
    if (t.usuario_id && typeof t.tiempo_segundos === 'number' && t.tiempo_segundos > 0) {
      const list = tiemposMap.get(t.usuario_id) || []
      list.push(t.tiempo_segundos)
      tiemposMap.set(t.usuario_id, list)
    }
  })

  // 7. Obtener participantes de la simulación activa extrayendo explícitamente categorias (nombre)
  const partMap = new Map<
    string,
    {
      dorsal: string | null
      heat_asignado: string | null
      salida_asignada: string | null
      tiempo_resultado_segundos: number | null
      tiempo_ms: number | null
      categoria_id: string | null
      categoria_nombre: string | null
      partner_nombres: string | null
      promedio_previo_segundos: number | null
    }
  >()

  if (simulacionReciente?.id) {
    // Consultar también resultados_eventos por si el tiempo fue guardado en milisegundos allí
    const { data: resultadosEv } = await supabaseAdmin
      .from('resultados_eventos')
      .select('usuario_id, tiempo_ms')
      .eq('evento_id', simulacionReciente.id)

    const resMsMap = new Map<string, number>()
    resultadosEv?.forEach((r: any) => {
      if (r.usuario_id && typeof r.tiempo_ms === 'number' && r.tiempo_ms > 0) {
        resMsMap.set(r.usuario_id, r.tiempo_ms)
      }
    })

    const { data: participantes, error: partErr } = await supabaseAdmin
      .from('participantes_simulacion')
      .select(`
        id,
        usuario_id,
        dorsal,
        heat_asignado,
        salida_asignada,
        tiempo_resultado_segundos,
        promedio_previo_segundos,
        partner_nombres,
        categoria_id,
        categorias:categoria_id (
          nombre
        ),
        usuarios:usuario_id (
          id,
          nombres,
          cedula
        )
      `)
      .eq('simulacion_id', simulacionReciente.id)

    if (partErr) {
      console.error('[CarreraPage] Error fetching participantes:', partErr)
    }

    const atletaIdsSet = new Set(atletasList.map((a) => a.id))

    participantes?.forEach((p: any) => {
      if (p.usuario_id) {
        const catRel = Array.isArray(p.categorias) ? p.categorias[0] : p.categorias
        const usrRel = Array.isArray(p.usuarios) ? p.usuarios[0] : p.usuarios

        // Asegurar que si el participante no estaba en usuariosAtletas, se agregue a la lista
        if (!atletaIdsSet.has(p.usuario_id)) {
          atletasList.push({
            id: p.usuario_id,
            nombres: usrRel?.nombres || 'Atleta',
            cedula: usrRel?.cedula || undefined,
            rol: 'atleta',
          })
          atletaIdsSet.add(p.usuario_id)
        }

        const catNombre = catRel?.nombre || (p.categoria_id ? catMap.get(p.categoria_id) : null) || null
        const msFromRes = resMsMap.get(p.usuario_id) || p.tiempo_ms || null

        partMap.set(p.usuario_id, {
          dorsal: p.dorsal || null,
          heat_asignado: p.heat_asignado,
          salida_asignada: p.salida_asignada,
          tiempo_resultado_segundos: p.tiempo_resultado_segundos,
          tiempo_ms: resolveTiempoMs(msFromRes, p.tiempo_resultado_segundos),
          categoria_id: p.categoria_id,
          categoria_nombre: catNombre,
          partner_nombres: p.partner_nombres || null,
          promedio_previo_segundos: p.promedio_previo_segundos,
        })
      }
    })
  }

  // 8. Mapear a formato AtletaCarrera con la categoría enriquecida y tiempo en HH:MM:SS.mmm
  const atletasCarrera: AtletaCarrera[] = atletasList.map((atleta) => {
    const part = partMap.get(atleta.id)
    const tests = tiemposMap.get(atleta.id) || []
    const suma = tests.reduce((acc, v) => acc + v, 0)
    const promCalculado = tests.length > 0 ? Math.round(suma / tests.length) : 0
    const promSec =
      typeof part?.promedio_previo_segundos === 'number' && part.promedio_previo_segundos > 0
        ? part.promedio_previo_segundos
        : promCalculado

    const promMs = resolveTiempoMs(null, promSec)
    const resultadoMs = part?.tiempo_ms ?? null

    return {
      id: atleta.id,
      dorsal: part?.dorsal || null,
      nombres: atleta.nombres || 'Atleta Sin Nombre',
      partnerNombres: part?.partner_nombres || null,
      cedula: atleta.cedula || undefined,
      categoriaNombre: part?.categoria_nombre || null,
      heatAsignado: part?.heat_asignado?.trim() ? part.heat_asignado.trim() : 'Sin Heat Asignado',
      promedioSegundos: promSec,
      promedioMMSS: formatMsToTime(promMs),
      tiempoResultadoSegundos: part?.tiempo_resultado_segundos ?? null,
      tiempoResultadoMMSS: resultadoMs ? formatMsToTime(resultadoMs) : null,
    }
  })

  // Ordenar atletas de MENOR a MAYOR promedio (más rápidos primero)
  atletasCarrera.sort((a, b) => {
    if (!a.promedioSegundos && b.promedioSegundos) return 1
    if (a.promedioSegundos && !b.promedioSegundos) return -1
    if (a.promedioSegundos !== b.promedioSegundos) {
      return a.promedioSegundos - b.promedioSegundos
    }
    return a.nombres.localeCompare(b.nombres)
  })

  return (
    <div className="p-6 md:p-8 space-y-8 max-w-7xl mx-auto">
      {/* Header de la Vista */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Link
              href="/admin/dashboard"
              className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Volver al Dashboard</span>
            </Link>
            <span className="text-zinc-600">/</span>
            <span className="px-2.5 py-0.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 font-bold text-[10px] uppercase tracking-widest">
              Día de Competición
            </span>
          </div>

          <h1 className="text-3xl font-bold text-white tracking-tight mt-1">
            Gestión de Carrera y Registro de Tiempos
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Control de largada de la simulación y carga en vivo de los tiempos oficiales por heat.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-zinc-950/80 border border-zinc-800 text-xs font-semibold text-zinc-300">
            <ShieldCheck className="w-4 h-4 text-[#02D7E5]" />
            <span>Jueces y Cronometraje</span>
          </div>
        </div>
      </header>

      {/* Alerta si no hay simulación activa */}
      {!simulacionReciente ? (
        <div className="p-5 rounded-3xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs text-zinc-300 space-y-1">
            <p className="font-bold text-white text-sm">No hay ninguna simulación registrada</p>
            <p className="text-zinc-400">
              Debes crear una simulación desde el Dashboard para poder arrancar la competición y anotar los tiempos de los atletas.
            </p>
            <div className="pt-2">
              <Link
                href="/admin/dashboard"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 text-black font-bold text-xs hover:bg-amber-400 transition-colors"
              >
                Ir al Dashboard
              </Link>
            </div>
          </div>
        </div>
      ) : (
        <RegistroTiemposCarreraClient
          simulacion={{
            id: simulacionReciente.id,
            nombre: simulacionReciente.nombre,
            estado: simulacionReciente.estado,
            heats_liberados: Boolean(simulacionReciente.heats_liberados),
          }}
          atletas={atletasCarrera}
        />
      )}
    </div>
  )
}
