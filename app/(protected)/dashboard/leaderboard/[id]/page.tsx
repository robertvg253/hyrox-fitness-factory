import { createClient } from '@/src/utils/supabase/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { AlertCircle, ArrowLeft } from 'lucide-react'
import LeaderboardPublicoClient, {
  AtletaPublicoItem,
} from './LeaderboardPublicoClient'
import {
  Categoria,
  Evento,
  ModalidadEvento,
  MODALIDADES_EVENTO,
  MODALIDADES_LABELS,
} from '@/src/types'
import { formatMsToTime, resolveTiempoMs } from '@/src/utils/time'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const ALL_MODALIDADES: ModalidadEvento[] = MODALIDADES_EVENTO.map((m) => m.code)

function inferirModalidadPublica(
  nombreCategoria: string | null,
  tipoCategoria: string | null,
  partnerNombres: string | null,
  modalidadDirecta?: string | null
): {
  modalidad: ModalidadEvento
  categoriaNombre: string
  categoriaTipo: 'individual' | 'dupla'
} {
  if (
    modalidadDirecta &&
    ALL_MODALIDADES.includes(modalidadDirecta as ModalidadEvento)
  ) {
    const mod = modalidadDirecta as ModalidadEvento
    const esDupla = mod.startsWith('DUPLA_') || Boolean(partnerNombres?.trim())
    return {
      modalidad: mod,
      categoriaNombre: nombreCategoria || MODALIDADES_LABELS[mod],
      categoriaTipo: esDupla ? 'dupla' : 'individual',
    }
  }

  const n = (nombreCategoria || '').toLowerCase()
  const t = (tipoCategoria || '').toLowerCase()
  const esDupla =
    t === 'dupla' ||
    t === 'duplas' ||
    n.includes('dupla') ||
    Boolean(partnerNombres?.trim())

  if (esDupla) {
    if (n.includes('mixt')) {
      return {
        modalidad: 'DUPLA_MIXTA',
        categoriaNombre: nombreCategoria || MODALIDADES_LABELS.DUPLA_MIXTA,
        categoriaTipo: 'dupla',
      }
    }
    if (n.includes('fem') || n.includes('mujer')) {
      return {
        modalidad: 'DUPLA_F',
        categoriaNombre: nombreCategoria || MODALIDADES_LABELS.DUPLA_F,
        categoriaTipo: 'dupla',
      }
    }
    return {
      modalidad: 'DUPLA_M',
      categoriaNombre: nombreCategoria || MODALIDADES_LABELS.DUPLA_M,
      categoriaTipo: 'dupla',
    }
  }

  if (n.includes('fem') || n.includes('mujer')) {
    return {
      modalidad: 'INDIVIDUAL_F',
      categoriaNombre: nombreCategoria || MODALIDADES_LABELS.INDIVIDUAL_F,
      categoriaTipo: 'individual',
    }
  }

  return {
    modalidad: 'INDIVIDUAL_M',
    categoriaNombre: nombreCategoria || MODALIDADES_LABELS.INDIVIDUAL_M,
    categoriaTipo: 'individual',
  }
}

interface PageProps {
  params: Promise<{ id: string }>
}

export default async function LeaderboardPublicoPage({ params }: PageProps) {
  const resolvedParams = await params
  const { id } = resolvedParams

  if (!id) {
    redirect('/dashboard/competicion')
  }

  // 1. Validar autenticación de usuario
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const supabaseAdmin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  // 2. ÚNICA FUENTE DE VERDAD: Obtener todos los eventos desde public.eventos (ocultando ARCHIVADO al atleta)
  const { data: eventosData } = await supabaseAdmin
    .from('eventos')
    .select('*')
    .neq('estado', 'ARCHIVADO')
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
    descripcion: ev.descripcion || null,
    tabla_liberada: Boolean(ev.tabla_liberada),
    heats_liberados: Boolean(ev.heats_liberados),
    created_at: ev.created_at,
  }))

  const eventoInicial =
    eventosList.find((e) => e.id === id) || eventosList[0] || null

  if (!eventoInicial) {
    return (
      <div className="p-4 space-y-4 max-w-md mx-auto">
        <Link
          href="/dashboard/competicion"
          className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Volver a Competición</span>
        </Link>
        <div className="p-6 rounded-3xl bg-zinc-950 border border-white/10 text-center space-y-3">
          <AlertCircle className="w-8 h-8 text-amber-400 mx-auto" />
          <h1 className="text-xl font-bold text-white">Evento no encontrado</h1>
          <p className="text-xs text-zinc-400">
            El evento o simulación solicitada no existe o no se encuentra disponible.
          </p>
        </div>
      </div>
    )
  }

  // 3. Obtener categorías oficiales y directorio de usuarios
  const { data: categoriasData } = await supabaseAdmin
    .from('categorias')
    .select('id, nombre, tipo')
    .order('nombre', { ascending: true })

  const categorias: Categoria[] = (categoriasData || []) as Categoria[]
  const catMap = new Map(categorias.map((c) => [c.id, c]))

  const { data: directUsers } = await supabaseAdmin
    .from('usuarios')
    .select('id, nombres, cedula')

  const usuariosMap = new Map<string, { id: string; nombres: string; cedula?: string }>()
  directUsers?.forEach((u: any) => usuariosMap.set(u.id, u))

  // 4. Construir mapa de items por evento
  // BLINDAJE ESTRICTO: Solo poblar items para eventos con tabla_liberada === true
  const eventosLiberadosSet = new Set(
    eventosList.filter((e) => Boolean(e.tabla_liberada)).map((e) => e.id)
  )
  const itemsPorEvento: Record<string, AtletaPublicoItem[]> = {}
  const pairProcessed = new Set<string>()

  const { data: resultadosData } = await supabaseAdmin
    .from('resultados_eventos')
    .select('*')

  const { data: inscripcionesData } = await supabaseAdmin
    .from('inscripciones_eventos')
    .select('*')

  const { data: participantesData } = await supabaseAdmin
    .from('participantes_simulacion')
    .select(`
      id,
      simulacion_id,
      usuario_id,
      dorsal,
      heat_asignado,
      salida_asignada,
      tiempo_resultado_segundos,
      tiempo_ms,
      partner_nombres,
      modalidad,
      categoria_id,
      categorias:categoria_id (
        id,
        nombre,
        tipo
      )
    `)

  const addPublicItem = (
    eventoId: string,
    raw: {
      id: string
      usuarioId: string
      dorsal?: string | null
      partnerNombres?: string | null
      categoriaId?: string | null
      categoriaNombre?: string | null
      categoriaTipoRaw?: string | null
      modalidadDirecta?: string | null
      tiempoMs: number | null
    }
  ) => {
    // Si la tabla del evento NO está liberada, jamás exponer filas ni estados DNF al cliente
    if (!eventosLiberadosSet.has(eventoId)) return

    const key = `${eventoId}:${raw.usuarioId}`
    if (pairProcessed.has(key)) return
    pairProcessed.add(key)

    const usr = usuariosMap.get(raw.usuarioId)
    const { modalidad, categoriaNombre, categoriaTipo } =
      inferirModalidadPublica(
        raw.categoriaNombre || null,
        raw.categoriaTipoRaw || null,
        raw.partnerNombres || null,
        raw.modalidadDirecta
      )

    const validMs =
      typeof raw.tiempoMs === 'number' && raw.tiempoMs > 0 ? raw.tiempoMs : null

    const list = itemsPorEvento[eventoId] || []
    list.push({
      id: raw.id,
      eventoId,
      usuarioId: raw.usuarioId,
      dorsal: raw.dorsal || null,
      nombres: usr?.nombres || 'Atleta Sin Nombre',
      partnerNombres: raw.partnerNombres?.trim() || null,
      modalidad,
      categoriaId: raw.categoriaId || modalidad,
      categoriaNombre,
      categoriaTipo,
      tiempoMs: validMs,
      tiempoFormato: formatMsToTime(validMs, 'DNF'),
    })
    itemsPorEvento[eventoId] = list
  }

  resultadosData?.forEach((r: any) => {
    if (!r.evento_id || !r.usuario_id) return
    addPublicItem(r.evento_id, {
      id: r.id,
      usuarioId: r.usuario_id,
      dorsal: r.dorsal,
      partnerNombres: r.partner_nombres,
      modalidadDirecta: r.modalidad,
      tiempoMs: typeof r.tiempo_ms === 'number' ? r.tiempo_ms : null,
    })
  })

  participantesData?.forEach((p: any) => {
    if (!p.simulacion_id || !p.usuario_id) return
    const catRel = Array.isArray(p.categorias) ? p.categorias[0] : p.categorias
    const catObj = p.categoria_id ? catMap.get(p.categoria_id) || catRel : catRel

    addPublicItem(p.simulacion_id, {
      id: p.id,
      usuarioId: p.usuario_id,
      dorsal: p.dorsal,
      partnerNombres: p.partner_nombres,
      categoriaId: p.categoria_id || catRel?.id || null,
      categoriaNombre: catRel?.nombre || catObj?.nombre || null,
      categoriaTipoRaw: catRel?.tipo || catObj?.tipo || null,
      modalidadDirecta: p.modalidad || null,
      tiempoMs: resolveTiempoMs(p.tiempo_ms, p.tiempo_resultado_segundos),
    })
  })

  inscripcionesData?.forEach((ins: any) => {
    if (!ins.evento_id || !ins.usuario_id) return
    addPublicItem(ins.evento_id, {
      id: ins.id,
      usuarioId: ins.usuario_id,
      dorsal: ins.dorsal,
      partnerNombres: ins.partner_nombres,
      modalidadDirecta: ins.modalidad,
      tiempoMs: null,
    })
  })

  return (
    <LeaderboardPublicoClient
      eventos={eventosList}
      initialEventoId={eventoInicial.id}
      categorias={categorias}
      itemsPorEvento={itemsPorEvento}
      currentUserId={user.id}
    />
  )
}
