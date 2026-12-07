import { createClient } from '@/src/utils/supabase/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { redirect } from 'next/navigation'
import AtletasDirectorioClient, {
  AtletaDirectorioItem,
  MarcaTestAtleta,
} from './AtletasDirectorioClient'
import { Users } from 'lucide-react'
import { formatMsToTime, resolveTiempoMs } from '@/src/utils/time'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export default async function AtletasPage() {
  const supabase = await createClient()

  // 1. Validar autenticación
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/admin/login')
  }

  const supabaseAdmin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  // 2. Fetch de todos los atletas registrados
  const { data: usuariosAtletas } = await supabaseAdmin
    .from('usuarios')
    .select('id, nombres, cedula, telefono, email, talla_franela, rol')
    .ilike('rol', 'atleta')
    .order('creado_en', { ascending: false })

  const atletasList = usuariosAtletas || []

  // 3. Fetch de eventos tipo TEST y resultados en milisegundos (arquitectura N Tests)
  const { data: eventosTest } = await supabaseAdmin
    .from('eventos')
    .select('id, nombre, tipo, fecha_evento')
    .eq('tipo', 'TEST')
    .order('created_at', { ascending: true })

  const testEventosMap = new Map<string, string>()
  eventosTest?.forEach((ev: any) => {
    testEventosMap.set(ev.id, ev.nombre)
  })

  const { data: resultadosEventos } = await supabaseAdmin
    .from('resultados_eventos')
    .select('usuario_id, evento_id, tiempo_ms, dorsal')

  // 4. Fetch de tiempos históricos (retrocompatible con N tests)
  const { data: todosTiempos } = await supabaseAdmin
    .from('tiempos_historicos')
    .select('usuario_id, numero_test, tiempo_segundos, tiempo_ms, evento_id')
    .order('numero_test', { ascending: true })

  // Agrupar marcas de N Tests por atleta en milisegundos
  const marcasPorAtleta = new Map<string, MarcaTestAtleta[]>()

  resultadosEventos?.forEach((r: any) => {
    if (
      r.usuario_id &&
      testEventosMap.has(r.evento_id) &&
      typeof r.tiempo_ms === 'number' &&
      r.tiempo_ms > 0
    ) {
      const list = marcasPorAtleta.get(r.usuario_id) || []
      list.push({
        etiqueta: testEventosMap.get(r.evento_id) || 'Test',
        tiempoMs: r.tiempo_ms,
        tiempoFormato: formatMsToTime(r.tiempo_ms),
      })
      marcasPorAtleta.set(r.usuario_id, list)
    }
  })

  todosTiempos?.forEach((t: any) => {
    const ms = resolveTiempoMs(t.tiempo_ms, t.tiempo_segundos)
    if (t.usuario_id && ms && ms > 0) {
      const list = marcasPorAtleta.get(t.usuario_id) || []
      const label =
        (t.evento_id && testEventosMap.get(t.evento_id)) || `Test ${t.numero_test}`
      if (!list.some((item) => item.etiqueta === label)) {
        list.push({
          etiqueta: label,
          tiempoMs: ms,
          tiempoFormato: formatMsToTime(ms),
        })
        marcasPorAtleta.set(t.usuario_id, list)
      }
    }
  })

  // 5. Fetch de dorsales de participantes en simulaciones/eventos
  const dorsalesMap = new Map<string, string>()
  const { data: participantes } = await supabaseAdmin
    .from('participantes_simulacion')
    .select('usuario_id, dorsal')

  participantes?.forEach((p: any) => {
    if (p.usuario_id && p.dorsal) {
      dorsalesMap.set(p.usuario_id, p.dorsal)
    }
  })

  // 6. Formatear datos para el Directorio Dinámico (N Tests en milisegundos)
  const atletasFormatted: AtletaDirectorioItem[] = atletasList.map((atleta) => {
    const marcas = marcasPorAtleta.get(atleta.id) || []
    const tiemposMsValidos = marcas.map((m) => m.tiempoMs).filter((ms) => ms > 0)

    const sumaMs = tiemposMsValidos.reduce((acc, v) => acc + v, 0)
    const promMs =
      tiemposMsValidos.length > 0 ? Math.round(sumaMs / tiemposMsValidos.length) : 0
    const prMs = tiemposMsValidos.length > 0 ? Math.min(...tiemposMsValidos) : 0

    return {
      id: atleta.id,
      dorsal: dorsalesMap.get(atleta.id) || null,
      nombres: atleta.nombres || 'Atleta Sin Nombre',
      cedula: atleta.cedula || 'N/A',
      telefono: atleta.telefono || null,
      email: atleta.email || 'N/A',
      talla_franela: atleta.talla_franela || null,
      marcasTests: marcas,
      promedioFormato: formatMsToTime(promMs),
      prFormato: formatMsToTime(prMs),
    }
  })

  return (
    <div className="p-6 md:p-8 space-y-8 max-w-7xl mx-auto">
      {/* Header de la Vista */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-lg bg-[#02D7E5]/10 border border-[#02D7E5]/30 text-[#02D7E5] font-bold text-[10px] uppercase tracking-widest">
              Directorio de Atletas
            </span>
          </div>
          <h1 className="text-3xl font-bold text-white tracking-tight mt-1">
            Atletas Registrados
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Consulta consolidada de competidores, historial dinámico de N Tests en milisegundos (HH:MM:SS.mmm) y récords personales (PR).
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-zinc-950/80 border border-zinc-800 text-xs font-semibold text-zinc-300">
            <Users className="w-4 h-4 text-[#02D7E5]" />
            <span>{atletasFormatted.length} Atleta(s)</span>
          </div>
        </div>
      </header>

      {/* Contenido Interactivo */}
      <AtletasDirectorioClient atletas={atletasFormatted} />
    </div>
  )
}
