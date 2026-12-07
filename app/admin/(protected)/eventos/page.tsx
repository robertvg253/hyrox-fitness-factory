import { createClient } from '@/src/utils/supabase/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { Calendar, ShieldCheck, ArrowLeft } from 'lucide-react'
import EventosAdminClient, {
  AtletaSimpleItem,
  InscripcionResumenItem,
} from './EventosAdminClient'
import { Evento, ModalidadEvento, MODALIDADES_EVENTO } from '@/src/types'
import { resolveTiempoMs } from '@/src/utils/time'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const ALL_MODALIDADES: ModalidadEvento[] = MODALIDADES_EVENTO.map((m) => m.code)

export default async function EventosAdminPage() {
  const supabase = await createClient()

  // 1. Validar sesión de administrador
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

  // 2. ÚNICA FUENTE DE VERDAD: Consultar eventos exclusivamente desde public.eventos
  const { data: eventosData } = await supabaseAdmin
    .from('eventos')
    .select('*')
    .order('created_at', { ascending: false })

  const eventosList: Evento[] = (eventosData || []).map((ev: any) => ({
    id: ev.id,
    nombre: ev.nombre,
    tipo: ev.tipo === 'TEST' ? 'TEST' : 'SIMULACRO',
    estado: ev.estado || 'BORRADOR',
    fecha_evento: ev.fecha_evento || ev.created_at || null,
    modalidades_activas: Array.isArray(ev.modalidades_activas)
      ? ev.modalidades_activas
      : ALL_MODALIDADES,
    configuracion_heats: Array.isArray(ev.configuracion_heats)
      ? ev.configuracion_heats
      : [],
    descripcion: ev.descripcion || null,
    tabla_liberada: Boolean(ev.tabla_liberada),
    heats_liberados: Boolean(ev.heats_liberados),
    created_at: ev.created_at,
  }))

  // 3. Obtener directorio de atletas para asignación de tiempos
  const { data: usuariosData } = await supabaseAdmin
    .from('usuarios')
    .select('id, nombres, cedula, email, rol')
    .order('nombres', { ascending: true })

  const atletas: AtletaSimpleItem[] = (usuariosData || []).map((u: any) => ({
    id: u.id,
    nombres: u.nombres || 'Atleta Sin Nombre',
    cedula: u.cedula || undefined,
    email: u.email || undefined,
  }))
  const userMap = new Map(atletas.map((a) => [a.id, a]))

  // 4. Obtener inscripciones y resultados por evento
  const inscripcionesPorEvento: Record<string, InscripcionResumenItem[]> = {}

  const { data: inscripcionesData } = await supabaseAdmin
    .from('inscripciones_eventos')
    .select('*')

  const { data: resultadosData } = await supabaseAdmin
    .from('resultados_eventos')
    .select('*')

  const resultadosMap = new Map<string, any>()
  resultadosData?.forEach((r: any) => {
    resultadosMap.set(`${r.evento_id}:${r.usuario_id}`, r)
  })

  const processedPairs = new Set<string>()

  inscripcionesData?.forEach((ins: any) => {
    const key = `${ins.evento_id}:${ins.usuario_id}`
    processedPairs.add(key)
    const res = resultadosMap.get(key)
    const usr = userMap.get(ins.usuario_id)
    const list = inscripcionesPorEvento[ins.evento_id] || []
    list.push({
      id: ins.id,
      evento_id: ins.evento_id,
      usuario_id: ins.usuario_id,
      modalidad: ins.modalidad || 'INDIVIDUAL_M',
      partner_nombres: ins.partner_nombres || res?.partner_nombres || null,
      dorsal: ins.dorsal || res?.dorsal || null,
      heat_asignado: ins.heat_asignado || res?.heat_asignado || null,
      tiempo_ms: res?.tiempo_ms ?? null,
      atleta_nombres: usr?.nombres || 'Atleta',
      atleta_cedula: usr?.cedula,
    })
    inscripcionesPorEvento[ins.evento_id] = list
  })

  resultadosData?.forEach((res: any) => {
    const key = `${res.evento_id}:${res.usuario_id}`
    if (!processedPairs.has(key)) {
      processedPairs.add(key)
      const usr = userMap.get(res.usuario_id)
      const list = inscripcionesPorEvento[res.evento_id] || []
      list.push({
        id: res.id,
        evento_id: res.evento_id,
        usuario_id: res.usuario_id,
        modalidad: res.modalidad || 'INDIVIDUAL_M',
        partner_nombres: res.partner_nombres || null,
        dorsal: res.dorsal || null,
        heat_asignado: res.heat_asignado || null,
        tiempo_ms: res.tiempo_ms ?? null,
        atleta_nombres: usr?.nombres || 'Atleta',
        atleta_cedula: usr?.cedula,
      })
      inscripcionesPorEvento[res.evento_id] = list
    }
  })

  // También agregar participantes de simulaciones existentes si aún no estaban en inscripciones_eventos
  const { data: partSimData } = await supabaseAdmin
    .from('participantes_simulacion')
    .select('id, simulacion_id, usuario_id, dorsal, heat_asignado, partner_nombres, tiempo_ms, tiempo_resultado_segundos, modalidad')

  partSimData?.forEach((p: any) => {
    const key = `${p.simulacion_id}:${p.usuario_id}`
    if (!processedPairs.has(key) && p.simulacion_id && p.usuario_id) {
      processedPairs.add(key)
      const usr = userMap.get(p.usuario_id)
      const list = inscripcionesPorEvento[p.simulacion_id] || []
      list.push({
        id: p.id,
        evento_id: p.simulacion_id,
        usuario_id: p.usuario_id,
        modalidad: (p.modalidad as ModalidadEvento) || 'INDIVIDUAL_M',
        partner_nombres: p.partner_nombres || null,
        dorsal: p.dorsal || null,
        heat_asignado: p.heat_asignado || null,
        tiempo_ms: resolveTiempoMs(p.tiempo_ms, p.tiempo_resultado_segundos),
        atleta_nombres: usr?.nombres || 'Atleta',
        atleta_cedula: usr?.cedula,
      })
      inscripcionesPorEvento[p.simulacion_id] = list
    }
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
            <span className="px-2.5 py-0.5 rounded-lg bg-[#02D7E5]/10 border border-[#02D7E5]/30 text-[#02D7E5] font-bold text-[10px] uppercase tracking-widest">
              Gestión Multi-Evento
            </span>
          </div>

          <h1 className="text-3xl font-bold text-white tracking-tight mt-1">
            Gestión de Eventos (Tests y Simulacros)
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Parametriza fechas, estados de inscripción, modalidades habilitadas y resultados con precisión de milisegundos.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-zinc-950/80 border border-zinc-800 text-xs font-semibold text-zinc-300">
            <ShieldCheck className="w-4 h-4 text-[#02D7E5]" />
            <span>Race Director</span>
          </div>
        </div>
      </header>

      <EventosAdminClient
        eventos={eventosList}
        inscripcionesPorEvento={inscripcionesPorEvento}
        atletas={atletas}
      />
    </div>
  )
}
