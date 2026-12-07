import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, AlertCircle } from 'lucide-react'
import EventoWorkspaceClient from './EventoWorkspaceClient'
import {
  Evento,
  ModalidadEvento,
  MODALIDADES_EVENTO,
} from '@/src/types'
import {
  verificarAdminAutenticado,
  getSupabaseAdminClient,
} from '@/src/lib/admin-auth'
import { obtenerParticipantesAgrupadosEvento } from '@/src/lib/duplas-grouping'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const ALL_MODALIDADES: ModalidadEvento[] = MODALIDADES_EVENTO.map((m) => m.code)

interface PageProps {
  params: Promise<{ id: string }>
}

export default async function EventoDetalleAdminPage({ params }: PageProps) {
  const { id } = await params

  if (!id) {
    redirect('/admin/eventos')
  }

  const auth = await verificarAdminAutenticado()
  if (!auth.ok) {
    redirect('/admin/login')
  }

  const supabaseAdmin = getSupabaseAdminClient()

  // 1. ÚNICA FUENTE DE VERDAD: Consultar el evento en public.eventos
  const { data: evData, error: evError } = await supabaseAdmin
    .from('eventos')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  if (evError || !evData) {
    return (
      <div className="p-6 md:p-8 max-w-4xl mx-auto space-y-6">
        <Link
          href="/admin/eventos"
          className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Volver a Gestión de Eventos</span>
        </Link>

        <div className="p-8 rounded-3xl bg-zinc-950 border border-white/10 text-center space-y-3">
          <AlertCircle className="w-10 h-10 text-amber-400 mx-auto" />
          <h1 className="text-2xl font-bold text-white">Evento no encontrado</h1>
          <p className="text-xs text-zinc-400">
            El evento solicitado no existe en public.eventos.
          </p>
        </div>
      </div>
    )
  }

  const evento: Evento = {
    id: evData.id,
    nombre: evData.nombre,
    tipo: evData.tipo === 'TEST' ? 'TEST' : 'SIMULACRO',
    estado: evData.estado || 'BORRADOR',
    fecha_evento: evData.fecha_evento || evData.created_at || null,
    modalidades_activas: Array.isArray(evData.modalidades_activas)
      ? evData.modalidades_activas
      : ALL_MODALIDADES,
    configuracion_heats: Array.isArray(evData.configuracion_heats)
      ? evData.configuracion_heats
      : [],
    descripcion: evData.descripcion || null,
    tabla_liberada: Boolean(evData.tabla_liberada),
    heats_liberados: Boolean(evData.heats_liberados),
    created_at: evData.created_at,
  }

  // 2. Obtener participantes agrupados por equipo_id (1 dupla = 1 equipo ordenado [Remitente] & [Destinatario])
  const { participantes, directorioAtletas } =
    await obtenerParticipantesAgrupadosEvento(evento.id)

  return (
    <div className="p-6 md:p-8 max-w-7xl mx-auto">
      <EventoWorkspaceClient
        evento={evento}
        participantes={participantes}
        directorioAtletas={directorioAtletas}
      />
    </div>
  )
}
