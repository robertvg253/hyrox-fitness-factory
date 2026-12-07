'use client'

import React, { useState, useRef, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import toast from 'react-hot-toast'
import {
  Calendar,
  PlusCircle,
  Timer,
  Flame,
  Unlock,
  Edit3,
  Users,
  Search,
  Filter,
  Eye,
  EyeOff,
  ArrowRight,
  Check,
  Layers,
  Archive,
  Trash2,
  AlertTriangle,
  RotateCcw,
} from 'lucide-react'
import {
  ConfiguracionHeat,
  Evento,
  TipoEvento,
  EstadoEvento,
  ModalidadEvento,
  MODALIDADES_EVENTO,
  MODALIDADES_LABELS,
} from '@/src/types'
import {
  crearEventoAction,
  actualizarEventoAction,
  cambiarEstadoEventoAction,
  actualizarModalidadesEventoAction,
  toggleTablaLiberadaEventoAction,
  eliminarEventoAction,
} from './actions'
import ModalLateralDerecho from '@/components/admin/ModalLateralDerecho'
import ConfiguradorHeats from '@/components/admin/ConfiguradorHeats'
import { formatFechaEvento12h } from '@/src/utils/time'

export interface AtletaSimpleItem {
  id: string
  nombres: string
  cedula?: string
  email?: string
}

export interface InscripcionResumenItem {
  id: string
  evento_id: string
  usuario_id: string
  modalidad: ModalidadEvento
  partner_nombres?: string | null
  dorsal?: string | null
  heat_asignado?: string | null
  tiempo_ms?: number | null
  atleta_nombres: string
  atleta_cedula?: string
}

interface EventosAdminClientProps {
  eventos: Evento[]
  inscripcionesPorEvento: Record<string, InscripcionResumenItem[]>
  atletas: AtletaSimpleItem[]
}

const ESTADOS_OPERATIVOS: {
  value: EstadoEvento
  label: string
  shortLabel: string
  badgeClass: string
}[] = [
  {
    value: 'BORRADOR',
    label: 'Borrador (Oculto)',
    shortLabel: 'Borrador',
    badgeClass: 'bg-zinc-800 text-zinc-300 border-zinc-700',
  },
  {
    value: 'INSCRIPCIONES_ABIERTAS',
    label: 'Inscripciones Abiertas',
    shortLabel: 'Abiertas',
    badgeClass: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  },
  {
    value: 'INSCRIPCIONES_CERRADAS',
    label: 'Inscripciones Cerradas / En Curso',
    shortLabel: 'Cerradas',
    badgeClass: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  },
  {
    value: 'FINALIZADO',
    label: 'Finalizado (Histórico)',
    shortLabel: 'Finalizado',
    badgeClass: 'bg-[#02D7E5]/15 text-[#02D7E5] border-[#02D7E5]/30',
  },
  {
    value: 'ARCHIVADO',
    label: 'Archivado',
    shortLabel: 'Archivado',
    badgeClass: 'bg-red-500/15 text-red-300 border-red-500/30',
  },
]

function formatFechaLegible(iso: string | null | undefined): string {
  return formatFechaEvento12h(iso, 'Fecha por definir')
}

function toDatetimeLocalValue(iso: string | null | undefined): string {
  if (!iso) return ''
  try {
    const d = new Date(iso)
    if (isNaN(d.getTime())) return ''
    const pad = (n: number) => n.toString().padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
      d.getHours()
    )}:${pad(d.getMinutes())}`
  } catch {
    return ''
  }
}

export default function EventosAdminClient({
  eventos,
  inscripcionesPorEvento,
}: EventosAdminClientProps) {
  const router = useRouter()

  // Filtros del listado de eventos ('TODOS' oculta los ARCHIVADO salvo que se filtre por 'ARCHIVADO')
  const [filtroTipo, setFiltroTipo] = useState<'TODOS' | TipoEvento>('TODOS')
  const [filtroEstado, setFiltroEstado] = useState<'TODOS' | EstadoEvento>('TODOS')
  const [busqueda, setBusqueda] = useState('')

  // Modal lateral derecho de Crear / Editar Evento
  const [modalOpen, setModalOpen] = useState(false)
  const [editingEvento, setEditingEvento] = useState<Evento | null>(null)

  // Modal lateral derecho de Confirmación de Eliminación
  const [eventoAEliminar, setEventoAEliminar] = useState<Evento | null>(null)

  // Campos del formulario de Evento
  const [nombre, setNombre] = useState('')
  const [tipo, setTipo] = useState<TipoEvento>('SIMULACRO')
  const [estado, setEstado] = useState<EstadoEvento>('INSCRIPCIONES_ABIERTAS')
  const [fechaEvento, setFechaEvento] = useState('')
  const [descripcion, setDescripcion] = useState('')
  const [modalidadesActivas, setModalidadesActivas] = useState<ModalidadEvento[]>([
    'INDIVIDUAL_M',
    'INDIVIDUAL_F',
    'DUPLA_M',
    'DUPLA_F',
    'DUPLA_MIXTA',
  ])
  const [configuracionHeatsForm, setConfiguracionHeatsForm] = useState<
    ConfiguracionHeat[]
  >([])

  // Bloqueo estricto anti-doble-clic (isSubmitting + useRef lock)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [actionTargetId, setActionTargetId] = useState<string | null>(null)
  const submitLockRef = useRef<boolean>(false)

  const abrirModalCrear = (tipoInicial: TipoEvento = 'SIMULACRO') => {
    setEditingEvento(null)
    setNombre('')
    setTipo(tipoInicial)
    setEstado('INSCRIPCIONES_ABIERTAS')
    setFechaEvento('')
    setDescripcion('')
    setModalidadesActivas([
      'INDIVIDUAL_M',
      'INDIVIDUAL_F',
      'DUPLA_M',
      'DUPLA_F',
      'DUPLA_MIXTA',
    ])
    setConfiguracionHeatsForm([])
    setModalOpen(true)
  }

  const abrirModalEditar = (ev: Evento) => {
    setEditingEvento(ev)
    setNombre(ev.nombre)
    setTipo(ev.tipo)
    setEstado(ev.estado)
    setFechaEvento(toDatetimeLocalValue(ev.fecha_evento))
    setDescripcion(ev.descripcion || '')
    setModalidadesActivas(
      Array.isArray(ev.modalidades_activas) && ev.modalidades_activas.length > 0
        ? ev.modalidades_activas
        : ['INDIVIDUAL_M', 'INDIVIDUAL_F']
    )
    setConfiguracionHeatsForm(
      Array.isArray(ev.configuracion_heats) ? ev.configuracion_heats : []
    )
    setModalOpen(true)
  }

  const handleToggleModalidadForm = (code: ModalidadEvento) => {
    setModalidadesActivas((prev) => {
      if (prev.includes(code)) {
        if (prev.length === 1) {
          toast.error('Debe quedar al menos una modalidad activa.')
          return prev
        }
        return prev.filter((m) => m !== code)
      }
      return [...prev, code]
    })
  }

  const handleGuardarEvento = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submitLockRef.current || isSubmitting) return

    if (!nombre.trim()) {
      toast.error('Ingresa un nombre para el evento.')
      return
    }

    if (modalidadesActivas.length === 0) {
      toast.error('Selecciona al menos una modalidad permitida.')
      return
    }

    submitLockRef.current = true
    setIsSubmitting(true)

    const fechaIso = fechaEvento ? new Date(fechaEvento).toISOString() : null

    try {
      if (editingEvento) {
        const res = await actualizarEventoAction({
          id: editingEvento.id,
          nombre: nombre.trim(),
          tipo,
          estado,
          fecha_evento: fechaIso,
          modalidades_activas: modalidadesActivas,
          configuracion_heats: configuracionHeatsForm,
          descripcion: descripcion.trim() || null,
        })

        if (res.success) {
          toast.success(`Evento "${nombre.trim()}" actualizado correctamente.`)
          setModalOpen(false)
          router.refresh()
        } else {
          toast.error(res.error || 'Error al actualizar el evento.')
        }
      } else {
        const res = await crearEventoAction({
          nombre: nombre.trim(),
          tipo,
          estado,
          fecha_evento: fechaIso,
          modalidades_activas: modalidadesActivas,
          configuracion_heats: configuracionHeatsForm,
          descripcion: descripcion.trim() || null,
        })

        if (res.success) {
          toast.success(`Evento "${nombre.trim()}" creado exitosamente.`)
          setModalOpen(false)
          router.refresh()
        } else {
          toast.error(res.error || 'Error al crear el evento.')
        }
      }
    } catch {
      toast.error('Error de red al guardar el evento.')
    } finally {
      setIsSubmitting(false)
      submitLockRef.current = false
    }
  }

  const handleCambioEstadoRapido = async (
    ev: Evento,
    nuevoEstado: EstadoEvento
  ) => {
    if (submitLockRef.current || isSubmitting || ev.estado === nuevoEstado)
      return

    submitLockRef.current = true
    setIsSubmitting(true)
    setActionTargetId(`estado-${ev.id}-${nuevoEstado}`)

    const toastId = toast.loading(
      nuevoEstado === 'ARCHIVADO'
        ? `Archivando "${ev.nombre}"...`
        : `Actualizando estado a ${nuevoEstado}...`
    )
    try {
      const res = await cambiarEstadoEventoAction(ev.id, nuevoEstado)
      if (res.success) {
        toast.success(
          nuevoEstado === 'ARCHIVADO'
            ? `Evento "${ev.nombre}" archivado.`
            : `Estado actualizado a ${nuevoEstado.replace(/_/g, ' ')}.`,
          { id: toastId }
        )
        router.refresh()
      } else {
        toast.error(res.error || 'No se pudo actualizar el estado.', {
          id: toastId,
        })
      }
    } catch {
      toast.error('Error de conexión al cambiar estado.', { id: toastId })
    } finally {
      setIsSubmitting(false)
      setActionTargetId(null)
      submitLockRef.current = false
    }
  }

  const handleConfirmarEliminar = async () => {
    if (!eventoAEliminar || submitLockRef.current || isSubmitting) return

    submitLockRef.current = true
    setIsSubmitting(true)
    const toastId = toast.loading(`Eliminando "${eventoAEliminar.nombre}"...`)
    try {
      const res = await eliminarEventoAction(eventoAEliminar.id)
      if (res.success) {
        toast.success(`Evento "${eventoAEliminar.nombre}" eliminado.`, {
          id: toastId,
        })
        setEventoAEliminar(null)
        router.refresh()
      } else {
        toast.error(res.error || 'No se pudo eliminar el evento.', {
          id: toastId,
        })
      }
    } catch {
      toast.error('Error de conexión al eliminar.', { id: toastId })
    } finally {
      setIsSubmitting(false)
      submitLockRef.current = false
    }
  }

  const handleToggleModalidadDirecto = async (
    ev: Evento,
    code: ModalidadEvento
  ) => {
    if (submitLockRef.current || isSubmitting) return

    const actuales = Array.isArray(ev.modalidades_activas)
      ? ev.modalidades_activas
      : []
    const estaActiva = actuales.includes(code)
    if (estaActiva && actuales.length <= 1) {
      toast.error('El evento debe tener al menos una modalidad habilitada.')
      return
    }

    const nuevas = estaActiva
      ? actuales.filter((m) => m !== code)
      : [...actuales, code]

    submitLockRef.current = true
    setIsSubmitting(true)
    setActionTargetId(`mod-${ev.id}-${code}`)

    try {
      const res = await actualizarModalidadesEventoAction(ev.id, nuevas)
      if (res.success) {
        toast.success(
          `${MODALIDADES_LABELS[code]} ${
            estaActiva ? 'desactivada' : 'activada'
          }.`
        )
        router.refresh()
      } else {
        toast.error(res.error || 'Error al actualizar modalidad.')
      }
    } catch {
      toast.error('Error de conexión al cambiar modalidad.')
    } finally {
      setIsSubmitting(false)
      setActionTargetId(null)
      submitLockRef.current = false
    }
  }

  const handleToggleTablaLiberada = async (ev: Evento) => {
    if (submitLockRef.current || isSubmitting) return

    submitLockRef.current = true
    setIsSubmitting(true)
    setActionTargetId(`tabla-${ev.id}`)

    const nuevoValor = !ev.tabla_liberada
    try {
      const res = await toggleTablaLiberadaEventoAction(ev.id, nuevoValor)
      if (res.success) {
        toast.success(
          nuevoValor
            ? 'Ranking oficial publicado para los atletas.'
            : 'Ranking oficial ocultado (modo privado).'
        )
        router.refresh()
      } else {
        toast.error(res.error || 'Error al cambiar visibilidad.')
      }
    } catch {
      toast.error('Error de red.')
    } finally {
      setIsSubmitting(false)
      setActionTargetId(null)
      submitLockRef.current = false
    }
  }

  // Filtrado de eventos: oculta ARCHIVADO en la vista 'TODOS' salvo que el filtro sea explícitamente 'ARCHIVADO'
  const eventosFiltrados = useMemo(() => {
    return eventos.filter((ev) => {
      if (filtroEstado === 'TODOS') {
        if (ev.estado === 'ARCHIVADO') return false
      } else if (ev.estado !== filtroEstado) {
        return false
      }

      if (filtroTipo !== 'TODOS' && ev.tipo !== filtroTipo) return false

      if (busqueda.trim()) {
        const q = busqueda.toLowerCase().trim()
        const matchNombre = ev.nombre.toLowerCase().includes(q)
        const matchDesc = ev.descripcion?.toLowerCase().includes(q) || false
        return matchNombre || matchDesc
      }
      return true
    })
  }, [eventos, filtroTipo, filtroEstado, busqueda])

  // Contadores de resumen (excluyendo archivados para métricas activas)
  const eventosNoArchivados = eventos.filter((e) => e.estado !== 'ARCHIVADO')
  const totalTests = eventosNoArchivados.filter((e) => e.tipo === 'TEST').length
  const totalSimulacros = eventosNoArchivados.filter(
    (e) => e.tipo === 'SIMULACRO'
  ).length
  const totalAbiertos = eventosNoArchivados.filter(
    (e) => e.estado === 'INSCRIPCIONES_ABIERTAS'
  ).length
  const totalArchivados = eventos.filter((e) => e.estado === 'ARCHIVADO').length

  return (
    <div className="space-y-6">
      {/* 1. Resumen Bento y Botones de Creación Rápida */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <div className="lg:col-span-2 relative overflow-hidden rounded-3xl bg-zinc-950/85 border border-white/10 p-6 shadow-2xl flex flex-col justify-between gap-4">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-[#02D7E5] to-transparent opacity-80" />
          <div className="space-y-1.5">
            <span className="text-[10px] font-bold uppercase tracking-widest text-[#02D7E5]">
              Arquitectura Multi-Evento
            </span>
            <h2 className="text-2xl font-bold text-white tracking-tight">
              Creador y Gestor de Eventos
            </h2>
            <p className="text-xs text-zinc-400">
              Administra N Tests y N Simulacros de forma independiente. Parametriza heats, edita, archiva o entra al Centro de Mando de cada evento.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => abrirModalCrear('SIMULACRO')}
              disabled={isSubmitting}
              className="px-5 py-3 rounded-2xl bg-[#02D7E5] hover:bg-[#02D7E5]/90 text-black font-extrabold text-xs shadow-lg shadow-[#02D7E5]/25 flex items-center gap-2 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
            >
              <PlusCircle className="w-4 h-4 text-black" />
              <span>Crear Nuevo Simulacro</span>
            </button>

            <button
              type="button"
              onClick={() => abrirModalCrear('TEST')}
              disabled={isSubmitting}
              className="px-5 py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 text-black font-extrabold text-xs shadow-lg shadow-amber-400/20 flex items-center gap-2 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
            >
              <Timer className="w-4 h-4 text-black" />
              <span>Crear Nuevo Test Oficial</span>
            </button>
          </div>
        </div>

        {/* Métricas rápidas */}
        <div className="rounded-3xl bg-zinc-950/80 border border-white/10 p-5 flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
              Eventos Activos / Históricos
            </span>
            <Layers className="w-4 h-4 text-[#02D7E5]" />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3 rounded-2xl bg-zinc-900/70 border border-zinc-800">
              <span className="text-[10px] font-bold text-amber-400 uppercase block">
                Tests
              </span>
              <span className="text-2xl font-bold text-white">{totalTests}</span>
            </div>
            <div className="p-3 rounded-2xl bg-zinc-900/70 border border-zinc-800">
              <span className="text-[10px] font-bold text-[#02D7E5] uppercase block">
                Simulacros
              </span>
              <span className="text-2xl font-bold text-white">
                {totalSimulacros}
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-3xl bg-zinc-950/80 border border-white/10 p-5 flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
              Convocatorias Abiertas
            </span>
            <Unlock className="w-4 h-4 text-emerald-400" />
          </div>
          <div>
            <span className="text-3xl font-bold text-emerald-400">
              {totalAbiertos}
            </span>
            <p className="text-[11px] text-zinc-400 mt-1">
              Visibles para inscripción en el portal del atleta.
            </p>
          </div>
        </div>
      </div>

      {/* 2. Barra de Filtros y Buscador */}
      <div className="p-4 md:p-5 rounded-3xl bg-zinc-950/75 border border-white/10 backdrop-blur-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-zinc-500 mr-1 flex items-center gap-1">
            <Filter className="w-3.5 h-3.5 text-[#02D7E5]" />
            Tipo:
          </span>
          {(['TODOS', 'SIMULACRO', 'TEST'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setFiltroTipo(t)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                filtroTipo === t
                  ? 'bg-[#02D7E5] text-black shadow-md shadow-[#02D7E5]/20'
                  : 'bg-zinc-900 text-zinc-400 hover:text-white border border-white/5'
              }`}
            >
              {t === 'TODOS'
                ? 'Todos'
                : t === 'SIMULACRO'
                ? 'Simulacros'
                : 'Tests'}
            </button>
          ))}

          <div className="h-5 w-px bg-zinc-800 mx-1 hidden sm:block" />

          {(
            [
              'TODOS',
              'INSCRIPCIONES_ABIERTAS',
              'INSCRIPCIONES_CERRADAS',
              'FINALIZADO',
              'BORRADOR',
              'ARCHIVADO',
            ] as const
          ).map((est) => {
            const isArchivadoTab = est === 'ARCHIVADO'
            return (
              <button
                key={est}
                type="button"
                onClick={() => setFiltroEstado(est)}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1 ${
                  filtroEstado === est
                    ? isArchivadoTab
                      ? 'bg-red-500 text-white'
                      : 'bg-white text-black'
                    : 'bg-zinc-900/80 text-zinc-400 hover:text-white border border-white/5'
                }`}
              >
                {isArchivadoTab && <Archive className="w-3 h-3" />}
                <span>
                  {est === 'TODOS'
                    ? 'Activos / Históricos'
                    : isArchivadoTab
                    ? `Archivados (${totalArchivados})`
                    : ESTADOS_OPERATIVOS.find((c) => c.value === est)
                        ?.shortLabel || est}
                </span>
              </button>
            )
          })}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar evento por nombre..."
            className="w-full pl-9 pr-4 py-2 bg-zinc-900/90 border border-white/10 rounded-xl text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#02D7E5]"
          />
        </div>
      </div>

      {/* 3. Listado de Tarjetas de Eventos Parametrizables */}
      {eventosFiltrados.length === 0 ? (
        <div className="p-12 rounded-3xl bg-zinc-950/70 border border-white/10 text-center space-y-3">
          <Calendar className="w-10 h-10 text-zinc-600 mx-auto" />
          <h3 className="text-lg font-bold text-white">
            No hay eventos para este filtro
          </h3>
          <p className="text-xs text-zinc-400 max-w-md mx-auto">
            {filtroEstado === 'ARCHIVADO'
              ? 'No tienes ningún evento archivado actualmente.'
              : 'Crea un nuevo Test o Simulacro con el botón superior para habilitar inscripciones y rankings con precisión de milisegundos.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5">
          {eventosFiltrados.map((ev) => {
            const estadoObj =
              ESTADOS_OPERATIVOS.find((e) => e.value === ev.estado) ||
              ESTADOS_OPERATIVOS[0]
            const modalidadesEvento = Array.isArray(ev.modalidades_activas)
              ? ev.modalidades_activas
              : []
            const heatsDefinidos = Array.isArray(ev.configuracion_heats)
              ? ev.configuracion_heats.length
              : 0
            const inscritosList = inscripcionesPorEvento[ev.id] || []
            const totalConTiempo = inscritosList.filter(
              (i) => typeof i.tiempo_ms === 'number' && i.tiempo_ms > 0
            ).length
            const esArchivado = ev.estado === 'ARCHIVADO'

            return (
              <div
                key={ev.id}
                className="group rounded-3xl bg-zinc-950/85 border border-white/10 hover:border-[#02D7E5]/40 p-6 shadow-2xl space-y-5 transition-all"
              >
                {/* Fila Superior: Badges de Estado + Título Clickeable + Acciones Claras */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-white/5 pb-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-lg text-[10px] font-extrabold uppercase tracking-wider border ${
                          ev.tipo === 'TEST'
                            ? 'bg-amber-400/15 text-amber-300 border-amber-400/30'
                            : 'bg-[#02D7E5]/15 text-[#02D7E5] border-[#02D7E5]/30'
                        }`}
                      >
                        {ev.tipo === 'TEST' ? 'TEST OFICIAL' : 'SIMULACRO HYROX'}
                      </span>

                      <span
                        className={`px-2.5 py-0.5 rounded-lg text-[10px] font-bold uppercase border ${estadoObj.badgeClass}`}
                      >
                        {estadoObj.label}
                      </span>

                      {ev.tabla_liberada ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[10px] font-bold uppercase bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                          <Eye className="w-3 h-3" />
                          <span>Estado: Ranking Público</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[10px] font-bold uppercase bg-zinc-900 text-zinc-400 border border-zinc-800">
                          <EyeOff className="w-3 h-3" />
                          <span>Estado: Ranking Oculto</span>
                        </span>
                      )}

                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[10px] font-bold bg-amber-500/10 text-amber-300 border border-amber-500/20">
                        <Flame className="w-3 h-3" />
                        <span>{heatsDefinidos} Heats param.</span>
                      </span>

                      <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400 font-medium">
                        <Calendar className="w-3.5 h-3.5 text-[#02D7E5]" />
                        {formatFechaLegible(ev.fecha_evento)}
                      </span>
                    </div>

                    <Link
                      href={`/admin/eventos/${ev.id}`}
                      className="inline-block group-hover:text-[#02D7E5] transition-colors"
                    >
                      <h3 className="text-xl font-bold text-white group-hover:text-[#02D7E5] tracking-tight transition-colors">
                        {ev.nombre}
                      </h3>
                    </Link>
                    {ev.descripcion && (
                      <p className="text-xs text-zinc-400">{ev.descripcion}</p>
                    )}
                  </div>

                  {/* Acciones de Navegación, Visibilidad, Edición, Archivado y Eliminación */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleTablaLiberada(ev)}
                      disabled={isSubmitting}
                      className={`px-3.5 py-2.5 rounded-xl font-bold text-xs flex items-center gap-1.5 border transition-all cursor-pointer disabled:opacity-50 ${
                        ev.tabla_liberada
                          ? 'bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border-zinc-700'
                          : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-500/30'
                      }`}
                    >
                      {ev.tabla_liberada ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>Ocultar Ranking</span>
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5" />
                          <span>Mostrar Ranking</span>
                        </>
                      )}
                    </button>

                    {/* Editar */}
                    <button
                      type="button"
                      onClick={() => abrirModalEditar(ev)}
                      disabled={isSubmitting}
                      className="p-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-zinc-800 transition-colors cursor-pointer"
                      title="Editar evento y estructura de heats"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>

                    {/* Archivar / Restaurar */}
                    {esArchivado ? (
                      <button
                        type="button"
                        onClick={() => handleCambioEstadoRapido(ev, 'BORRADOR')}
                        disabled={isSubmitting}
                        className="p-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 transition-colors cursor-pointer"
                        title="Restaurar evento archivado a Borrador"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleCambioEstadoRapido(ev, 'ARCHIVADO')}
                        disabled={isSubmitting}
                        className="p-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-amber-300 border border-zinc-800 transition-colors cursor-pointer"
                        title="Archivar evento (ocultar de vista activa y portal de atletas)"
                      >
                        <Archive className="w-4 h-4" />
                      </button>
                    )}

                    {/* Eliminar */}
                    <button
                      type="button"
                      onClick={() => setEventoAEliminar(ev)}
                      disabled={isSubmitting}
                      className="p-2.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/25 transition-colors cursor-pointer"
                      title="Eliminar evento permanentemente"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>

                    {/* CTA Principal: Navegar al Centro de Mando del Evento */}
                    <Link
                      href={`/admin/eventos/${ev.id}`}
                      className="px-5 py-2.5 rounded-xl bg-[#02D7E5] hover:bg-[#02D7E5]/90 text-black font-extrabold text-xs shadow-lg shadow-[#02D7E5]/20 flex items-center gap-2 active:scale-95 transition-all"
                    >
                      <span>Gestionar Evento</span>
                      <ArrowRight className="w-4 h-4 text-black" />
                    </Link>
                  </div>
                </div>

                {/* Fila Media: Switches/Checkboxes de Modalidades Activas + Cambio Rápido de Estado */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="p-4 rounded-2xl bg-zinc-900/50 border border-zinc-800/80 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                        Modalidades Habilitadas (Click para activar/desactivar)
                      </span>
                      <span className="text-[10px] font-bold text-[#02D7E5]">
                        {modalidadesEvento.length} activa(s)
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {MODALIDADES_EVENTO.map((mod) => {
                        const activa = modalidadesEvento.includes(mod.code)
                        const isTarget =
                          actionTargetId === `mod-${ev.id}-${mod.code}`
                        return (
                          <button
                            key={mod.code}
                            type="button"
                            onClick={() =>
                              handleToggleModalidadDirecto(ev, mod.code)
                            }
                            disabled={isSubmitting}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all cursor-pointer disabled:opacity-50 ${
                              activa
                                ? 'bg-[#02D7E5]/15 text-[#02D7E5] border-[#02D7E5]/40 shadow-sm'
                                : 'bg-zinc-950/60 text-zinc-500 border-zinc-800 hover:text-zinc-300'
                            }`}
                          >
                            <span
                              className={`w-3.5 h-3.5 rounded flex items-center justify-center ${
                                activa
                                  ? 'bg-[#02D7E5] text-black'
                                  : 'bg-zinc-800 text-transparent'
                              }`}
                            >
                              <Check className="w-2.5 h-2.5 stroke-[3]" />
                            </span>
                            <span>{mod.shortLabel}</span>
                            {isTarget && (
                              <span className="w-2 h-2 rounded-full bg-[#02D7E5] animate-ping" />
                            )}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  {/* Selector Rápido de Estado del Evento */}
                  <div className="p-4 rounded-2xl bg-zinc-900/50 border border-zinc-800/80 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                        Control Rápido de Estado e Inscripciones
                      </span>
                      <div className="flex items-center gap-3 text-[10px] font-bold text-zinc-300">
                        <span className="flex items-center gap-1">
                          <Users className="w-3 h-3 text-[#02D7E5]" />
                          {inscritosList.length} inscrito(s)
                        </span>
                        <span className="flex items-center gap-1 text-emerald-400">
                          <Timer className="w-3 h-3" />
                          {totalConTiempo} tiempo(s)
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {ESTADOS_OPERATIVOS.filter(
                        (st) => st.value !== 'ARCHIVADO'
                      ).map((st) => {
                        const isCurrent = ev.estado === st.value
                        return (
                          <button
                            key={st.value}
                            type="button"
                            onClick={() =>
                              handleCambioEstadoRapido(ev, st.value)
                            }
                            disabled={isSubmitting || isCurrent}
                            className={`px-2.5 py-2 rounded-xl text-[11px] font-bold border text-center transition-all cursor-pointer disabled:cursor-default ${
                              isCurrent
                                ? 'bg-[#02D7E5] text-black border-[#02D7E5] shadow-md shadow-[#02D7E5]/20 font-extrabold'
                                : 'bg-zinc-950/80 text-zinc-400 border-zinc-800 hover:text-white hover:border-zinc-700 disabled:opacity-50'
                            }`}
                          >
                            {st.shortLabel}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* MODAL LATERAL DERECHO 1: CREAR / EDITAR EVENTO + PARAMETRIZADOR DE HEATS */}
      <ModalLateralDerecho
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        disabledClose={isSubmitting}
        maxWidthClass="max-w-lg sm:max-w-xl"
        subtitulo="Configuración Multi-Evento"
        titulo={editingEvento ? 'Editar Evento y Heats' : 'Crear Nuevo Evento'}
        icono={
          tipo === 'TEST' ? (
            <Timer className="w-5 h-5" />
          ) : (
            <Flame className="w-5 h-5" />
          )
        }
        footer={
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              disabled={isSubmitting}
              className="flex-1 py-3 rounded-2xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-bold text-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="form-evento-admin"
              disabled={isSubmitting}
              className="flex-[2] py-3 rounded-2xl bg-[#02D7E5] hover:bg-[#02D7E5]/90 text-black font-extrabold text-xs shadow-lg shadow-[#02D7E5]/25 transition-all cursor-pointer disabled:opacity-50"
            >
              {isSubmitting
                ? 'Guardando...'
                : editingEvento
                ? 'Guardar Cambios'
                : 'Crear Evento Oficial'}
            </button>
          </div>
        }
      >
        <form
          id="form-evento-admin"
          onSubmit={handleGuardarEvento}
          className="space-y-5"
        >
          {/* Tipo de Evento: TEST vs SIMULACRO */}
          <div>
            <label className="text-[11px] font-bold text-zinc-300 uppercase block mb-2">
              Tipo de Evento
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setTipo('SIMULACRO')}
                className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                  tipo === 'SIMULACRO'
                    ? 'bg-[#02D7E5]/15 border-[#02D7E5] text-white shadow-lg shadow-[#02D7E5]/10'
                    : 'bg-zinc-900/60 border-zinc-800 text-zinc-400 hover:text-white'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <Flame
                    className={`w-4 h-4 ${
                      tipo === 'SIMULACRO' ? 'text-[#02D7E5]' : 'text-zinc-500'
                    }`}
                  />
                  {tipo === 'SIMULACRO' && (
                    <span className="text-[10px] font-extrabold text-[#02D7E5]">
                      ACTIVO
                    </span>
                  )}
                </div>
                <p className="text-xs font-bold">Simulacro Oficial</p>
                <p className="text-[10px] text-zinc-400 mt-0.5">
                  Competición completa con heats, dorsales y categorías.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setTipo('TEST')}
                className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                  tipo === 'TEST'
                    ? 'bg-amber-400/15 border-amber-400 text-white shadow-lg shadow-amber-400/10'
                    : 'bg-zinc-900/60 border-zinc-800 text-zinc-400 hover:text-white'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <Timer
                    className={`w-4 h-4 ${
                      tipo === 'TEST' ? 'text-amber-400' : 'text-zinc-500'
                    }`}
                  />
                  {tipo === 'TEST' && (
                    <span className="text-[10px] font-extrabold text-amber-400">
                      ACTIVO
                    </span>
                  )}
                </div>
                <p className="text-xs font-bold">Test Oficial</p>
                <p className="text-[10px] text-zinc-400 mt-0.5">
                  Control técnico de rendimiento y marca personal (PR).
                </p>
              </button>
            </div>
          </div>

          {/* Nombre y Fecha */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-bold text-zinc-300 uppercase block mb-1.5">
                Nombre del Evento *
              </label>
              <input
                type="text"
                required
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder={
                  tipo === 'TEST'
                    ? 'Ej. Test Oficial #5'
                    : 'Ej. Simulacro Hyrox Edición II'
                }
                className="w-full px-3.5 py-2.5 bg-zinc-900 border border-zinc-800 rounded-xl text-white text-xs placeholder-zinc-500 focus:outline-none focus:border-[#02D7E5]"
              />
            </div>

            <div>
              <label className="text-[11px] font-bold text-zinc-300 uppercase block mb-1.5">
                Fecha y Hora del Evento
              </label>
              <input
                type="datetime-local"
                value={fechaEvento}
                onChange={(e) => setFechaEvento(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-zinc-900 border border-zinc-800 rounded-xl text-white text-xs focus:outline-none focus:border-[#02D7E5]"
              />
            </div>
          </div>

          {/* Estado de Inscripciones */}
          <div>
            <label className="text-[11px] font-bold text-zinc-300 uppercase block mb-1.5">
              Estado del Evento
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {ESTADOS_OPERATIVOS.map((st) => (
                <button
                  key={st.value}
                  type="button"
                  onClick={() => setEstado(st.value)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold border text-left flex items-center justify-between transition-all cursor-pointer ${
                    estado === st.value
                      ? 'bg-[#02D7E5]/15 border-[#02D7E5] text-[#02D7E5]'
                      : 'bg-zinc-900/70 border-zinc-800 text-zinc-400 hover:text-white'
                  }`}
                >
                  <span>{st.label}</span>
                  {estado === st.value && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
              ))}
            </div>
          </div>

          {/* Modalidades Permitidas */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[11px] font-bold text-zinc-300 uppercase">
                Modalidades Permitidas *
              </label>
              <span className="text-[10px] font-bold text-[#02D7E5]">
                {modalidadesActivas.length} seleccionada(s)
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {MODALIDADES_EVENTO.map((mod) => {
                const checked = modalidadesActivas.includes(mod.code)
                return (
                  <label
                    key={mod.code}
                    onClick={() => handleToggleModalidadForm(mod.code)}
                    className={`p-2.5 rounded-xl border flex items-center justify-between cursor-pointer transition-all select-none ${
                      checked
                        ? 'bg-[#02D7E5]/10 border-[#02D7E5]/50 text-white'
                        : 'bg-zinc-900/50 border-zinc-800 text-zinc-500 hover:text-zinc-300'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <div
                        className={`w-4 h-4 rounded flex items-center justify-center border ${
                          checked
                            ? 'bg-[#02D7E5] border-[#02D7E5] text-black'
                            : 'bg-zinc-950 border-zinc-700'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3 stroke-[3]" />}
                      </div>
                      <span className="text-xs font-bold">{mod.label}</span>
                    </div>
                  </label>
                )
              })}
            </div>
          </div>

          {/* Parametrización Opcional de Heats por Modalidad */}
          <div className="pt-2 border-t border-white/10">
            <label className="text-[11px] font-bold text-zinc-300 uppercase block mb-2">
              Estructura de Heats del Evento (Opcional al crear, editable luego)
            </label>
            <ConfiguradorHeats
              heats={configuracionHeatsForm}
              onChange={setConfiguracionHeatsForm}
              modalidadesPermitidas={modalidadesActivas}
              compact
            />
          </div>

          {/* Descripción */}
          <div>
            <label className="text-[11px] font-bold text-zinc-300 uppercase block mb-1.5">
              Descripción / Notas del Evento (Opcional)
            </label>
            <textarea
              rows={2}
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              placeholder="Detalles de pista, requisitos o información para los atletas..."
              className="w-full px-3.5 py-2.5 bg-zinc-900 border border-zinc-800 rounded-xl text-white text-xs placeholder-zinc-500 focus:outline-none focus:border-[#02D7E5] resize-none"
            />
          </div>
        </form>
      </ModalLateralDerecho>

      {/* MODAL LATERAL DERECHO 2: CONFIRMACIÓN DE ELIMINACIÓN DE EVENTO */}
      <ModalLateralDerecho
        isOpen={Boolean(eventoAEliminar)}
        onClose={() => setEventoAEliminar(null)}
        disabledClose={isSubmitting}
        subtitulo="Acción Irreversible"
        titulo="Eliminar Evento"
        icono={<AlertTriangle className="w-5 h-5 text-red-400" />}
        footer={
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setEventoAEliminar(null)}
              disabled={isSubmitting}
              className="flex-1 py-3 rounded-2xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-bold text-xs cursor-pointer disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleConfirmarEliminar}
              disabled={isSubmitting}
              className="flex-[2] py-3 rounded-2xl bg-red-500 hover:bg-red-400 text-white font-extrabold text-xs shadow-lg shadow-red-500/25 cursor-pointer disabled:opacity-50"
            >
              {isSubmitting
                ? 'Eliminando...'
                : 'Sí, Eliminar Evento Permanentemente'}
            </button>
          </div>
        }
      >
        {eventoAEliminar && (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 space-y-2">
              <p className="text-sm font-bold text-white">
                ¿Estás seguro de eliminar &quot;{eventoAEliminar.nombre}&quot;?
              </p>
              <p className="text-xs text-zinc-300 leading-relaxed">
                Esta acción eliminará permanentemente el evento, su configuración de heats, todas las inscripciones asociadas y los tiempos registrados en él.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-zinc-900/80 border border-zinc-800 text-xs text-zinc-400">
              💡 <strong className="text-zinc-200">Consejo:</strong> Si solo deseas ocultar el evento sin perder sus datos históricos, puedes usar la opción{' '}
              <strong className="text-amber-300">Archivar</strong> en lugar de eliminarlo.
            </div>
          </div>
        )}
      </ModalLateralDerecho>
    </div>
  )
}
