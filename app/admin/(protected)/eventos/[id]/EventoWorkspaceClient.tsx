'use client'

import React, { useState, useRef, useMemo, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import toast from 'react-hot-toast'
import {
  ArrowLeft,
  Calendar,
  Flame,
  Timer,
  Trophy,
  Users,
  User,
  Search,
  CheckCircle2,
  Pencil,
  Loader2,
  Eye,
  EyeOff,
  Play,
  Lock,
  Sparkles,
  PlusCircle,
  Check,
  Edit3,
  AlertCircle,
  Medal,
  TrendingDown,
  TrendingUp,
  Minus,
  Archive,
  Trash2,
  AlertTriangle,
  RotateCcw,
  Clock,
  GripVertical,
  PanelRightOpen,
  PanelRightClose,
  X,
  Settings2,
} from 'lucide-react'
import {
  ConfiguracionHeat,
  Evento,
  EstadoEvento,
  ModalidadEvento,
  TipoEvento,
  MODALIDADES_EVENTO,
  MODALIDADES_LABELS,
} from '@/src/types'
import {
  actualizarEventoAction,
  cambiarEstadoEventoAction,
  actualizarModalidadesEventoAction,
  toggleTablaLiberadaEventoAction,
  toggleHeatsLiberadosEventoAction,
  registrarTiempoEventoMsAction,
  guardarParticipanteEventoAdminAction,
  autoAsignarHeatsPorEventoAction,
  guardarConfiguracionHeatsEventoAction,
  eliminarEventoAction,
} from '../actions'
import {
  formatMsToTime,
  formatDiffMs,
  formatInputMaskHHMMSSmmm,
  formatHora12h,
  formatFechaEvento12h,
  FechaHoraCaracasParts,
  extractFechaHoraCaracas,
  buildVenezuelaTimestamp,
} from '@/src/utils/time'
import ModalLateralDerecho from '@/components/admin/ModalLateralDerecho'
import ConfiguradorHeats from '@/components/admin/ConfiguradorHeats'
import SelectorHora12h from '@/components/admin/SelectorHora12h'
import SelectorFechaHoraVenezuela from '@/components/admin/SelectorFechaHoraVenezuela'
import InlineTiempoCell from '@/components/admin/InlineTiempoCell'
import { useAdminLayout } from '../../components/AdminLayoutContext'

export interface ParticipanteWorkspaceItem {
  id: string
  equipoId?: string | null
  usuarioId: string
  partnerUsuarioId?: string | null
  nombres: string
  cedula?: string
  partnerCedula?: string
  cedulasTexto?: string
  email?: string
  dorsal: string | null
  partnerNombres: string | null
  modalidad: ModalidadEvento
  categoriaNombre: string
  categoriaTipo: 'individual' | 'dupla'
  heatAsignado: string | null
  salidaAsignada: string | null
  promedioMs: number
  promedioFormato: string
  tiempoMs: number | null
  tiempoFormato: string | null
  diferenciaMs: number | null
  diferenciaTexto: string
}

export interface AtletaDirectorioSimple {
  id: string
  nombres: string
  cedula?: string
  email?: string
}

interface EventoWorkspaceClientProps {
  evento: Evento
  participantes: ParticipanteWorkspaceItem[]
  directorioAtletas: AtletaDirectorioSimple[]
}

type WorkspaceTab = 'RESUMEN' | 'HEATS' | 'TIEMPOS' | 'LEADERBOARD'

const ESTADOS_CONFIG: {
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
    shortLabel: 'En Curso / Cerradas',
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

/**
 * Fila independiente de toma de tiempos en vivo (HH:MM:SS.mmm -> tiempo_ms)
 */
interface AtletaTiempoRowProps {
  participante: ParticipanteWorkspaceItem
  index: number
  eventoId: string
  pistaHabilitada: boolean
  onSaved?: () => void
}

function AtletaTiempoRow({
  participante,
  index,
  eventoId,
  pistaHabilitada,
  onSaved,
}: AtletaTiempoRowProps) {
  const [val, setVal] = useState<string>(participante.tiempoFormato || '')
  const [tiempoGuardado, setTiempoGuardado] = useState<string | null>(
    participante.tiempoFormato || null
  )
  const [isEditing, setIsEditing] = useState<boolean>(
    !participante.tiempoFormato
  )
  const [isSaving, setIsSaving] = useState<boolean>(false)
  const [lastSavedVal, setLastSavedVal] = useState<string>(
    participante.tiempoFormato || ''
  )
  const inputRef = useRef<HTMLInputElement>(null)
  const savingLockRef = useRef<boolean>(false)

  useEffect(() => {
    const nextFmt = participante.tiempoFormato || ''
    setVal(nextFmt)
    setTiempoGuardado(participante.tiempoFormato || null)
    setLastSavedVal(nextFmt)
    if (participante.tiempoFormato) {
      setIsEditing(false)
    }
  }, [participante.tiempoFormato])

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setVal(formatInputMaskHHMMSSmmm(e.target.value))
  }

  const handleAutoGuardar = async () => {
    if (!pistaHabilitada || savingLockRef.current || isSaving) return
    const limpio = val.trim()

    if (limpio === lastSavedVal && tiempoGuardado) {
      setIsEditing(false)
      return
    }

    if (!limpio) {
      if (tiempoGuardado) setIsEditing(false)
      return
    }

    savingLockRef.current = true
    setIsSaving(true)
    try {
      const res = await registrarTiempoEventoMsAction({
        eventoId,
        usuarioId: participante.usuarioId,
        equipoId: participante.equipoId || null,
        modalidad: participante.modalidad,
        tiempoTexto: limpio,
        dorsal: participante.dorsal,
        heatAsignado: participante.heatAsignado,
        partnerNombres: participante.partnerNombres,
      })

      if (res.success && res.formatted) {
        setTiempoGuardado(res.formatted)
        setLastSavedVal(res.formatted)
        setVal(res.formatted)
        setIsEditing(false)
        onSaved?.()
        toast.success(`${participante.nombres}: ${res.formatted}`, {
          id: `save-${participante.usuarioId}`,
          duration: 2000,
        })
      } else {
        toast.error(res.error || 'Formato inválido. Usa HH:MM:SS.mmm')
      }
    } catch {
      toast.error('Error de conexión al guardar tiempo.')
    } finally {
      setIsSaving(false)
      savingLockRef.current = false
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.currentTarget.blur()
    } else if (e.key === 'Escape') {
      setVal(lastSavedVal)
      if (tiempoGuardado) setIsEditing(false)
    }
  }

  const activarEdicion = () => {
    if (!pistaHabilitada) return
    setIsEditing(true)
    setTimeout(() => {
      inputRef.current?.focus()
      inputRef.current?.select()
    }, 40)
  }

  return (
    <div className="p-4 md:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-white/[0.02] transition-colors">
      <div className="flex items-center gap-3 min-w-0">
        <span className="w-6 text-xs font-bold text-zinc-500 text-center">
          #{index + 1}
        </span>

        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            {participante.dorsal ? (
              <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-mono font-bold bg-[#02D7E5]/15 text-[#02D7E5] border border-[#02D7E5]/40 shadow-sm shrink-0">
                #{participante.dorsal}
              </span>
            ) : (
              <span className="inline-flex items-center px-1.5 py-0.5 rounded-lg text-[10px] font-mono font-semibold bg-zinc-800 text-zinc-500 border border-zinc-700/50 shrink-0">
                S/D
              </span>
            )}
            <p className="font-bold text-sm text-white truncate">
              {participante.nombres}
              {participante.partnerNombres && (
                <span className="text-[#02D7E5] font-semibold text-xs ml-1.5">
                  & {participante.partnerNombres}
                </span>
              )}
            </p>
            <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-[10px] font-bold bg-[#02D7E5]/10 text-[#02D7E5] border border-[#02D7E5]/30 tracking-wide uppercase shrink-0">
              {MODALIDADES_LABELS[participante.modalidad] ||
                participante.categoriaNombre}
            </span>
          </div>

          <div className="flex items-center gap-2.5 text-xs text-zinc-400">
            {(participante.cedulasTexto || participante.cedula) && (
              <span className="text-[11px] text-zinc-500">
                CI: {participante.cedulasTexto || participante.cedula}
              </span>
            )}
            {(participante.cedulasTexto || participante.cedula) && (
              <span className="text-[11px] text-zinc-600">•</span>
            )}
            <span className="text-[11px] text-zinc-400">
              Promedio previo:{' '}
              <strong className="text-zinc-300 font-mono font-bold">
                {participante.promedioFormato}
              </strong>
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
        {tiempoGuardado && !isEditing ? (
          <div className="flex items-center gap-2">
            <div className="px-3.5 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-mono font-bold text-xs tracking-wider flex items-center gap-2 shadow-sm">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>{tiempoGuardado}</span>
            </div>

            <button
              type="button"
              onClick={activarEdicion}
              disabled={!pistaHabilitada}
              className={`p-2 rounded-xl border transition-colors ${
                pistaHabilitada
                  ? 'bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white border-white/10 cursor-pointer'
                  : 'bg-zinc-900/50 text-zinc-600 border-zinc-800 cursor-not-allowed opacity-50'
              }`}
              title={pistaHabilitada ? 'Editar tiempo' : 'Pista bloqueada'}
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className="relative flex items-center">
            <input
              ref={inputRef}
              type="text"
              placeholder="HH:MM:SS.mmm"
              maxLength={12}
              value={val}
              onChange={handleChange}
              onBlur={handleAutoGuardar}
              onKeyDown={handleKeyDown}
              disabled={!pistaHabilitada || isSaving}
              className={`w-36 px-3 py-1.5 rounded-xl border text-center font-mono font-bold text-xs transition-all focus:outline-none ${
                !pistaHabilitada
                  ? 'bg-zinc-900/40 border-zinc-800 text-zinc-600 opacity-60 cursor-not-allowed'
                  : isSaving
                  ? 'bg-zinc-900 border-[#02D7E5]/50 text-white animate-pulse'
                  : 'bg-zinc-900 border-white/20 text-white focus:border-[#02D7E5] focus:ring-1 focus:ring-[#02D7E5]'
              }`}
            />
            {isSaving && (
              <div className="absolute right-2.5 flex items-center pointer-events-none">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#02D7E5]" />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

interface TarjetaHeatRender {
  key: string
  nombre: string
  modalidadCode?: ModalidadEvento | null
  modalidadLabel: string
  capacidadMaxima: number
  horaSalida: string | null
  atletas: ParticipanteWorkspaceItem[]
}

export default function EventoWorkspaceClient({
  evento,
  participantes,
  directorioAtletas,
}: EventoWorkspaceClientProps) {
  const router = useRouter()
  const { isRightDockOpen, setRightDockOpen } = useAdminLayout()

  const [activeWorkspaceTab, setActiveWorkspaceTab] =
    useState<WorkspaceTab>('RESUMEN')

  // Estado optimista local de participantes para Drag & Drop instantáneo
  const [participantesLocal, setParticipantesLocal] =
    useState<ParticipanteWorkspaceItem[]>(participantes)

  useEffect(() => {
    setParticipantesLocal(participantes)
  }, [participantes])

  // Bloqueo anti-doble-clic general
  const [isSubmitting, setIsSubmitting] = useState(false)
  const submitLockRef = useRef<boolean>(false)

  // Bloqueo concurrente por atleta individual durante Drag & Drop
  const [savingAtletaIds, setSavingAtletaIds] = useState<Set<string>>(
    () => new Set()
  )
  const savingAtletaIdsRef = useRef<Set<string>>(new Set())

  // Estado local editable de la estructura de Heats parametrizada del evento
  const [heatsConfigLocal, setHeatsConfigLocal] = useState<ConfiguracionHeat[]>(
    Array.isArray(evento.configuracion_heats) ? evento.configuracion_heats : []
  )

  useEffect(() => {
    if (Array.isArray(evento.configuracion_heats)) {
      setHeatsConfigLocal(evento.configuracion_heats)
    }
  }, [evento.configuracion_heats])

  // --- PANELES LATERALES DE GESTIÓN DE HEATS ---
  // 1. Panel Bloqueante (40% ancho con backdrop oscuro): Editar Estructura de Heats
  const [modalEstructuraHeatsOpen, setModalEstructuraHeatsOpen] =
    useState(false)

  // 2. Panel Acoplable Full-Height (100vh, 30vw sin backdrop, colapsa Sidebar y comprime <main> completo)
  const [busquedaSinAsignar, setBusquedaSinAsignar] = useState('')
  const [filtroModalidadSinAsignar, setFiltroModalidadSinAsignar] =
    useState<string>('TODAS')

  const abrirPanelAsignacionManual = useCallback(() => {
    setRightDockOpen(true)
  }, [setRightDockOpen])

  const cerrarPanelAsignacionManual = useCallback(() => {
    setRightDockOpen(false)
  }, [setRightDockOpen])

  // Cerrar panel acoplable y restaurar Sidebar al cambiar de pestaña o desmontar la vista
  useEffect(() => {
    if (activeWorkspaceTab !== 'HEATS' && isRightDockOpen) {
      setRightDockOpen(false)
    }
  }, [activeWorkspaceTab, isRightDockOpen, setRightDockOpen])

  useEffect(() => {
    return () => {
      setRightDockOpen(false)
    }
  }, [setRightDockOpen])

  // --- MOTOR DE DRAG & DROP CON AUTO-SCROLL SUAVE ---
  const [draggingAtleta, setDraggingAtleta] =
    useState<ParticipanteWorkspaceItem | null>(null)
  const [dragOverTargetKey, setDragOverTargetKey] = useState<string | null>(
    null
  )
  const heatsScrollContainerRef = useRef<HTMLDivElement | null>(null)
  const rightDockScrollRef = useRef<HTMLDivElement | null>(null)
  const dragCursorXRef = useRef<number | null>(null)
  const dragCursorYRef = useRef<number | null>(null)
  const autoScrollRafRef = useRef<number | null>(null)

  // Confirmación cuando se suelta un atleta en un heat de otra modalidad
  const [confirmDropMismatch, setConfirmDropMismatch] = useState<{
    atleta: ParticipanteWorkspaceItem
    targetHeat: TarjetaHeatRender
  } | null>(null)

  // Loop de Auto-Scroll Suave mientras se arrastra un atleta cerca de los bordes superior o inferior
  useEffect(() => {
    if (!draggingAtleta) {
      if (autoScrollRafRef.current) {
        cancelAnimationFrame(autoScrollRafRef.current)
        autoScrollRafRef.current = null
      }
      dragCursorXRef.current = null
      dragCursorYRef.current = null
      return
    }

    const EDGE_THRESHOLD = 100 // px desde el borde superior o inferior
    const MAX_SPEED = 15 // px por frame

    const handleWindowDragOver = (e: DragEvent) => {
      dragCursorXRef.current = e.clientX
      dragCursorYRef.current = e.clientY
    }

    window.addEventListener('dragover', handleWindowDragOver)

    const tickAutoScroll = () => {
      const clientX = dragCursorXRef.current
      const clientY = dragCursorYRef.current
      if (clientY !== null) {
        const dockListEl = rightDockScrollRef.current
        const dockRect = dockListEl?.getBoundingClientRect()
        const isCursorInsideRightDock =
          isRightDockOpen &&
          dockRect &&
          clientX !== null &&
          clientX >= dockRect.left

        if (isCursorInsideRightDock && dockListEl && dockRect) {
          // Auto-scroll dentro de la lista del panel derecho fijo (100vh)
          if (
            clientY >= dockRect.top &&
            clientY <= dockRect.top + EDGE_THRESHOLD
          ) {
            const ratio =
              (EDGE_THRESHOLD - (clientY - dockRect.top)) / EDGE_THRESHOLD
            dockListEl.scrollTop -= Math.ceil(Math.max(2, ratio * MAX_SPEED))
          } else if (
            clientY <= dockRect.bottom &&
            clientY >= dockRect.bottom - EDGE_THRESHOLD
          ) {
            const ratio =
              (EDGE_THRESHOLD - (dockRect.bottom - clientY)) / EDGE_THRESHOLD
            dockListEl.scrollTop += Math.ceil(Math.max(2, ratio * MAX_SPEED))
          }
        } else {
          // Auto-scroll sobre el contenedor central (<main>)
          const mainEl =
            heatsScrollContainerRef.current?.closest('main') ||
            document.querySelector('main')
          const viewportHeight = window.innerHeight
          if (clientY < EDGE_THRESHOLD + 40) {
            const ratio = Math.min(
              1,
              (EDGE_THRESHOLD + 40 - clientY) / EDGE_THRESHOLD
            )
            const delta = Math.ceil(Math.max(3, ratio * MAX_SPEED))
            if (mainEl) mainEl.scrollTop -= delta
            else window.scrollBy(0, -delta)
          } else if (clientY > viewportHeight - EDGE_THRESHOLD) {
            const ratio = Math.min(
              1,
              (clientY - (viewportHeight - EDGE_THRESHOLD)) / EDGE_THRESHOLD
            )
            const delta = Math.ceil(Math.max(3, ratio * MAX_SPEED))
            if (mainEl) mainEl.scrollTop += delta
            else window.scrollBy(0, delta)
          }
        }
      }
      autoScrollRafRef.current = requestAnimationFrame(tickAutoScroll)
    }

    autoScrollRafRef.current = requestAnimationFrame(tickAutoScroll)

    return () => {
      window.removeEventListener('dragover', handleWindowDragOver)
      if (autoScrollRafRef.current) {
        cancelAnimationFrame(autoScrollRafRef.current)
        autoScrollRafRef.current = null
      }
    }
  }, [draggingAtleta, isRightDockOpen])

  // Ejecución optimista + persistencia idempotente de asignación/desasignación de Heat
  const ejecutarAsignacionHeatOptimista = async (
    atleta: ParticipanteWorkspaceItem,
    nuevoHeatNombre: string | null,
    nuevaHoraSalida: string | null
  ) => {
    if (savingAtletaIdsRef.current.has(atleta.usuarioId)) return

    const heatPrevio = atleta.heatAsignado
    const salidaPrevia = atleta.salidaAsignada
    if ((heatPrevio || null) === (nuevoHeatNombre || null)) return

    const horaFormateada = nuevaHoraSalida
      ? formatHora12h(nuevaHoraSalida)
      : null

    // 1. Bloquear acciones concurrentes sobre este atleta
    savingAtletaIdsRef.current.add(atleta.usuarioId)
    setSavingAtletaIds(new Set(savingAtletaIdsRef.current))

    // 2. Actualización Optimista Instantánea en UI
    setParticipantesLocal((prev) =>
      prev.map((p) =>
        p.usuarioId === atleta.usuarioId
          ? {
              ...p,
              heatAsignado: nuevoHeatNombre,
              salidaAsignada: horaFormateada,
            }
          : p
      )
    )

    try {
      const res = await guardarParticipanteEventoAdminAction({
        eventoId: evento.id,
        usuarioId: atleta.usuarioId,
        equipoId: atleta.equipoId || null,
        modalidad: atleta.modalidad,
        dorsal: atleta.dorsal,
        heatAsignado: nuevoHeatNombre,
        salidaAsignada: horaFormateada,
        partnerNombres: atleta.partnerNombres,
      })

      if (res.success) {
        toast.success(
          nuevoHeatNombre
            ? `${atleta.nombres} → ${nuevoHeatNombre}`
            : `${atleta.nombres} devuelto a Sin Asignar`,
          { id: `dnd-${atleta.usuarioId}`, duration: 2000 }
        )
        router.refresh()
      } else {
        // Rollback si falla
        setParticipantesLocal((prev) =>
          prev.map((p) =>
            p.usuarioId === atleta.usuarioId
              ? { ...p, heatAsignado: heatPrevio, salidaAsignada: salidaPrevia }
              : p
          )
        )
        toast.error(res.error || 'No se pudo guardar la asignación del heat.')
      }
    } catch {
      setParticipantesLocal((prev) =>
        prev.map((p) =>
          p.usuarioId === atleta.usuarioId
            ? { ...p, heatAsignado: heatPrevio, salidaAsignada: salidaPrevia }
            : p
        )
      )
      toast.error('Error de red al mover atleta.')
    } finally {
      savingAtletaIdsRef.current.delete(atleta.usuarioId)
      setSavingAtletaIds(new Set(savingAtletaIdsRef.current))
    }
  }

  // Handler al soltar un atleta sobre una tarjeta de Heat
  const handleDropOnHeatCard = (targetHeat: TarjetaHeatRender) => {
    setDragOverTargetKey(null)
    if (!draggingAtleta) return
    const atleta = draggingAtleta
    setDraggingAtleta(null)

    if (atleta.heatAsignado === targetHeat.nombre) return

    // Validar capacidad máxima del heat
    const capMax = targetHeat.capacidadMaxima || 10
    if (targetHeat.atletas.length >= capMax) {
      toast.error(
        `El ${targetHeat.nombre} está lleno (${capMax}/${capMax} cupos).`
      )
      return
    }

    // Validar coincidencia de modalidad (si difiere, solicitar confirmación en modal lateral)
    if (
      targetHeat.modalidadCode &&
      targetHeat.modalidadCode !== atleta.modalidad
    ) {
      setConfirmDropMismatch({ atleta, targetHeat })
      return
    }

    ejecutarAsignacionHeatOptimista(
      atleta,
      targetHeat.nombre,
      targetHeat.horaSalida
    )
  }

  // Handler al soltar un atleta de vuelta en el panel de "Sin Asignar"
  const handleDropOnUnassignedPanel = () => {
    setDragOverTargetKey(null)
    if (!draggingAtleta) return
    const atleta = draggingAtleta
    setDraggingAtleta(null)

    if (!atleta.heatAsignado) return
    ejecutarAsignacionHeatOptimista(atleta, null, null)
  }

  // Buscadores y filtros internos de otras pestañas
  const [busquedaInscritos, setBusquedaInscritos] = useState('')
  const [filtroModalidadInscritos, setFiltroModalidadInscritos] =
    useState<string>('TODAS')
  const [selectedHeatTiempos, setSelectedHeatTiempos] =
    useState<string>('TODOS')
  const [busquedaTiempos, setBusquedaTiempos] = useState('')
  const [activeLeaderboardTab, setActiveLeaderboardTab] =
    useState<string>('overall_individual')
  const [busquedaLeaderboard, setBusquedaLeaderboard] = useState('')

  // Modal Lateral Derecho 1: Editar Parámetros Completos del Evento
  const [drawerEditarEvento, setDrawerEditarEvento] = useState(false)
  const [editNombre, setEditNombre] = useState(evento.nombre)
  const [editTipo, setEditTipo] = useState<TipoEvento>(evento.tipo)
  const [editEstado, setEditEstado] = useState<EstadoEvento>(evento.estado)
  const [editFechaHoraVe, setEditFechaHoraVe] =
    useState<FechaHoraCaracasParts>(() =>
      extractFechaHoraCaracas(evento.fecha_evento)
    )

  useEffect(() => {
    setEditFechaHoraVe(extractFechaHoraCaracas(evento.fecha_evento))
  }, [evento.fecha_evento])
  const [editDescripcion, setEditDescripcion] = useState(
    evento.descripcion || ''
  )
  const [editModalidades, setEditModalidades] = useState<ModalidadEvento[]>(
    Array.isArray(evento.modalidades_activas) &&
      evento.modalidades_activas.length > 0
      ? evento.modalidades_activas
      : ['INDIVIDUAL_M', 'INDIVIDUAL_F']
  )

  // Modal Lateral Derecho 2: Inscribir / Editar Participante (o Dupla agrupada)
  const [drawerParticipanteOpen, setDrawerParticipanteOpen] = useState(false)
  const [partEquipoId, setPartEquipoId] = useState<string | null>(null)
  const [partUsuarioId, setPartUsuarioId] = useState('')
  const [partPartnerUsuarioId, setPartPartnerUsuarioId] = useState('')
  const [partModalidad, setPartModalidad] = useState<ModalidadEvento>(
    evento.modalidades_activas?.[0] || 'INDIVIDUAL_M'
  )
  const [partDorsal, setPartDorsal] = useState('')
  const [partHeat, setPartHeat] = useState('')
  const [partSalida, setPartSalida] = useState('')
  const [partPartner, setPartPartner] = useState('')

  // Modal Lateral Derecho 3: Confirmación de Eliminación Permanente del Evento
  const [drawerEliminarOpen, setDrawerEliminarOpen] = useState(false)

  const estadoObj =
    ESTADOS_CONFIG.find((e) => e.value === evento.estado) || ESTADOS_CONFIG[0]
  const modalidadesActivas = Array.isArray(evento.modalidades_activas)
    ? evento.modalidades_activas
    : []

  const esModoCorreccionPostPublicacion = evento.estado === 'FINALIZADO'

  const pistaHabilitada =
    evento.estado === 'INSCRIPCIONES_CERRADAS' ||
    evento.estado === 'FINALIZADO' ||
    (evento.tipo === 'TEST' && evento.estado !== 'ARCHIVADO')

  // --- ACCIONES DEL EVENTO CON LOCK ANTI-DOBLE-CLIC ---
  const handleCambioEstado = async (nuevoEstado: EstadoEvento) => {
    if (submitLockRef.current || isSubmitting || evento.estado === nuevoEstado)
      return
    submitLockRef.current = true
    setIsSubmitting(true)
    const toastId = toast.loading('Actualizando estado del evento...')
    try {
      const res = await cambiarEstadoEventoAction(evento.id, nuevoEstado)
      if (res.success) {
        toast.success(
          nuevoEstado === 'ARCHIVADO'
            ? 'Evento archivado y ocultado del portal del atleta.'
            : `Estado actualizado a ${nuevoEstado.replace(/_/g, ' ')}.`,
          { id: toastId }
        )
        router.refresh()
      } else {
        toast.error(res.error || 'Error al cambiar estado.', { id: toastId })
      }
    } catch {
      toast.error('Error de red.', { id: toastId })
    } finally {
      setIsSubmitting(false)
      submitLockRef.current = false
    }
  }

  const handleConfirmarEliminarEvento = async () => {
    if (submitLockRef.current || isSubmitting) return
    submitLockRef.current = true
    setIsSubmitting(true)
    const toastId = toast.loading(`Eliminando "${evento.nombre}"...`)
    try {
      const res = await eliminarEventoAction(evento.id)
      if (res.success) {
        toast.success('Evento eliminado permanentemente.', { id: toastId })
        setDrawerEliminarOpen(false)
        router.push('/admin/eventos')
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

  const handleToggleModalidadDirecto = async (code: ModalidadEvento) => {
    if (submitLockRef.current || isSubmitting) return
    const estaActiva = modalidadesActivas.includes(code)
    if (estaActiva && modalidadesActivas.length <= 1) {
      toast.error('El evento debe mantener al menos una modalidad activa.')
      return
    }
    const nuevas = estaActiva
      ? modalidadesActivas.filter((m) => m !== code)
      : [...modalidadesActivas, code]

    submitLockRef.current = true
    setIsSubmitting(true)
    try {
      const res = await actualizarModalidadesEventoAction(evento.id, nuevas)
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
      toast.error('Error de conexión.')
    } finally {
      setIsSubmitting(false)
      submitLockRef.current = false
    }
  }

  const handleToggleRankingPublico = async () => {
    if (submitLockRef.current || isSubmitting) return
    submitLockRef.current = true
    setIsSubmitting(true)
    const nuevoValor = !evento.tabla_liberada
    const toastId = toast.loading(
      nuevoValor
        ? 'Publicando ranking oficial a los atletas...'
        : 'Ocultando ranking oficial...'
    )
    try {
      const res = await toggleTablaLiberadaEventoAction(evento.id, nuevoValor)
      if (res.success) {
        toast.success(
          nuevoValor
            ? '¡Ranking oficial visible para los atletas!'
            : 'Ranking oficial ocultado (modo privado).',
          { id: toastId }
        )
        router.refresh()
      } else {
        toast.error(res.error || 'Error al actualizar visibilidad.', {
          id: toastId,
        })
      }
    } catch {
      toast.error('Error de conexión.', { id: toastId })
    } finally {
      setIsSubmitting(false)
      submitLockRef.current = false
    }
  }

  const handleToggleHeatsPublicos = async () => {
    if (submitLockRef.current || isSubmitting) return
    submitLockRef.current = true
    setIsSubmitting(true)
    const nuevoValor = !evento.heats_liberados
    try {
      const res = await toggleHeatsLiberadosEventoAction(evento.id, nuevoValor)
      if (res.success) {
        toast.success(
          nuevoValor
            ? 'Heats publicados a los atletas.'
            : 'Heats en modo borrador.'
        )
        router.refresh()
      } else {
        toast.error(res.error || 'Error al cambiar visibilidad de heats.')
      }
    } catch {
      toast.error('Error de red.')
    } finally {
      setIsSubmitting(false)
      submitLockRef.current = false
    }
  }

  // Guardar estructura de heats parametrizada en BD (y cerrar modal bloqueante 40vw)
  const handleGuardarConfiguracionHeats = async (
    nuevosHeats: ConfiguracionHeat[]
  ) => {
    if (submitLockRef.current || isSubmitting) return
    submitLockRef.current = true
    setIsSubmitting(true)
    const toastId = toast.loading('Guardando parametrización de Heats...')
    try {
      const res = await guardarConfiguracionHeatsEventoAction(
        evento.id,
        nuevosHeats
      )
      if (res.success) {
        setHeatsConfigLocal(res.configuracion_heats || nuevosHeats)
        toast.success('Estructura de Heats guardada correctamente.', {
          id: toastId,
        })
        setModalEstructuraHeatsOpen(false)
        router.refresh()
      } else {
        toast.error(res.error || 'Error al guardar estructura de heats.', {
          id: toastId,
        })
      }
    } catch {
      toast.error('Error de conexión.', { id: toastId })
    } finally {
      setIsSubmitting(false)
      submitLockRef.current = false
    }
  }

  // Auto-Asignar Heats respetando estrictamente la parametrización guardada
  const handleAutoAsignarHeats = async () => {
    if (submitLockRef.current || isSubmitting) return

    if (heatsConfigLocal.length === 0) {
      toast.error(
        'Primero haz clic en "Editar Estructura de Heats" para definir cuántos heats tendrá el evento.'
      )
      setModalEstructuraHeatsOpen(true)
      return
    }

    submitLockRef.current = true
    setIsSubmitting(true)
    const toastId = toast.loading(
      'Guardando reglas y auto-asignando atletas por modalidad y promedio...'
    )
    try {
      const saveRes = await guardarConfiguracionHeatsEventoAction(
        evento.id,
        heatsConfigLocal
      )
      if (!saveRes.success) {
        toast.error(
          saveRes.error || 'Error guardando la configuración de heats.',
          { id: toastId }
        )
        return
      }

      const res = await autoAsignarHeatsPorEventoAction(evento.id)
      if (res.success) {
        if (res.totalSinCupo && res.totalSinCupo > 0) {
          toast.success(
            `Asignados ${res.totalAsignados} atletas. Atención: ${
              res.totalSinCupo
            } quedaron Sin Heat por falta de cupos (${res.detalleSinCupo?.join(
              ', '
            )}).`,
            { id: toastId, duration: 5000 }
          )
        } else {
          toast.success(
            `¡${res.totalAsignados} atletas distribuidos en ${res.totalHeats} heats según tus reglas!`,
            { id: toastId }
          )
        }
        router.refresh()
      } else {
        toast.error(res.error || 'No se pudieron auto-asignar los heats.', {
          id: toastId,
        })
      }
    } catch {
      toast.error('Error de red.', { id: toastId })
    } finally {
      setIsSubmitting(false)
      submitLockRef.current = false
    }
  }

  const handleToggleEditModalidad = (code: ModalidadEvento) => {
    setEditModalidades((prev) => {
      if (prev.includes(code)) {
        if (prev.length <= 1) {
          toast.error('Debes mantener al menos una modalidad activa.')
          return prev
        }
        return prev.filter((m) => m !== code)
      }
      return [...prev, code]
    })
  }

  const handleGuardarEdicionEvento = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submitLockRef.current || isSubmitting) return
    if (!editNombre.trim()) {
      toast.error('El nombre del evento es obligatorio.')
      return
    }
    submitLockRef.current = true
    setIsSubmitting(true)
    try {
      const res = await actualizarEventoAction({
        id: evento.id,
        nombre: editNombre.trim(),
        tipo: editTipo,
        estado: editEstado,
        fecha_evento: buildVenezuelaTimestamp(editFechaHoraVe),
        fecha_evento_parts: editFechaHoraVe.fecha ? editFechaHoraVe : null,
        modalidades_activas: editModalidades,
        configuracion_heats: heatsConfigLocal,
        descripcion: editDescripcion.trim() || null,
      })
      if (res.success) {
        toast.success('Parámetros del evento actualizados.')
        setDrawerEditarEvento(false)
        router.refresh()
      } else {
        toast.error(res.error || 'Error al actualizar evento.')
      }
    } catch {
      toast.error('Error de red.')
    } finally {
      setIsSubmitting(false)
      submitLockRef.current = false
    }
  }

  const abrirDrawerParticipante = (p?: ParticipanteWorkspaceItem) => {
    if (p) {
      setPartEquipoId(p.equipoId || null)
      setPartUsuarioId(p.usuarioId)
      setPartPartnerUsuarioId(p.partnerUsuarioId || '')
      setPartModalidad(p.modalidad)
      setPartDorsal(p.dorsal || '')
      setPartHeat(p.heatAsignado || '')
      setPartSalida(p.salidaAsignada ? formatHora12h(p.salidaAsignada) : '')
      setPartPartner(p.partnerNombres || '')
    } else {
      setPartEquipoId(null)
      setPartUsuarioId('')
      setPartPartnerUsuarioId('')
      setPartModalidad(modalidadesActivas[0] || 'INDIVIDUAL_M')
      setPartDorsal('')
      setPartHeat('')
      setPartSalida('')
      setPartPartner('')
    }
    setDrawerParticipanteOpen(true)
  }

  const handleGuardarParticipante = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submitLockRef.current || isSubmitting) return
    if (!partUsuarioId) {
      toast.error('Selecciona un atleta.')
      return
    }
    if (
      partModalidad.startsWith('DUPLA_') &&
      partPartnerUsuarioId &&
      partPartnerUsuarioId === partUsuarioId
    ) {
      toast.error('El compañero de dupla debe ser un atleta diferente al titular.')
      return
    }
    submitLockRef.current = true
    setIsSubmitting(true)
    try {
      const res = await guardarParticipanteEventoAdminAction({
        eventoId: evento.id,
        usuarioId: partUsuarioId,
        equipoId: partEquipoId,
        partnerUsuarioId: partModalidad.startsWith('DUPLA_')
          ? partPartnerUsuarioId || null
          : null,
        modalidad: partModalidad,
        dorsal: partDorsal.trim() || null,
        heatAsignado: partHeat.trim() || null,
        salidaAsignada: partSalida.trim()
          ? formatHora12h(partSalida.trim())
          : null,
        partnerNombres: partPartner.trim() || null,
      })
      if (res.success) {
        toast.success('Datos del atleta en el evento actualizados.')
        setDrawerParticipanteOpen(false)
        router.refresh()
      } else {
        toast.error(res.error || 'Error al guardar participante.')
      }
    } catch {
      toast.error('Error de conexión.')
    } finally {
      setIsSubmitting(false)
      submitLockRef.current = false
    }
  }

  // --- DATOS DERIVADOS POR PESTAÑA ---

  // 1. Inscritos filtrados (Tab RESUMEN)
  const inscritosFiltrados = useMemo(() => {
    return participantesLocal.filter((p) => {
      if (
        filtroModalidadInscritos !== 'TODAS' &&
        p.modalidad !== filtroModalidadInscritos
      ) {
        return false
      }
      if (!busquedaInscritos.trim()) return true
      const q = busquedaInscritos.toLowerCase().trim()
      return (
        p.nombres.toLowerCase().includes(q) ||
        (p.cedula && p.cedula.toLowerCase().includes(q)) ||
        (p.dorsal && p.dorsal.toLowerCase().includes(q)) ||
        (p.partnerNombres && p.partnerNombres.toLowerCase().includes(q))
      )
    })
  }, [participantesLocal, filtroModalidadInscritos, busquedaInscritos])

  // 2. Columnas de Heats (Tab HEATS): Incluye SIEMPRE todos los heats parametrizados + cualquier heat asignado
  const { tarjetasHeats, participantesSinHeat } = useMemo(() => {
    const mapPorNombre: Record<string, ParticipanteWorkspaceItem[]> = {}
    const sinHeat: ParticipanteWorkspaceItem[] = []

    participantesLocal.forEach((p) => {
      const h = p.heatAsignado?.trim()
      if (!h || h === 'Sin Asignar' || h === 'Sin Heat Asignado') {
        sinHeat.push(p)
      } else {
        if (!mapPorNombre[h]) mapPorNombre[h] = []
        mapPorNombre[h].push(p)
      }
    })

    const tarjetas: TarjetaHeatRender[] = []
    const nombresIncluidos = new Set<string>()

    // A. Primero todos los heats parametrizados en heatsConfigLocal
    heatsConfigLocal.forEach((cfg) => {
      nombresIncluidos.add(cfg.nombre)
      tarjetas.push({
        key: cfg.id || cfg.nombre,
        nombre: cfg.nombre,
        modalidadCode: cfg.modalidad,
        modalidadLabel: MODALIDADES_LABELS[cfg.modalidad] || cfg.modalidad,
        capacidadMaxima: cfg.capacidad_maxima || 10,
        horaSalida: cfg.hora_salida ? formatHora12h(cfg.hora_salida) : null,
        atletas: mapPorNombre[cfg.nombre] || [],
      })
    })

    // B. Agregar cualquier heat legacy que tenga atletas asignados pero no esté en heatsConfigLocal
    Object.keys(mapPorNombre)
      .sort((a, b) => {
        const numA = parseInt(a.match(/\d+/)?.[0] || '0', 10)
        const numB = parseInt(b.match(/\d+/)?.[0] || '0', 10)
        return numA - numB
      })
      .forEach((heatName) => {
        if (!nombresIncluidos.has(heatName)) {
          tarjetas.push({
            key: heatName,
            nombre: heatName,
            modalidadCode: null,
            modalidadLabel: 'General / Asignado',
            capacidadMaxima: 10,
            horaSalida: null,
            atletas: mapPorNombre[heatName] || [],
          })
        }
      })

    return {
      tarjetasHeats: tarjetas,
      participantesSinHeat: sinHeat,
    }
  }, [participantesLocal, heatsConfigLocal])

  // Resumen compacto de estructura de Heats por modalidad para la Columna Izquierda superior
  const resumenEstructuraHeats = useMemo(() => {
    const cuposTotales = heatsConfigLocal.reduce(
      (acc, h) => acc + (h.capacidad_maxima || 10),
      0
    )
    const porMod = new Map<
      ModalidadEvento,
      { count: number; cupos: number; label: string }
    >()
    heatsConfigLocal.forEach((h) => {
      const curr = porMod.get(h.modalidad) || {
        count: 0,
        cupos: 0,
        label: MODALIDADES_LABELS[h.modalidad] || h.modalidad,
      }
      curr.count += 1
      curr.cupos += h.capacidad_maxima || 10
      porMod.set(h.modalidad, curr)
    })
    return {
      totalHeats: heatsConfigLocal.length,
      cuposTotales,
      desgloseModalidades: Array.from(porMod.entries()),
    }
  }, [heatsConfigLocal])

  // Atletas sin asignar filtrados dentro del Panel Acoplable derecho (30vw)
  const participantesSinHeatFiltrados = useMemo(() => {
    return participantesSinHeat.filter((p) => {
      if (
        filtroModalidadSinAsignar !== 'TODAS' &&
        p.modalidad !== filtroModalidadSinAsignar
      ) {
        return false
      }
      if (!busquedaSinAsignar.trim()) return true
      const q = busquedaSinAsignar.toLowerCase().trim()
      return (
        p.nombres.toLowerCase().includes(q) ||
        (p.dorsal && p.dorsal.toLowerCase().includes(q)) ||
        (p.cedula && p.cedula.toLowerCase().includes(q)) ||
        (p.partnerNombres && p.partnerNombres.toLowerCase().includes(q))
      )
    })
  }, [
    participantesSinHeat,
    filtroModalidadSinAsignar,
    busquedaSinAsignar,
  ])

  // 3. Secciones de Toma de Tiempos (Tab TIEMPOS)
  const seccionesTiempos = useMemo(() => {
    const nombresConAtletas = tarjetasHeats
      .filter((t) => t.atletas.length > 0)
      .map((t) => t.nombre)
    if (participantesSinHeat.length > 0) {
      nombresConAtletas.push('Sin Heat Asignado')
    }
    return nombresConAtletas
  }, [tarjetasHeats, participantesSinHeat])

  const participantesTiemposFiltrados = useMemo(() => {
    return participantesLocal.filter((p) => {
      const heatKey = p.heatAsignado?.trim() || 'Sin Heat Asignado'
      const matchHeat =
        selectedHeatTiempos === 'TODOS' || heatKey === selectedHeatTiempos
      if (!busquedaTiempos.trim()) return matchHeat
      const q = busquedaTiempos.toLowerCase().trim()
      return (
        matchHeat &&
        (p.nombres.toLowerCase().includes(q) ||
          (p.cedula && p.cedula.toLowerCase().includes(q)) ||
          (p.dorsal && p.dorsal.toLowerCase().includes(q)) ||
          (p.partnerNombres && p.partnerNombres.toLowerCase().includes(q)))
      )
    })
  }, [participantesLocal, selectedHeatTiempos, busquedaTiempos])

  // 4. Leaderboard del Evento ordenado por tiempo_ms ASC (Tab LEADERBOARD)
  const itemsLeaderboardRankeados = useMemo(() => {
    const tabKey = activeLeaderboardTab.toUpperCase().trim()
    const porTab = participantesLocal.filter((i) => {
      if (tabKey === 'OVERALL_INDIVIDUAL') {
        return (
          i.categoriaTipo === 'individual' ||
          i.modalidad === 'INDIVIDUAL_M' ||
          i.modalidad === 'INDIVIDUAL_F'
        )
      }
      if (tabKey === 'OVERALL_DUPLA') {
        return (
          i.categoriaTipo === 'dupla' ||
          i.modalidad === 'DUPLA_M' ||
          i.modalidad === 'DUPLA_F' ||
          i.modalidad === 'DUPLA_MIXTA'
        )
      }
      return i.modalidad === tabKey
    })

    const conTiempo = porTab.filter(
      (i) => typeof i.tiempoMs === 'number' && i.tiempoMs > 0
    )
    conTiempo.sort((a, b) => (a.tiempoMs || 0) - (b.tiempoMs || 0))
    const rankeados = conTiempo.map((item, idx) => ({
      ...item,
      posicion: (idx + 1) as number | null,
    }))

    const sinTiempo = porTab
      .filter((i) => !i.tiempoMs || i.tiempoMs <= 0)
      .map((item) => ({
        ...item,
        posicion: null as number | null,
      }))
    sinTiempo.sort((a, b) => a.nombres.localeCompare(b.nombres))

    const todos = [...rankeados, ...sinTiempo]
    if (!busquedaLeaderboard.trim()) return todos
    const q = busquedaLeaderboard.toLowerCase().trim()
    return todos.filter(
      (i) =>
        i.nombres.toLowerCase().includes(q) ||
        (i.dorsal && i.dorsal.toLowerCase().includes(q)) ||
        (i.cedula && i.cedula.toLowerCase().includes(q))
    )
  }, [participantesLocal, activeLeaderboardTab, busquedaLeaderboard])

  const totalTiemposCargados = participantesLocal.filter(
    (p) => typeof p.tiempoMs === 'number' && p.tiempoMs > 0
  ).length
  const esArchivado = evento.estado === 'ARCHIVADO'

  return (
    <div className="space-y-6">
      {/* 1. Header Principal del Centro de Mando del Evento */}
      <header className="p-6 rounded-3xl bg-zinc-950/85 border border-white/10 backdrop-blur-xl shadow-2xl space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/admin/eventos"
                className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition-colors mr-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Eventos</span>
              </Link>
              <span className="text-zinc-700">/</span>

              <span
                className={`px-2.5 py-0.5 rounded-lg text-[10px] font-extrabold uppercase tracking-wider border ${
                  evento.tipo === 'TEST'
                    ? 'bg-amber-400/15 text-amber-300 border-amber-400/30'
                    : 'bg-[#02D7E5]/15 text-[#02D7E5] border-[#02D7E5]/30'
                }`}
              >
                {evento.tipo === 'TEST' ? 'TEST OFICIAL' : 'SIMULACRO HYROX'}
              </span>

              <span
                className={`px-2.5 py-0.5 rounded-lg text-[10px] font-bold uppercase border ${estadoObj.badgeClass}`}
              >
                {estadoObj.label}
              </span>

              {evento.tabla_liberada ? (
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

              <span className="inline-flex items-center gap-1 text-xs text-zinc-400 font-medium">
                <Calendar className="w-3.5 h-3.5 text-[#02D7E5]" />
                {formatFechaEvento12h(evento.fecha_evento)}
              </span>
            </div>

            <h1 className="text-2xl md:text-3xl font-bold text-white tracking-tight">
              {evento.nombre}
            </h1>
            {evento.descripcion && (
              <p className="text-xs text-zinc-400">{evento.descripcion}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleToggleRankingPublico}
              disabled={isSubmitting}
              className={`px-4 py-2.5 rounded-xl font-bold text-xs flex items-center gap-1.5 border transition-all cursor-pointer disabled:opacity-50 ${
                evento.tabla_liberada
                  ? 'bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border-zinc-700'
                  : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-500/30'
              }`}
            >
              {evento.tabla_liberada ? (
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

            <button
              type="button"
              onClick={() => setDrawerEditarEvento(true)}
              disabled={isSubmitting}
              className="px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-800 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5 text-[#02D7E5]" />
              <span>Configurar Evento</span>
            </button>

            {esArchivado ? (
              <button
                type="button"
                onClick={() => handleCambioEstado('BORRADOR')}
                disabled={isSubmitting}
                className="px-3.5 py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restaurar</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleCambioEstado('ARCHIVADO')}
                disabled={isSubmitting}
                className="px-3.5 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-amber-300 border border-zinc-800 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Archivar evento (oculta del portal del atleta)"
              >
                <Archive className="w-3.5 h-3.5" />
                <span>Archivar</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setDrawerEliminarOpen(true)}
              disabled={isSubmitting}
              className="p-2.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/25 transition-colors cursor-pointer"
              title="Eliminar evento permanentemente"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Navegación de Pestañas Operativas del Evento */}
        <div className="flex items-center gap-2 overflow-x-auto pt-3 border-t border-white/10">
          <button
            type="button"
            onClick={() => setActiveWorkspaceTab('RESUMEN')}
            className={`px-4 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-2 shrink-0 transition-all cursor-pointer ${
              activeWorkspaceTab === 'RESUMEN'
                ? 'bg-[#02D7E5] text-black shadow-lg shadow-[#02D7E5]/25'
                : 'bg-zinc-900 text-zinc-400 hover:text-white border border-white/5'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>1. Resumen e Inscritos ({participantesLocal.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveWorkspaceTab('HEATS')}
            className={`px-4 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-2 shrink-0 transition-all cursor-pointer ${
              activeWorkspaceTab === 'HEATS'
                ? 'bg-[#02D7E5] text-black shadow-lg shadow-[#02D7E5]/25'
                : 'bg-zinc-900 text-zinc-400 hover:text-white border border-white/5'
            }`}
          >
            <Flame className="w-4 h-4" />
            <span>2. Gestión de Heats ({tarjetasHeats.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveWorkspaceTab('TIEMPOS')}
            className={`px-4 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-2 shrink-0 transition-all cursor-pointer ${
              activeWorkspaceTab === 'TIEMPOS'
                ? 'bg-[#02D7E5] text-black shadow-lg shadow-[#02D7E5]/25'
                : 'bg-zinc-900 text-zinc-400 hover:text-white border border-white/5'
            }`}
          >
            <Timer className="w-4 h-4" />
            <span>
              3. Día de Competición / Tiempos ({totalTiemposCargados}/
              {participantesLocal.length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveWorkspaceTab('LEADERBOARD')}
            className={`px-4 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-2 shrink-0 transition-all cursor-pointer ${
              activeWorkspaceTab === 'LEADERBOARD'
                ? 'bg-[#02D7E5] text-black shadow-lg shadow-[#02D7E5]/25'
                : 'bg-zinc-900 text-zinc-400 hover:text-white border border-white/5'
            }`}
          >
            <Trophy className="w-4 h-4" />
            <span>4. Leaderboard y Publicación</span>
          </button>
        </div>
      </header>

      {/* =====================================================================
          PESTAÑA 1: RESUMEN E INSCRITOS DEL EVENTO
      ===================================================================== */}
      {activeWorkspaceTab === 'RESUMEN' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="p-5 rounded-3xl bg-zinc-950/80 border border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                  Modalidades Activas en este Evento
                </span>
                <span className="text-xs font-bold text-[#02D7E5]">
                  {modalidadesActivas.length} habilitada(s)
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {MODALIDADES_EVENTO.map((mod) => {
                  const activa = modalidadesActivas.includes(mod.code)
                  return (
                    <button
                      key={mod.code}
                      type="button"
                      onClick={() => handleToggleModalidadDirecto(mod.code)}
                      disabled={isSubmitting}
                      className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all cursor-pointer disabled:opacity-50 ${
                        activa
                          ? 'bg-[#02D7E5]/15 text-[#02D7E5] border-[#02D7E5]/40'
                          : 'bg-zinc-900 text-zinc-500 border-zinc-800 hover:text-zinc-300'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{mod.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="p-5 rounded-3xl bg-zinc-950/80 border border-white/10 space-y-3">
              <span className="text-xs font-bold uppercase tracking-wider text-zinc-400 block">
                Ciclo de Estado del Evento
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {ESTADOS_CONFIG.filter((st) => st.value !== 'ARCHIVADO').map(
                  (st) => {
                    const isCurrent = evento.estado === st.value
                    return (
                      <button
                        key={st.value}
                        type="button"
                        onClick={() => handleCambioEstado(st.value)}
                        disabled={isSubmitting || isCurrent}
                        className={`px-3 py-2.5 rounded-xl text-xs font-bold border text-center transition-all cursor-pointer ${
                          isCurrent
                            ? 'bg-[#02D7E5] text-black border-[#02D7E5] font-extrabold shadow-md'
                            : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-white'
                        }`}
                      >
                        {st.shortLabel}
                      </button>
                    )
                  }
                )}
              </div>
            </div>
          </div>

          <div className="rounded-3xl bg-zinc-950/85 border border-white/10 overflow-hidden shadow-2xl">
            <div className="p-5 border-b border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-white tracking-tight">
                  Atletas Inscritos en {evento.nombre} (
                  {participantesLocal.length})
                </h2>
                <p className="text-xs text-zinc-400">
                  Gestiona la modalidad, dorsal, dupla, hora de salida (12h AM/PM) y heat de cada competidor.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={filtroModalidadInscritos}
                  onChange={(e) => setFiltroModalidadInscritos(e.target.value)}
                  className="px-3 py-2 bg-zinc-900 border border-white/10 rounded-xl text-xs text-white font-bold focus:outline-none focus:border-[#02D7E5]"
                >
                  <option value="TODAS">Todas las Modalidades</option>
                  {MODALIDADES_EVENTO.map((m) => (
                    <option key={m.code} value={m.code}>
                      {m.label}
                    </option>
                  ))}
                </select>

                <div className="relative w-56">
                  <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={busquedaInscritos}
                    onChange={(e) => setBusquedaInscritos(e.target.value)}
                    placeholder="Buscar inscrito o dorsal..."
                    className="w-full pl-8 pr-3 py-2 bg-zinc-900 border border-white/10 rounded-xl text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#02D7E5]"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => abrirDrawerParticipante()}
                  className="px-4 py-2 rounded-xl bg-[#02D7E5] hover:bg-[#02D7E5]/90 text-black font-extrabold text-xs flex items-center gap-1.5 cursor-pointer shadow-md shadow-[#02D7E5]/20"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>Inscribir Atleta</span>
                </button>
              </div>
            </div>

            {inscritosFiltrados.length === 0 ? (
              <div className="p-12 text-center space-y-2">
                <Users className="w-8 h-8 text-zinc-600 mx-auto" />
                <p className="text-sm font-bold text-zinc-300">
                  No hay atletas inscritos para este filtro
                </p>
                <p className="text-xs text-zinc-500">
                  Los atletas que se inscriban desde su portal o que agregues manualmente aparecerán aquí.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/10 bg-zinc-900/40 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                      <th className="py-3 px-4">Dorsal / Atleta</th>
                      <th className="py-3 px-4 text-center">Modalidad</th>
                      <th className="py-3 px-4 text-center">Heat / Salida (12h)</th>
                      <th className="py-3 px-4 text-center">Promedio Previo</th>
                      <th className="py-3 px-4 text-center">Tiempo Oficial</th>
                      <th className="py-3 px-4 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 text-xs">
                    {inscritosFiltrados.map((p) => (
                      <tr
                        key={p.id}
                        className="hover:bg-white/[0.02] transition-colors"
                      >
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2">
                            {p.dorsal ? (
                              <span className="px-2 py-0.5 rounded-md font-mono font-bold text-[10px] bg-[#02D7E5]/15 text-[#02D7E5] border border-[#02D7E5]/30">
                                #{p.dorsal}
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.5 rounded-md font-mono text-[9px] bg-zinc-800 text-zinc-500">
                                S/D
                              </span>
                            )}
                            <div>
                              <span className="font-bold text-white block">
                                {p.nombres}
                                {p.partnerNombres && (
                                  <span className="text-[#02D7E5] ml-1.5">
                                    & {p.partnerNombres}
                                  </span>
                                )}
                              </span>
                              {(p.cedulasTexto || p.cedula) && (
                                <span className="text-[10px] text-zinc-500">
                                  CI: {p.cedulasTexto || p.cedula}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <span className="px-2.5 py-0.5 rounded-lg bg-zinc-900 border border-white/10 text-[11px] font-bold text-[#02D7E5]">
                            {MODALIDADES_LABELS[p.modalidad] ||
                              p.categoriaNombre}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          {p.heatAsignado ? (
                            <div className="inline-flex flex-col items-center gap-0.5">
                              <span className="px-2.5 py-1 rounded-xl bg-zinc-900 border border-white/10 font-bold text-white text-xs">
                                {p.heatAsignado}
                              </span>
                              {p.salidaAsignada && (
                                <span className="text-[10px] font-mono font-semibold text-amber-300">
                                  {formatHora12h(p.salidaAsignada)}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-zinc-500 italic text-[11px]">
                              Sin asignar
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-center font-mono text-zinc-300 font-semibold">
                          {p.promedioFormato}
                        </td>
                        <td className="py-3.5 px-4 text-center font-mono font-bold">
                          {p.tiempoFormato ? (
                            <span className="text-emerald-400">
                              {p.tiempoFormato}
                            </span>
                          ) : (
                            <span className="text-zinc-500">—</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => abrirDrawerParticipante(p)}
                            className="px-3 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white border border-white/10 text-xs font-bold transition-colors cursor-pointer"
                          >
                            Editar
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          PESTAÑA 2: GESTIÓN DE HEATS (CABECERA COMPACTA 2 COLS + SPLIT-PANE D&D)
      ===================================================================== */}
      {activeWorkspaceTab === 'HEATS' && (
        <div className="space-y-5">
          {/* 2.1 CABECERA COMPACTA EN 2 COLUMNAS */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Columna Izquierda: Resumen de Estructura de Heats */}
            <div className="p-5 rounded-3xl bg-zinc-950/90 border border-white/10 shadow-xl flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Settings2 className="w-4 h-4 text-[#02D7E5]" />
                    <h2 className="text-base font-bold text-white tracking-tight">
                      Estructura de Heats
                    </h2>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-[#02D7E5]/15 text-[#02D7E5] border border-[#02D7E5]/30">
                      {resumenEstructuraHeats.totalHeats} Heats •{' '}
                      {resumenEstructuraHeats.cuposTotales} Cupos
                    </span>
                    {evento.heats_liberados ? (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                        Publicados
                      </span>
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-zinc-900 text-zinc-400 border border-zinc-800">
                        Borrador
                      </span>
                    )}
                  </div>
                </div>

                {resumenEstructuraHeats.desgloseModalidades.length === 0 ? (
                  <p className="text-xs text-zinc-500">
                    Sin heats parametrizados. Haz clic en &quot;Editar Estructura de Heats&quot; para configurar las tandas y cupos por modalidad.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {resumenEstructuraHeats.desgloseModalidades.map(
                      ([modCode, info]) => (
                        <span
                          key={modCode}
                          className="px-2.5 py-1 rounded-xl bg-zinc-900 border border-zinc-800 text-[11px] font-bold text-zinc-300"
                        >
                          <strong className="text-[#02D7E5]">
                            {info.label}:
                          </strong>{' '}
                          {info.count} {info.count === 1 ? 'heat' : 'heats'} (
                          {info.cupos} cupos)
                        </span>
                      )
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-white/5">
                <button
                  type="button"
                  onClick={() => setModalEstructuraHeatsOpen(true)}
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-xl bg-[#02D7E5] hover:bg-[#02D7E5]/90 text-black font-extrabold text-xs flex items-center gap-1.5 shadow-md shadow-[#02D7E5]/20 transition-all cursor-pointer"
                >
                  <Settings2 className="w-3.5 h-3.5 text-black" />
                  <span>Editar Estructura de Heats</span>
                </button>

                <button
                  type="button"
                  onClick={handleToggleHeatsPublicos}
                  disabled={isSubmitting}
                  className="px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-800 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {evento.heats_liberados ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      <span>Ocultar Heats</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5 text-[#02D7E5]" />
                      <span>Publicar Heats</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Columna Derecha: Resumen de Atletas Sin Asignar + Controles de Asignación */}
            <div className="p-5 rounded-3xl bg-zinc-950/90 border border-white/10 shadow-xl flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-amber-400" />
                    <h2 className="text-base font-bold text-white tracking-tight">
                      Atletas Sin Asignar
                    </h2>
                  </div>

                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${
                      participantesSinHeat.length > 0
                        ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                        : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                    }`}
                  >
                    {participantesSinHeat.length} Pendiente(s)
                  </span>
                </div>

                {participantesSinHeat.length === 0 ? (
                  <p className="text-xs text-emerald-400 font-semibold">
                    ✓ Todos los atletas inscritos en este evento tienen un Heat asignado.
                  </p>
                ) : (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {participantesSinHeat.slice(0, 5).map((p) => (
                      <span
                        key={p.id}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.effectAllowed = 'move'
                          setDraggingAtleta(p)
                        }}
                        onDragEnd={() => {
                          setDraggingAtleta(null)
                          setDragOverTargetKey(null)
                        }}
                        className="px-2.5 py-1 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-white/10 text-[11px] font-bold text-white inline-flex items-center gap-1.5 cursor-grab active:cursor-grabbing select-none"
                        title="Arrastra hacia un Heat abajo o abre el Panel Manual"
                      >
                        <GripVertical className="w-3 h-3 text-zinc-500" />
                        <span className="truncate max-w-[110px]">
                          {p.nombres}
                        </span>
                      </span>
                    ))}
                    {participantesSinHeat.length > 5 && (
                      <button
                        type="button"
                        onClick={abrirPanelAsignacionManual}
                        className="px-2.5 py-1 rounded-xl bg-amber-400/15 text-amber-300 border border-amber-400/30 text-[11px] font-extrabold cursor-pointer hover:bg-amber-400/25"
                      >
                        +{participantesSinHeat.length - 5} más
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-white/5">
                <button
                  type="button"
                  onClick={handleAutoAsignarHeats}
                  disabled={
                    isSubmitting ||
                    participantesLocal.length === 0 ||
                    heatsConfigLocal.length === 0
                  }
                  className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-black font-extrabold text-xs flex items-center gap-1.5 shadow-md shadow-amber-400/20 transition-all cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5 text-black" />
                  <span>Auto-Asignar Heats</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    isRightDockOpen
                      ? cerrarPanelAsignacionManual()
                      : abrirPanelAsignacionManual()
                  }
                  className={`px-4 py-2 rounded-xl font-extrabold text-xs flex items-center gap-1.5 border transition-all cursor-pointer ${
                    isRightDockOpen
                      ? 'bg-[#02D7E5] text-black border-[#02D7E5] shadow-md shadow-[#02D7E5]/20'
                      : 'bg-zinc-900 hover:bg-zinc-800 text-[#02D7E5] border-[#02D7E5]/40'
                  }`}
                >
                  {isRightDockOpen ? (
                    <>
                      <PanelRightClose className="w-3.5 h-3.5" />
                      <span>Cerrar Panel Manual</span>
                    </>
                  ) : (
                    <>
                      <PanelRightOpen className="w-3.5 h-3.5" />
                      <span>Asignar Manualmente (Panel)</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* 2.2 GRID CENTRAL DE TARJETAS DE HEATS (SE REORDENA FLUIDAMENTE A 2 COLUMNAS CUANDO EL PANEL 100vh ESTÁ ABIERTO) */}
          <div
            ref={heatsScrollContainerRef}
            className="w-full transition-all duration-300 ease-in-out"
          >
            {tarjetasHeats.length === 0 ? (
              <div className="p-12 rounded-3xl bg-zinc-950/70 border border-white/10 text-center space-y-3">
                <Flame className="w-10 h-10 text-amber-400 mx-auto" />
                <h3 className="text-base font-bold text-white">
                  Aún no hay Heats parametrizados en este evento
                </h3>
                <p className="text-xs text-zinc-400 max-w-md mx-auto">
                  Haz clic en &quot;Editar Estructura de Heats&quot; arriba a la izquierda para definir cuántos heats tendrá cada modalidad.
                </p>
                <button
                  type="button"
                  onClick={() => setModalEstructuraHeatsOpen(true)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#02D7E5] text-black font-extrabold text-xs cursor-pointer"
                >
                  <Settings2 className="w-4 h-4" />
                  <span>Configurar Estructura de Heats</span>
                </button>
              </div>
            ) : (
              <div
                className={`grid gap-4 transition-all duration-300 ease-in-out ${
                  isRightDockOpen
                    ? 'grid-cols-1 xl:grid-cols-2'
                    : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3'
                }`}
              >
                {tarjetasHeats.map((heatCard) => {
                  const lista = heatCard.atletas
                  const capMax = heatCard.capacidadMaxima || 10
                  const lleno = lista.length >= capMax
                  const isDragTarget = dragOverTargetKey === heatCard.key
                  const esModalidadCompatible =
                    !draggingAtleta ||
                    !heatCard.modalidadCode ||
                    heatCard.modalidadCode === draggingAtleta.modalidad

                  return (
                    <div
                      key={heatCard.key}
                      onDragOver={(e) => {
                        e.preventDefault()
                        e.dataTransfer.dropEffect = 'move'
                        if (dragOverTargetKey !== heatCard.key) {
                          setDragOverTargetKey(heatCard.key)
                        }
                      }}
                      onDragLeave={(e) => {
                        if (
                          !e.currentTarget.contains(
                            e.relatedTarget as Node | null
                          )
                        ) {
                          if (dragOverTargetKey === heatCard.key) {
                            setDragOverTargetKey(null)
                          }
                        }
                      }}
                      onDrop={(e) => {
                        e.preventDefault()
                        handleDropOnHeatCard(heatCard)
                      }}
                      className={`rounded-3xl bg-zinc-950/90 border overflow-hidden shadow-2xl flex flex-col transition-all ${
                        isDragTarget
                          ? lleno
                            ? 'border-red-500 ring-2 ring-red-500/40 bg-red-950/20'
                            : esModalidadCompatible
                            ? 'border-[#02D7E5] ring-2 ring-[#02D7E5]/40 bg-cyan-950/20 scale-[1.01]'
                            : 'border-amber-400 ring-2 ring-amber-400/40 bg-amber-950/20'
                          : 'border-white/10 hover:border-white/20'
                      }`}
                    >
                      {/* Cabecera de la Tarjeta de Heat */}
                      <div className="p-4 border-b border-white/10 bg-zinc-900/50 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <Flame className="w-4 h-4 text-[#02D7E5] shrink-0" />
                            <h3 className="text-sm font-bold text-white truncate">
                              {heatCard.nombre}
                            </h3>
                          </div>
                          <div className="flex items-center gap-2 mt-1 flex-wrap">
                            <span className="text-[10px] font-bold text-[#02D7E5]">
                              {heatCard.modalidadLabel}
                            </span>
                            {heatCard.horaSalida && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-400/10 border border-amber-400/30 text-[10px] font-mono font-bold text-amber-300">
                                <Clock className="w-3 h-3 text-amber-400" />
                                {formatHora12h(heatCard.horaSalida)}
                              </span>
                            )}
                          </div>
                        </div>

                        <span
                          className={`px-2.5 py-1 rounded-xl border text-xs font-bold shrink-0 ${
                            lleno
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                              : 'bg-white/5 border-white/10 text-white'
                          }`}
                        >
                          {lista.length} / {capMax}
                        </span>
                      </div>

                      {/* Lista de Atletas dentro del Heat (Arrastrables a otro Heat o de vuelta a Sin Asignar) */}
                      <div className="p-3.5 space-y-2 min-h-[165px] max-h-[360px] overflow-y-auto flex-1">
                        {lista.length === 0 ? (
                          <div
                            className={`h-32 flex flex-col items-center justify-center text-center p-4 border border-dashed rounded-2xl transition-colors ${
                              isDragTarget
                                ? 'border-[#02D7E5] bg-[#02D7E5]/10 text-[#02D7E5]'
                                : 'border-zinc-800 text-zinc-500'
                            }`}
                          >
                            <p className="text-xs font-bold">
                              {isDragTarget
                                ? 'Suelta aquí para asignar al Heat'
                                : `0 / ${capMax} atletas`}
                            </p>
                            <p className="text-[10px] text-zinc-500 mt-0.5">
                              Arrastra atletas de {heatCard.modalidadLabel} aquí
                            </p>
                          </div>
                        ) : (
                          lista.map((atleta, idx) => {
                            const isSavingThis = savingAtletaIds.has(
                              atleta.usuarioId
                            )
                            return (
                              <div
                                key={atleta.id}
                                draggable={!isSavingThis}
                                onDragStart={(e) => {
                                  e.dataTransfer.effectAllowed = 'move'
                                  setDraggingAtleta(atleta)
                                }}
                                onDragEnd={() => {
                                  setDraggingAtleta(null)
                                  setDragOverTargetKey(null)
                                }}
                                className={`group p-2.5 rounded-2xl bg-zinc-900/90 hover:bg-zinc-800 border border-white/10 flex items-center justify-between gap-2 transition-all select-none ${
                                  isSavingThis
                                    ? 'opacity-60 cursor-wait'
                                    : 'cursor-grab active:cursor-grabbing'
                                }`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <GripVertical className="w-3.5 h-3.5 text-zinc-600 group-hover:text-zinc-400 shrink-0" />
                                  <span className="w-5 h-5 rounded-lg bg-white/5 text-[10px] font-bold text-zinc-400 flex items-center justify-center shrink-0">
                                    {idx + 1}
                                  </span>
                                  {atleta.dorsal && (
                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#02D7E5]/15 text-[#02D7E5] border border-[#02D7E5]/30 shrink-0">
                                      #{atleta.dorsal}
                                    </span>
                                  )}
                                  <div
                                    className="min-w-0 cursor-pointer"
                                    onClick={() =>
                                      abrirDrawerParticipante(atleta)
                                    }
                                    title="Haz clic para editar dorsal o detalles"
                                  >
                                    <span className="font-bold text-xs text-white block truncate hover:text-[#02D7E5]">
                                      {atleta.nombres}
                                      {atleta.partnerNombres && (
                                        <span className="text-[#02D7E5] ml-1">
                                          &amp; {atleta.partnerNombres}
                                        </span>
                                      )}
                                    </span>
                                    {(atleta.cedulasTexto || atleta.cedula) && (
                                      <span className="text-[10px] text-zinc-500 block truncate">
                                        CI: {atleta.cedulasTexto || atleta.cedula}
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  <span className="font-mono text-[10px] font-bold text-amber-300">
                                    {atleta.promedioFormato}
                                  </span>

                                  {isSavingThis ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#02D7E5]" />
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        ejecutarAsignacionHeatOptimista(
                                          atleta,
                                          null,
                                          null
                                        )
                                      }}
                                      className="opacity-0 group-hover:opacity-100 p-1 rounded-lg text-zinc-500 hover:text-red-400 hover:bg-red-500/10 transition-all cursor-pointer"
                                      title="Devolver a Sin Asignar"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            )
                          })
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* 2.3 PANEL ACOPLABLE FULL-HEIGHT (100vh) AL BORDE DERECHO — SIN BACKDROP OSCURO */}
          <aside
            aria-hidden={!isRightDockOpen}
            onDragOver={(e) => {
              e.preventDefault()
              e.dataTransfer.dropEffect = 'move'
              if (dragOverTargetKey !== 'UNASSIGNED_PANEL') {
                setDragOverTargetKey('UNASSIGNED_PANEL')
              }
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                if (dragOverTargetKey === 'UNASSIGNED_PANEL') {
                  setDragOverTargetKey(null)
                }
              }
            }}
            onDrop={(e) => {
              e.preventDefault()
              handleDropOnUnassignedPanel()
            }}
            className={`fixed top-0 right-0 h-screen w-[30vw] min-w-[300px] max-w-[420px] z-30 border-l bg-[#0B0F17] flex flex-col transition-transform duration-300 ease-in-out ${
              isRightDockOpen
                ? 'translate-x-0 shadow-2xl shadow-black/90'
                : 'translate-x-full pointer-events-none'
            } ${
              dragOverTargetKey === 'UNASSIGNED_PANEL'
                ? 'border-amber-400 ring-2 ring-inset ring-amber-400/40'
                : 'border-white/10'
            }`}
          >
            {/* Cabecera Fija del Panel Acoplable (100vh) */}
            <div className="px-5 py-4 border-b border-white/10 bg-zinc-950/90 flex items-center justify-between gap-2 shrink-0">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-[#02D7E5] block">
                  Inspector Acoplable • Drag & Drop
                </span>
                <h3 className="text-base font-bold text-white tracking-tight">
                  Atletas Sin Asignar ({participantesSinHeat.length})
                </h3>
              </div>

              <button
                type="button"
                onClick={cerrarPanelAsignacionManual}
                title="Cerrar panel y restaurar menú lateral"
                className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white border border-white/10 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Buscador y Filtro Rápido Fijos en la Parte Superior */}
            <div className="p-4 border-b border-white/10 bg-zinc-900/40 space-y-2.5 shrink-0">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={busquedaSinAsignar}
                  onChange={(e) => setBusquedaSinAsignar(e.target.value)}
                  placeholder="Buscar atleta sin heat..."
                  className="w-full pl-8 pr-3 py-2 bg-zinc-900 border border-zinc-800 rounded-xl text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#02D7E5]"
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setFiltroModalidadSinAsignar('TODAS')}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold shrink-0 cursor-pointer ${
                    filtroModalidadSinAsignar === 'TODAS'
                      ? 'bg-[#02D7E5] text-black'
                      : 'bg-zinc-900 text-zinc-400 hover:text-white'
                  }`}
                >
                  Todas ({participantesSinHeat.length})
                </button>
                {MODALIDADES_EVENTO.filter((m) =>
                  modalidadesActivas.includes(m.code)
                ).map((mod) => {
                  const count = participantesSinHeat.filter(
                    (p) => p.modalidad === mod.code
                  ).length
                  return (
                    <button
                      key={mod.code}
                      type="button"
                      onClick={() => setFiltroModalidadSinAsignar(mod.code)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold shrink-0 cursor-pointer ${
                        filtroModalidadSinAsignar === mod.code
                          ? 'bg-amber-400 text-black'
                          : 'bg-zinc-900 text-zinc-400 hover:text-white'
                      }`}
                    >
                      {mod.shortLabel} ({count})
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Lista Scrollable Independiente de Tarjetas Arrastrables */}
            <div
              ref={rightDockScrollRef}
              className="flex-1 overflow-y-auto p-4 space-y-2.5"
            >
              {participantesSinHeatFiltrados.length === 0 ? (
                <div className="h-44 flex flex-col items-center justify-center text-center p-4 border border-dashed border-zinc-800 rounded-2xl text-zinc-500">
                  <CheckCircle2 className="w-6 h-6 text-emerald-400 mb-1.5" />
                  <p className="text-xs font-bold text-zinc-300">
                    Sin atletas pendientes en este filtro
                  </p>
                  <p className="text-[10px] text-zinc-500 mt-0.5">
                    También puedes arrastrar un atleta desde un Heat hasta aquí para desasignarlo.
                  </p>
                </div>
              ) : (
                participantesSinHeatFiltrados.map((atleta) => {
                  const isSavingThis = savingAtletaIds.has(atleta.usuarioId)
                  return (
                    <div
                      key={atleta.id}
                      draggable={!isSavingThis}
                      onDragStart={(e) => {
                        e.dataTransfer.effectAllowed = 'move'
                        setDraggingAtleta(atleta)
                      }}
                      onDragEnd={() => {
                        setDraggingAtleta(null)
                        setDragOverTargetKey(null)
                      }}
                      className={`p-3 rounded-2xl bg-zinc-900/90 hover:bg-zinc-800 border border-white/10 hover:border-[#02D7E5]/40 shadow-md flex items-center justify-between gap-2.5 transition-all select-none ${
                        isSavingThis
                          ? 'opacity-60 cursor-wait'
                          : 'cursor-grab active:cursor-grabbing'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <GripVertical className="w-4 h-4 text-zinc-500 shrink-0" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            {atleta.dorsal && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#02D7E5]/15 text-[#02D7E5]">
                                #{atleta.dorsal}
                              </span>
                            )}
                            <span className="font-bold text-xs text-white truncate">
                              {atleta.nombres}
                              {atleta.partnerNombres && (
                                <span className="text-[#02D7E5] ml-1">
                                  &amp; {atleta.partnerNombres}
                                </span>
                              )}
                            </span>
                          </div>
                          {(atleta.cedulasTexto || atleta.cedula) && (
                            <p className="text-[10px] text-zinc-500 truncate mt-0.5">
                              CI: {atleta.cedulasTexto || atleta.cedula}
                            </p>
                          )}
                          <div className="flex items-center gap-2 mt-1">
                            <span className="px-1.5 py-0.5 rounded bg-zinc-800 text-[#02D7E5] text-[10px] font-bold">
                              {MODALIDADES_LABELS[atleta.modalidad] ||
                                atleta.categoriaNombre}
                            </span>
                            <span className="font-mono text-[10px] text-amber-300 font-bold">
                              {atleta.promedioFormato}
                            </span>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => abrirDrawerParticipante(atleta)}
                        className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-[10px] font-bold shrink-0 cursor-pointer"
                        title="Editar o asignar heat con clic"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                    </div>
                  )
                })
              )}
            </div>
          </aside>
        </div>
      )}

      {/* =====================================================================
          PESTAÑA 3: DÍA DE COMPETICIÓN / TOMA DE TIEMPOS INLINE (HH:MM:SS.mmm)
      ===================================================================== */}
      {activeWorkspaceTab === 'TIEMPOS' && (
        <div className="space-y-6">
          <div className="p-5 rounded-3xl bg-zinc-950/85 border border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-400">
                  Cronometraje Oficial en Vivo
                </span>
                {esModoCorreccionPostPublicacion ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-xs font-bold bg-amber-500/15 text-amber-300 border border-amber-500/40">
                    <Pencil className="w-3 h-3" />
                    MODO CORRECCIÓN POST-PUBLICACIÓN
                  </span>
                ) : pistaHabilitada ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    PISTA HABILITADA (TOMA DE TIEMPOS ACTIVA)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-xs font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30">
                    <Lock className="w-3 h-3" />
                    PISTA EN ESPERA / BLOQUEADA
                  </span>
                )}
              </div>
              <h2 className="text-xl font-bold text-white">
                Toma de Tiempos en Milisegundos — {evento.nombre}
              </h2>
              <p className="text-xs text-zinc-400">
                Ingresa los tiempos directamente en cada fila en formato{' '}
                <code className="text-[#02D7E5]">HH:MM:SS.mmm</code>. Se guardan automáticamente al presionar Enter o salir de la celda.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {!pistaHabilitada && (
                <button
                  type="button"
                  onClick={() => handleCambioEstado('INSCRIPCIONES_CERRADAS')}
                  disabled={isSubmitting}
                  className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-xs flex items-center gap-2 shadow-lg shadow-emerald-500/20 cursor-pointer disabled:opacity-50"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Habilitar Pista (Iniciar Evento)</span>
                </button>
              )}

              {evento.estado !== 'FINALIZADO' && (
                <button
                  type="button"
                  onClick={() => handleCambioEstado('FINALIZADO')}
                  disabled={isSubmitting}
                  className="px-4 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Marcar Evento como Finalizado</span>
                </button>
              )}
            </div>
          </div>

          <div className="p-4 rounded-3xl bg-zinc-950/75 border border-white/10 space-y-3">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedHeatTiempos('TODOS')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    selectedHeatTiempos === 'TODOS'
                      ? 'bg-[#02D7E5] text-black'
                      : 'bg-zinc-900 text-zinc-400 hover:text-white'
                  }`}
                >
                  Todos ({participantesLocal.length})
                </button>
                {seccionesTiempos.map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setSelectedHeatTiempos(h)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      selectedHeatTiempos === h
                        ? 'bg-amber-400 text-black'
                        : 'bg-zinc-900 text-zinc-400 hover:text-white'
                    }`}
                  >
                    {h}
                  </button>
                ))}
              </div>

              <div className="relative w-full md:w-64">
                <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={busquedaTiempos}
                  onChange={(e) => setBusquedaTiempos(e.target.value)}
                  placeholder="Buscar atleta o # dorsal..."
                  className="w-full pl-9 pr-4 py-2 bg-zinc-900 border border-white/10 rounded-xl text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#02D7E5]"
                />
              </div>
            </div>
          </div>

          {participantesLocal.length === 0 ? (
            <div className="p-12 rounded-3xl bg-zinc-950/70 border border-white/10 text-center space-y-2">
              <Timer className="w-8 h-8 text-zinc-600 mx-auto" />
              <p className="text-sm font-bold text-white">
                No hay atletas inscritos en este evento
              </p>
              <p className="text-xs text-zinc-400">
                Inscribe atletas en la pestaña &quot;1. Resumen e Inscritos&quot; para registrar sus tiempos oficiales.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {seccionesTiempos
                .filter(
                  (h) =>
                    selectedHeatTiempos === 'TODOS' || selectedHeatTiempos === h
                )
                .map((heatKey) => {
                  const atletasSeccion = participantesTiemposFiltrados.filter(
                    (p) =>
                      (p.heatAsignado?.trim() || 'Sin Heat Asignado') === heatKey
                  )
                  if (atletasSeccion.length === 0) return null

                  return (
                    <div
                      key={heatKey}
                      className="rounded-3xl bg-zinc-950/85 border border-white/10 overflow-hidden shadow-2xl"
                    >
                      <div className="p-4 md:px-6 border-b border-white/10 bg-zinc-900/40 flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <Flame className="w-4 h-4 text-amber-400" />
                          <h3 className="text-base font-bold text-white">
                            {heatKey}
                          </h3>
                        </div>
                        <span className="px-2.5 py-1 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-zinc-300">
                          {atletasSeccion.length} atleta(s)
                        </span>
                      </div>

                      <div className="divide-y divide-white/5">
                        {atletasSeccion.map((atleta, idx) => (
                          <AtletaTiempoRow
                            key={atleta.id}
                            participante={atleta}
                            index={idx}
                            eventoId={evento.id}
                            pistaHabilitada={pistaHabilitada}
                            onSaved={() => router.refresh()}
                          />
                        ))}
                      </div>
                    </div>
                  )
                })}
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          PESTAÑA 4: LEADERBOARD DEL EVENTO Y PUBLICACIÓN
      ===================================================================== */}
      {activeWorkspaceTab === 'LEADERBOARD' && (
        <div className="space-y-5">
          {esModoCorreccionPostPublicacion && (
            <div className="px-4 py-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                <Pencil className="w-3.5 h-3.5 shrink-0" />
                <span>MODO CORRECCIÓN POST-PUBLICACIÓN</span>
              </div>
              <span className="text-[11px] text-zinc-300">
                Puedes corregir cualquier marca oficial (<code className="text-[#02D7E5]">HH:MM:SS.mmm</code>) directamente con el botón de lápiz sin cambiar el estado del evento.
              </span>
            </div>
          )}

          <div className="p-5 rounded-3xl bg-zinc-950/85 border border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setActiveLeaderboardTab('overall_individual')}
                className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer ${
                  activeLeaderboardTab === 'overall_individual'
                    ? 'bg-[#02D7E5] text-black'
                    : 'bg-zinc-900 text-zinc-400 hover:text-white'
                }`}
              >
                <User className="w-3.5 h-3.5" />
                <span>Overall Individual</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveLeaderboardTab('overall_dupla')}
                className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer ${
                  activeLeaderboardTab === 'overall_dupla'
                    ? 'bg-[#02D7E5] text-black'
                    : 'bg-zinc-900 text-zinc-400 hover:text-white'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Overall Duplas</span>
              </button>

              {MODALIDADES_EVENTO.filter((m) =>
                modalidadesActivas.includes(m.code)
              ).map((mod) => (
                <button
                  key={mod.code}
                  type="button"
                  onClick={() => setActiveLeaderboardTab(mod.code)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer ${
                    activeLeaderboardTab === mod.code
                      ? 'bg-amber-400 text-black'
                      : 'bg-zinc-900 text-zinc-400 hover:text-white'
                  }`}
                >
                  <Medal className="w-3.5 h-3.5" />
                  <span>{mod.shortLabel}</span>
                </button>
              ))}
            </div>

            <div className="relative w-full lg:w-64">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={busquedaLeaderboard}
                onChange={(e) => setBusquedaLeaderboard(e.target.value)}
                placeholder="Buscar en el ranking..."
                className="w-full pl-9 pr-4 py-2 bg-zinc-900 border border-white/10 rounded-xl text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#02D7E5]"
              />
            </div>
          </div>

          <div className="rounded-3xl bg-zinc-950/85 border border-white/10 overflow-hidden shadow-2xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/10 bg-zinc-900/40 text-[11px] font-bold text-zinc-400 uppercase tracking-wider">
                    <th className="py-3.5 px-4 text-center w-16">Pos</th>
                    <th className="py-3.5 px-4">Atleta</th>
                    <th className="py-3.5 px-4 text-center">Modalidad</th>
                    <th className="py-3.5 px-4 text-center">Heat / Salida</th>
                    <th className="py-3.5 px-4 text-center">Promedio Previo</th>
                    <th className="py-3.5 px-4 text-center">
                      Tiempo Oficial (HH:MM:SS.mmm)
                    </th>
                    <th className="py-3.5 px-4 text-center">Diferencia</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 text-xs">
                  {itemsLeaderboardRankeados.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="py-12 text-center text-zinc-500"
                      >
                        No hay atletas en esta modalidad.
                      </td>
                    </tr>
                  ) : (
                    itemsLeaderboardRankeados.map((item) => {
                      const tieneTiempo =
                        typeof item.tiempoMs === 'number' && item.tiempoMs > 0
                      const esPodio =
                        tieneTiempo &&
                        item.posicion !== null &&
                        item.posicion <= 3

                      return (
                        <tr
                          key={item.id}
                          className="hover:bg-white/[0.02] transition-colors"
                        >
                          <td className="py-3.5 px-4 text-center font-bold">
                            {tieneTiempo && item.posicion !== null ? (
                              item.posicion === 1 ? (
                                <span className="inline-flex items-center justify-center w-7 h-7 rounded-xl bg-amber-400 text-black font-extrabold text-xs">
                                  🥇
                                </span>
                              ) : item.posicion === 2 ? (
                                <span className="inline-flex items-center justify-center w-7 h-7 rounded-xl bg-zinc-300 text-black font-extrabold text-xs">
                                  🥈
                                </span>
                              ) : item.posicion === 3 ? (
                                <span className="inline-flex items-center justify-center w-7 h-7 rounded-xl bg-amber-700 text-white font-extrabold text-xs">
                                  🥉
                                </span>
                              ) : (
                                <span className="text-zinc-400">
                                  #{item.posicion}
                                </span>
                              )
                            ) : (
                              <span className="px-2 py-0.5 rounded bg-zinc-900 text-zinc-500 text-[10px]">
                                S/T
                              </span>
                            )}
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-2">
                                {item.dorsal && (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#02D7E5]/15 text-[#02D7E5]">
                                    #{item.dorsal}
                                  </span>
                                )}
                                <span className="font-bold text-white">
                                  {item.nombres}
                                  {item.partnerNombres && (
                                    <span className="text-[#02D7E5] ml-1.5">
                                      & {item.partnerNombres}
                                    </span>
                                  )}
                                </span>
                              </div>
                              {(item.cedulasTexto || item.cedula) && (
                                <p className="text-[10px] text-zinc-500">
                                  CI: {item.cedulasTexto || item.cedula}
                                </p>
                              )}
                            </div>
                          </td>

                          <td className="py-3.5 px-4 text-center">
                            <span className="px-2.5 py-0.5 rounded-lg bg-zinc-900 border border-white/10 text-[11px] font-bold text-[#02D7E5]">
                              {MODALIDADES_LABELS[item.modalidad] ||
                                item.categoriaNombre}
                            </span>
                          </td>

                          <td className="py-3.5 px-4 text-center">
                            <div className="inline-flex flex-col items-center">
                              <span className="text-zinc-300 font-semibold">
                                {item.heatAsignado || '—'}
                              </span>
                              {item.salidaAsignada && (
                                <span className="text-[10px] font-mono text-amber-300">
                                  {formatHora12h(item.salidaAsignada)}
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-3.5 px-4 text-center font-mono text-zinc-400">
                            {item.promedioFormato}
                          </td>

                          <td className="py-3.5 px-4 text-center">
                            <InlineTiempoCell
                              eventoId={evento.id}
                              usuarioId={item.usuarioId}
                              equipoId={item.equipoId || null}
                              atletaNombre={
                                item.partnerNombres
                                  ? `${item.nombres} & ${item.partnerNombres}`
                                  : item.nombres
                              }
                              modalidad={item.modalidad}
                              tiempoMs={item.tiempoMs}
                              dorsal={item.dorsal}
                              heatAsignado={item.heatAsignado}
                              partnerNombres={item.partnerNombres}
                              esPodio={esPodio}
                              emptyLabel="Pendiente"
                              emptyVariant="pendiente"
                              onSaved={(nuevoTiempoMs, nuevoFormato) => {
                                setParticipantesLocal((prev) =>
                                  prev.map((p) => {
                                    if (p.usuarioId !== item.usuarioId) return p
                                    const diff =
                                      p.promedioMs > 0
                                        ? nuevoTiempoMs - p.promedioMs
                                        : null
                                    return {
                                      ...p,
                                      tiempoMs: nuevoTiempoMs,
                                      tiempoFormato: nuevoFormato,
                                      diferenciaMs: diff,
                                      diferenciaTexto: formatDiffMs(diff),
                                    }
                                  })
                                )
                                router.refresh()
                              }}
                            />
                          </td>

                          <td className="py-3.5 px-4 text-center font-mono">
                            {tieneTiempo && item.diferenciaMs !== null ? (
                              item.diferenciaMs < 0 ? (
                                <span className="inline-flex items-center gap-1 text-emerald-400 font-bold text-xs">
                                  <TrendingDown className="w-3.5 h-3.5" />
                                  <span>{item.diferenciaTexto}</span>
                                </span>
                              ) : item.diferenciaMs > 0 ? (
                                <span className="inline-flex items-center gap-1 text-amber-400 font-bold text-xs">
                                  <TrendingUp className="w-3.5 h-3.5" />
                                  <span>{item.diferenciaTexto}</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-zinc-400 font-bold text-xs">
                                  <Minus className="w-3.5 h-3.5" />
                                  <span>00:00:00.000</span>
                                </span>
                              )
                            ) : (
                              <span className="text-zinc-600">—</span>
                            )}
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL BLOQUEANTE (40% ANCHO DESDE LA DERECHA): EDITAR ESTRUCTURA DE HEATS
      ===================================================================== */}
      <ModalLateralDerecho
        isOpen={modalEstructuraHeatsOpen}
        onClose={() => setModalEstructuraHeatsOpen(false)}
        disabledClose={isSubmitting}
        maxWidthClass="md:w-[40vw] md:min-w-[420px] max-w-2xl"
        subtitulo={evento.nombre}
        titulo="Editar Estructura de Heats"
        icono={<Flame className="w-5 h-5" />}
        footer={
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setModalEstructuraHeatsOpen(false)}
              disabled={isSubmitting}
              className="flex-1 py-3 rounded-2xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-bold text-xs cursor-pointer disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => handleGuardarConfiguracionHeats(heatsConfigLocal)}
              disabled={isSubmitting}
              className="flex-[2] py-3 rounded-2xl bg-[#02D7E5] hover:bg-[#02D7E5]/90 text-black font-extrabold text-xs shadow-lg shadow-[#02D7E5]/20 cursor-pointer disabled:opacity-50"
            >
              {isSubmitting
                ? 'Guardando Estructura...'
                : 'Guardar Estructura de Heats'}
            </button>
          </div>
        }
      >
        <p className="text-xs text-zinc-400">
          Define cuántos heats tendrá cada modalidad, sus cupos máximos y la hora de salida oficial en formato de 12 horas (AM / PM).
        </p>

        <ConfiguradorHeats
          heats={heatsConfigLocal}
          onChange={setHeatsConfigLocal}
          modalidadesPermitidas={modalidadesActivas}
          isSaving={isSubmitting}
        />
      </ModalLateralDerecho>

      {/* =====================================================================
          MODAL LATERAL: CONFIRMACIÓN DE ASIGNACIÓN EN HEAT DE OTRA MODALIDAD
      ===================================================================== */}
      <ModalLateralDerecho
        isOpen={Boolean(confirmDropMismatch)}
        onClose={() => setConfirmDropMismatch(null)}
        subtitulo="Validación de Reglas de Modalidad"
        titulo="Modalidad Diferente"
        icono={<AlertTriangle className="w-5 h-5 text-amber-400" />}
        footer={
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setConfirmDropMismatch(null)}
              className="flex-1 py-3 rounded-2xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-bold text-xs cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => {
                if (confirmDropMismatch) {
                  const { atleta, targetHeat } = confirmDropMismatch
                  setConfirmDropMismatch(null)
                  ejecutarAsignacionHeatOptimista(
                    atleta,
                    targetHeat.nombre,
                    targetHeat.horaSalida
                  )
                }
              }}
              className="flex-[2] py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 text-black font-extrabold text-xs shadow-lg shadow-amber-400/20 cursor-pointer"
            >
              Confirmar y Asignar de Todos Modos
            </button>
          </div>
        }
      >
        {confirmDropMismatch && (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-2 text-xs text-zinc-300">
              <p className="text-sm font-bold text-white">
                ¿Deseas asignar a {confirmDropMismatch.atleta.nombres} a este Heat?
              </p>
              <p>
                El atleta está inscrito en la modalidad{' '}
                <strong className="text-[#02D7E5]">
                  {MODALIDADES_LABELS[confirmDropMismatch.atleta.modalidad]}
                </strong>
                , mientras que{' '}
                <strong className="text-amber-300">
                  {confirmDropMismatch.targetHeat.nombre}
                </strong>{' '}
                está parametrizado para{' '}
                <strong className="text-amber-300">
                  {confirmDropMismatch.targetHeat.modalidadLabel}
                </strong>
                .
              </p>
            </div>
          </div>
        )}
      </ModalLateralDerecho>

      {/* =====================================================================
          MODAL LATERAL DERECHO 1: EDITAR PARÁMETROS COMPLETOS DEL EVENTO
      ===================================================================== */}
      <ModalLateralDerecho
        isOpen={drawerEditarEvento}
        onClose={() => setDrawerEditarEvento(false)}
        disabledClose={isSubmitting}
        maxWidthClass="md:w-[40vw] md:min-w-[420px] max-w-2xl"
        subtitulo="Configuración del Evento"
        titulo="Editar Parámetros y Heats"
        icono={<Edit3 className="w-5 h-5" />}
        footer={
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerEditarEvento(false)}
              disabled={isSubmitting}
              className="flex-1 py-3 rounded-2xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-bold text-xs cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="form-edit-evento-ws"
              disabled={isSubmitting}
              className="flex-[2] py-3 rounded-2xl bg-[#02D7E5] hover:bg-[#02D7E5]/90 text-black font-extrabold text-xs shadow-lg shadow-[#02D7E5]/20 cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? 'Guardando...' : 'Guardar Cambios'}
            </button>
          </div>
        }
      >
        <form
          id="form-edit-evento-ws"
          onSubmit={handleGuardarEdicionEvento}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setEditTipo('SIMULACRO')}
              className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                editTipo === 'SIMULACRO'
                  ? 'bg-[#02D7E5]/15 border-[#02D7E5] text-white'
                  : 'bg-zinc-900 border-zinc-800 text-zinc-400'
              }`}
            >
              <span className="text-xs font-bold block">Simulacro Oficial</span>
            </button>
            <button
              type="button"
              onClick={() => setEditTipo('TEST')}
              className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                editTipo === 'TEST'
                  ? 'bg-amber-400/15 border-amber-400 text-white'
                  : 'bg-zinc-900 border-zinc-800 text-zinc-400'
              }`}
            >
              <span className="text-xs font-bold block">Test Oficial</span>
            </button>
          </div>

          <div className="space-y-4">
            <div>
              <label className="text-[11px] font-bold text-zinc-300 uppercase block mb-1.5">
                Nombre del Evento *
              </label>
              <input
                type="text"
                required
                value={editNombre}
                onChange={(e) => setEditNombre(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-zinc-900 border border-zinc-800 rounded-xl text-white text-xs focus:outline-none focus:border-[#02D7E5]"
              />
            </div>

            <SelectorFechaHoraVenezuela
              value={editFechaHoraVe}
              onChange={setEditFechaHoraVe}
            />
          </div>

          <div>
            <label className="text-[11px] font-bold text-zinc-300 uppercase block mb-1.5">
              Modalidades Activas
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {MODALIDADES_EVENTO.map((mod) => {
                const checked = editModalidades.includes(mod.code)
                return (
                  <button
                    key={mod.code}
                    type="button"
                    onClick={() => handleToggleEditModalidad(mod.code)}
                    className={`p-2.5 rounded-xl border text-left text-xs font-bold flex items-center justify-between cursor-pointer ${
                      checked
                        ? 'bg-[#02D7E5]/15 border-[#02D7E5] text-white'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-500'
                    }`}
                  >
                    <span>{mod.label}</span>
                    {checked && (
                      <Check className="w-3.5 h-3.5 text-[#02D7E5]" />
                    )}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="pt-2 border-t border-white/10">
            <label className="text-[11px] font-bold text-zinc-300 uppercase block mb-2">
              Estructura de Heats del Evento
            </label>
            <ConfiguradorHeats
              heats={heatsConfigLocal}
              onChange={setHeatsConfigLocal}
              modalidadesPermitidas={editModalidades}
              compact
            />
          </div>

          <div>
            <label className="text-[11px] font-bold text-zinc-300 uppercase block mb-1.5">
              Descripción
            </label>
            <textarea
              rows={2}
              value={editDescripcion}
              onChange={(e) => setEditDescripcion(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-zinc-900 border border-zinc-800 rounded-xl text-white text-xs focus:outline-none focus:border-[#02D7E5] resize-none"
            />
          </div>
        </form>
      </ModalLateralDerecho>

      {/* =====================================================================
          MODAL LATERAL DERECHO 2: INSCRIBIR / EDITAR ATLETA EN EL EVENTO
      ===================================================================== */}
      <ModalLateralDerecho
        isOpen={drawerParticipanteOpen}
        onClose={() => setDrawerParticipanteOpen(false)}
        disabledClose={isSubmitting}
        subtitulo={evento.nombre}
        titulo="Configurar Participante"
        icono={<Users className="w-5 h-5" />}
        footer={
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerParticipanteOpen(false)}
              disabled={isSubmitting}
              className="flex-1 py-3 rounded-2xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-bold text-xs cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="form-participante-ws"
              disabled={isSubmitting}
              className="flex-[2] py-3 rounded-2xl bg-[#02D7E5] hover:bg-[#02D7E5]/90 text-black font-extrabold text-xs shadow-lg shadow-[#02D7E5]/20 cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? 'Guardando...' : 'Guardar Participante'}
            </button>
          </div>
        }
      >
        <form
          id="form-participante-ws"
          onSubmit={handleGuardarParticipante}
          className="space-y-4"
        >
          <div>
            <label className="text-[11px] font-bold text-zinc-300 uppercase block mb-1.5">
              Atleta *
            </label>
            <select
              required
              value={partUsuarioId}
              onChange={(e) => setPartUsuarioId(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-zinc-900 border border-zinc-800 rounded-xl text-white text-xs focus:outline-none focus:border-[#02D7E5]"
            >
              <option value="">-- Seleccionar Atleta --</option>
              {directorioAtletas.map((a) => {
                const label = `${a.nombres}${a.cedula ? ` (${a.cedula})` : ''}`
                return (
                  <option key={a.id} value={a.id}>
                    {label}
                  </option>
                )
              })}
            </select>
          </div>

          <div>
            <label className="text-[11px] font-bold text-zinc-300 uppercase block mb-1.5">
              Modalidad *
            </label>
            <select
              value={partModalidad}
              onChange={(e) =>
                setPartModalidad(e.target.value as ModalidadEvento)
              }
              className="w-full px-3.5 py-2.5 bg-zinc-900 border border-zinc-800 rounded-xl text-white text-xs focus:outline-none focus:border-[#02D7E5]"
            >
              {MODALIDADES_EVENTO.map((m) => (
                <option key={m.code} value={m.code}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-bold text-zinc-300 uppercase block mb-1.5">
                Dorsal (#)
              </label>
              <input
                type="text"
                value={partDorsal}
                onChange={(e) => setPartDorsal(e.target.value)}
                placeholder="Ej. 105"
                className="w-full px-3.5 py-2.5 bg-zinc-900 border border-zinc-800 rounded-xl text-white text-xs focus:outline-none focus:border-[#02D7E5]"
              />
            </div>

            <div>
              <label className="text-[11px] font-bold text-zinc-300 uppercase block mb-1.5">
                Heat Asignado
              </label>
              <select
                value={partHeat}
                onChange={(e) => {
                  const val = e.target.value
                  setPartHeat(val)
                  const foundHeat = tarjetasHeats.find((h) => h.nombre === val)
                  if (foundHeat?.horaSalida) {
                    setPartSalida(formatHora12h(foundHeat.horaSalida))
                  }
                }}
                className="w-full px-3.5 py-2.5 bg-zinc-900 border border-zinc-800 rounded-xl text-white text-xs focus:outline-none focus:border-[#02D7E5]"
              >
                <option value="">-- Sin Heat Asignado --</option>
                {tarjetasHeats.map((h) => (
                  <option key={h.key} value={h.nombre}>
                    {h.nombre}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label className="text-[11px] font-bold text-zinc-300 uppercase block mb-1.5">
                Hora de Salida (Formato 12h AM/PM)
              </label>
              <SelectorHora12h
                value={partSalida}
                onChange={setPartSalida}
                allowClear
              />
            </div>

            {partModalidad.startsWith('DUPLA_') && (
              <div className="space-y-3 pt-1 border-t border-white/10">
                <div>
                  <label className="text-[11px] font-bold text-zinc-300 uppercase block mb-1.5">
                    Compañero/a Registrado (2º integrante)
                  </label>
                  <select
                    value={partPartnerUsuarioId}
                    onChange={(e) => {
                      const pid = e.target.value
                      setPartPartnerUsuarioId(pid)
                      const found = directorioAtletas.find((a) => a.id === pid)
                      if (found) setPartPartner(found.nombres)
                    }}
                    className="w-full px-3.5 py-2.5 bg-zinc-900 border border-zinc-800 rounded-xl text-white text-xs focus:outline-none focus:border-[#02D7E5]"
                  >
                    <option value="">-- Seleccionar Compañero Registrado --</option>
                    {directorioAtletas
                      .filter((a) => a.id !== partUsuarioId)
                      .map((a) => {
                        const label = `${a.nombres}${a.cedula ? ` (${a.cedula})` : ''}`
                        return (
                          <option key={a.id} value={a.id}>
                            {label}
                          </option>
                        )
                      })}
                  </select>
                  <p className="text-[10px] text-zinc-500 mt-1">
                    Se crearán ambas inscripciones bajo el mismo equipo_id respetando el orden [Titular] &amp; [Compañero].
                  </p>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-zinc-300 uppercase block mb-1.5">
                    Nombre Manual del Partner (Solo si no tiene cuenta)
                  </label>
                  <input
                    type="text"
                    value={partPartner}
                    onChange={(e) => setPartPartner(e.target.value)}
                    placeholder="Nombre del partner"
                    className="w-full px-3.5 py-2.5 bg-zinc-900 border border-zinc-800 rounded-xl text-white text-xs focus:outline-none focus:border-[#02D7E5]"
                  />
                </div>
              </div>
            )}
          </div>
        </form>
      </ModalLateralDerecho>

      {/* =====================================================================
          MODAL LATERAL DERECHO 3: CONFIRMACIÓN DE ELIMINACIÓN DEL EVENTO
      ===================================================================== */}
      <ModalLateralDerecho
        isOpen={drawerEliminarOpen}
        onClose={() => setDrawerEliminarOpen(false)}
        disabledClose={isSubmitting}
        subtitulo="Acción Irreversible"
        titulo="Eliminar Evento"
        icono={<AlertTriangle className="w-5 h-5 text-red-400" />}
        footer={
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerEliminarOpen(false)}
              disabled={isSubmitting}
              className="flex-1 py-3 rounded-2xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-bold text-xs cursor-pointer disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleConfirmarEliminarEvento}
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
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 space-y-2">
            <p className="text-sm font-bold text-white">
              ¿Confirmas eliminar &quot;{evento.nombre}&quot;?
            </p>
            <p className="text-xs text-zinc-300 leading-relaxed">
              Se eliminarán de forma definitiva el evento, sus heats configurados, las inscripciones de atletas ({participantesLocal.length}) y los tiempos registrados ({totalTiemposCargados}).
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-zinc-900/80 border border-zinc-800 text-xs text-zinc-400">
            💡 Si solo deseas ocultarlo sin borrar los registros históricos, usa el botón{' '}
            <strong className="text-amber-300">Archivar</strong>.
          </div>
        </div>
      </ModalLateralDerecho>
    </div>
  )
}
