import { redirect } from 'next/navigation'
import Link from 'next/link'
import { AlertCircle, ArrowLeft } from 'lucide-react'
import {
  verificarAdminAutenticado,
  getSupabaseAdminClient,
} from '@/src/lib/admin-auth'
import {
  ModalidadEvento,
  MODALIDADES_EVENTO,
  MODALIDADES_LABELS,
  SexoAtleta,
} from '@/src/types'
import { normalizarSexo } from '@/src/lib/sexo-rules'
import { formatMsToTime, resolveTiempoMs } from '@/src/utils/time'
import AtletaDetalleAdminClient, {
  EventoSelectOption,
  HistorialAtletaAdminItem,
  PerfilAtletaAdmin,
} from './AtletaDetalleAdminClient'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const ALL_MODALIDADES: ModalidadEvento[] = MODALIDADES_EVENTO.map((m) => m.code)

function normalizarModalidad(raw: string | null | undefined): ModalidadEvento {
  if (raw && ALL_MODALIDADES.includes(raw as ModalidadEvento)) {
    return raw as ModalidadEvento
  }
  return 'INDIVIDUAL_M'
}

interface PageProps {
  params: Promise<{ id: string }>
}

export default async function AdminAtletaDetallePage({ params }: PageProps) {
  // 1. Verificación estricta de administrador en servidor
  const auth = await verificarAdminAutenticado()
  if (!auth.ok) {
    redirect('/admin/login')
  }

  const { id } = await params
  const supabaseAdmin = getSupabaseAdminClient()

  // 2. Consultar ficha personal del atleta (con fallback seguro si columna sexo está pendiente de migración)
  let { data: usuarioData, error: userErr } = await supabaseAdmin
    .from('usuarios')
    .select(
      'id, nombres, sexo, email, cedula, telefono, talla_franela, rol, acepto_terminos, acepto_privacidad_at, creado_en'
    )
    .eq('id', id)
    .maybeSingle()

  if (userErr && userErr.message?.includes('sexo')) {
    const retry = await supabaseAdmin
      .from('usuarios')
      .select(
        'id, nombres, email, cedula, telefono, talla_franela, rol, acepto_terminos, acepto_privacidad_at, creado_en'
      )
      .eq('id', id)
      .maybeSingle()
    usuarioData = retry.data ? ({ ...retry.data, sexo: null } as any) : null
  }

  if (!usuarioData) {
    return (
      <div className="p-6 md:p-8 max-w-3xl mx-auto space-y-6">
        <Link
          href="/admin/atletas"
          className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Volver al Directorio de Atletas</span>
        </Link>

        <div className="p-10 rounded-3xl bg-zinc-950/85 border border-white/10 text-center space-y-3">
          <AlertCircle className="w-10 h-10 text-amber-400 mx-auto" />
          <h1 className="text-2xl font-bold text-white">
            Atleta no encontrado
          </h1>
          <p className="text-xs text-zinc-400">
            No existe un perfil registrado con el identificador solicitado.
          </p>
        </div>
      </div>
    )
  }

  const atleta: PerfilAtletaAdmin = {
    id: usuarioData.id,
    nombres: usuarioData.nombres || 'Atleta Sin Nombre',
    sexo: normalizarSexo((usuarioData as any).sexo) as SexoAtleta | null,
    email: usuarioData.email || null,
    cedula: usuarioData.cedula || null,
    telefono: usuarioData.telefono || null,
    talla_franela: usuarioData.talla_franela || null,
    rol: usuarioData.rol || 'atleta',
    acepto_terminos: Boolean(usuarioData.acepto_terminos),
    acepto_privacidad_at: usuarioData.acepto_privacidad_at || null,
    creado_en: usuarioData.creado_en || null,
  }

  // 3. Cargar en paralelo todos los eventos no archivados y el historial completo del atleta
  const [
    { data: eventosData },
    { data: inscripcionesData },
    { data: resultadosData },
    { data: tiemposHistData },
    { data: partLegacyData },
  ] = await Promise.all([
    supabaseAdmin
      .from('eventos')
      .select('id, nombre, tipo, estado, fecha_evento, modalidades_activas, created_at')
      .neq('estado', 'ARCHIVADO')
      .order('fecha_evento', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false }),
    supabaseAdmin
      .from('inscripciones_eventos')
      .select('*')
      .eq('usuario_id', atleta.id),
    supabaseAdmin
      .from('resultados_eventos')
      .select('*')
      .eq('usuario_id', atleta.id),
    supabaseAdmin
      .from('tiempos_historicos')
      .select('*')
      .eq('usuario_id', atleta.id)
      .order('numero_test', { ascending: true }),
    supabaseAdmin
      .from('participantes_simulacion')
      .select('*, categorias:categoria_id(nombre)')
      .eq('usuario_id', atleta.id),
  ])

  const eventosDisponibles: EventoSelectOption[] = (eventosData || []).map(
    (ev: any) => ({
      id: ev.id,
      nombre: ev.nombre,
      tipo: ev.tipo === 'TEST' ? 'TEST' : 'SIMULACRO',
      estado: ev.estado || 'BORRADOR',
      fecha_evento: ev.fecha_evento || ev.created_at || null,
      modalidades_activas: Array.isArray(ev.modalidades_activas)
        ? ev.modalidades_activas.filter((m: string) =>
            ALL_MODALIDADES.includes(m as ModalidadEvento)
          )
        : ALL_MODALIDADES,
    })
  )

  const eventosMap = new Map<string, EventoSelectOption>(
    eventosDisponibles.map((e) => [e.id, e])
  )

  // 4. Consolidar historial unificado (N Tests + N Simulacros)
  const historialMap = new Map<string, HistorialAtletaAdminItem>()

  ;(resultadosData || []).forEach((r: any) => {
    const ev = r.evento_id ? eventosMap.get(r.evento_id) : null
    const mod = normalizarModalidad(r.modalidad)
    const ms =
      typeof r.tiempo_ms === 'number' && r.tiempo_ms > 0 ? r.tiempo_ms : null
    const key = r.evento_id ? `ev:${r.evento_id}` : `res:${r.id}`

    historialMap.set(key, {
      id: r.id,
      eventoId: r.evento_id || null,
      nombre: ev?.nombre || 'Evento Oficial Hyrox',
      tipo: ev?.tipo || 'SIMULACRO',
      fecha: ev?.fecha_evento || r.created_at || null,
      modalidad: mod,
      modalidadLabel: MODALIDADES_LABELS[mod] || mod,
      dorsal: r.dorsal || null,
      heatAsignado: r.heat_asignado || null,
      partnerNombres: r.partner_nombres || null,
      tiempoMs: ms,
      tiempoFormato: ms ? formatMsToTime(ms) : '--:--:--.---',
      estado: ms ? 'CLASIFICADO' : 'DNF',
      esPR: false,
    })
  })

  ;(partLegacyData || []).forEach((p: any) => {
    const evId = p.evento_id || p.simulacion_id || null
    const key = evId ? `ev:${evId}` : `part:${p.id}`
    const ev = evId ? eventosMap.get(evId) : null
    const ms = resolveTiempoMs(p.tiempo_ms, p.tiempo_resultado_segundos)
    const mod = normalizarModalidad(p.modalidad)
    const catRel = Array.isArray(p.categorias) ? p.categorias[0] : p.categorias

    const existente = historialMap.get(key)
    if (!existente) {
      historialMap.set(key, {
        id: p.id,
        eventoId: evId,
        nombre: ev?.nombre || 'Simulacro Hyrox',
        tipo: ev?.tipo || 'SIMULACRO',
        fecha: ev?.fecha_evento || null,
        modalidad: mod,
        modalidadLabel: catRel?.nombre || MODALIDADES_LABELS[mod] || mod,
        dorsal: p.dorsal || null,
        heatAsignado: p.heat_asignado || null,
        partnerNombres: p.partner_nombres || null,
        tiempoMs: ms,
        tiempoFormato: ms ? formatMsToTime(ms) : '--:--:--.---',
        estado: ms ? 'CLASIFICADO' : 'INSCRITO',
        esPR: false,
      })
    } else if (!existente.tiempoMs && ms) {
      existente.tiempoMs = ms
      existente.tiempoFormato = formatMsToTime(ms)
      existente.estado = 'CLASIFICADO'
    }
  })

  ;(tiemposHistData || []).forEach((t: any, idx: number) => {
    const ms = resolveTiempoMs(t.tiempo_ms, t.tiempo_segundos)
    if (!ms || ms <= 0) return

    const ev = t.evento_id ? eventosMap.get(t.evento_id) : null
    const key = t.evento_id
      ? `ev:${t.evento_id}`
      : `test:${t.numero_test ?? idx + 1}`

    if (!historialMap.has(key)) {
      const mod = normalizarModalidad(t.modalidad)
      historialMap.set(key, {
        id: t.id || `hist-${idx}`,
        eventoId: t.evento_id || null,
        nombre: ev?.nombre || `Test Oficial ${t.numero_test ?? idx + 1}`,
        tipo: 'TEST',
        fecha: ev?.fecha_evento || t.creado_en || null,
        modalidad: mod,
        modalidadLabel: MODALIDADES_LABELS[mod] || 'Test Oficial',
        dorsal: null,
        heatAsignado: null,
        partnerNombres: null,
        tiempoMs: ms,
        tiempoFormato: formatMsToTime(ms),
        estado: 'CLASIFICADO',
        esPR: false,
      })
    }
  })

  ;(inscripcionesData || []).forEach((ins: any) => {
    const key = `ev:${ins.evento_id}`
    const ev = eventosMap.get(ins.evento_id)
    const mod = normalizarModalidad(ins.modalidad)
    const existente = historialMap.get(key)

    if (!existente) {
      if (!ev) return
      historialMap.set(key, {
        id: ins.id,
        eventoId: ins.evento_id,
        nombre: ev.nombre,
        tipo: ev.tipo,
        fecha: ev.fecha_evento || ins.created_at || null,
        modalidad: mod,
        modalidadLabel: MODALIDADES_LABELS[mod] || mod,
        dorsal: ins.dorsal || null,
        heatAsignado: ins.heat_asignado || null,
        partnerNombres: ins.partner_nombres || null,
        tiempoMs: null,
        tiempoFormato: '--:--:--.---',
        estado: 'INSCRITO',
        esPR: false,
      })
    } else {
      if (!existente.dorsal && ins.dorsal) existente.dorsal = ins.dorsal
      if (!existente.heatAsignado && ins.heat_asignado) {
        existente.heatAsignado = ins.heat_asignado
      }
      if (!existente.partnerNombres && ins.partner_nombres) {
        existente.partnerNombres = ins.partner_nombres
      }
    }
  })

  const historial = Array.from(historialMap.values()).sort((a, b) => {
    const tA = a.fecha ? new Date(a.fecha).getTime() : 0
    const tB = b.fecha ? new Date(b.fecha).getTime() : 0
    return tB - tA
  })

  const tiemposValidos = historial
    .map((h) => h.tiempoMs)
    .filter((ms): ms is number => typeof ms === 'number' && ms > 0)

  const prMs = tiemposValidos.length > 0 ? Math.min(...tiemposValidos) : 0
  const promedioMs =
    tiemposValidos.length > 0
      ? Math.round(
          tiemposValidos.reduce((acc, v) => acc + v, 0) / tiemposValidos.length
        )
      : 0

  historial.forEach((h) => {
    if (prMs > 0 && h.tiempoMs === prMs) {
      h.esPR = true
    }
  })

  return (
    <AtletaDetalleAdminClient
      atleta={atleta}
      eventosDisponibles={eventosDisponibles}
      historial={historial}
      prFormateado={formatMsToTime(prMs)}
      promedioFormateado={formatMsToTime(promedioMs)}
      totalEventos={historial.length}
      eventosCompletados={tiemposValidos.length}
    />
  )
}
