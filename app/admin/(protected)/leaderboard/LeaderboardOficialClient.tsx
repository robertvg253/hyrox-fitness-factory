'use client'

import React, { useState, useMemo, useRef, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { toggleTablaLiberadaEventoAction } from '../eventos/actions'
import InlineTiempoCell from '@/components/admin/InlineTiempoCell'
import toast from 'react-hot-toast'
import {
  Trophy,
  Globe,
  Lock,
  Search,
  Flame,
  TrendingDown,
  TrendingUp,
  Minus,
  Eye,
  EyeOff,
  X,
  Users,
  User,
  Medal,
  Calendar,
  Filter,
  Pencil,
} from 'lucide-react'
import {
  Categoria,
  Evento,
  ModalidadEvento,
  TipoEvento,
  MODALIDADES_EVENTO,
  MODALIDADES_LABELS,
} from '@/src/types'
import { formatDiffMs, formatHora12h } from '@/src/utils/time'

export interface AtletaLeaderboardItem {
  id: string
  eventoId: string
  equipoId?: string | null
  usuarioId: string
  partnerUsuarioId?: string | null
  dorsal?: string | null
  posicion: number | null
  nombres: string
  partnerNombres?: string | null
  cedula?: string
  partnerCedula?: string
  cedulasTexto?: string
  modalidad: ModalidadEvento
  categoriaId?: string | null
  categoriaNombre?: string | null
  categoriaTipo?: 'individual' | 'dupla' | null
  heatAsignado: string
  salidaAsignada?: string | null
  promedioFormato: string
  promedioMs: number
  tiempoFormato: string | null
  tiempoMs: number | null
  diferenciaMs: number | null
  diferenciaTexto: string
}

interface LeaderboardClientProps {
  eventos: Evento[]
  initialEventoId: string | null
  categorias: Categoria[]
  itemsPorEvento: Record<string, AtletaLeaderboardItem[]>
}

export default function LeaderboardOficialClient({
  eventos,
  initialEventoId,
  categorias,
  itemsPorEvento,
}: LeaderboardClientProps) {
  const router = useRouter()

  // Filtro de Tipo de Evento ('TODOS' | 'SIMULACRO' | 'TEST')
  const [filtroTipoEvento, setFiltroTipoEvento] = useState<'TODOS' | TipoEvento>('TODOS')

  // Eventos filtrados por tipo
  const eventosVisibles = useMemo(() => {
    if (filtroTipoEvento === 'TODOS') return eventos
    return eventos.filter((e) => e.tipo === filtroTipoEvento)
  }, [eventos, filtroTipoEvento])

  // Evento actualmente seleccionado
  const [selectedEventoId, setSelectedEventoId] = useState<string>(
    initialEventoId || eventos[0]?.id || ''
  )

  const eventoActual = useMemo(() => {
    return (
      eventosVisibles.find((e) => e.id === selectedEventoId) ||
      eventosVisibles[0] ||
      eventos[0] ||
      null
    )
  }, [eventosVisibles, selectedEventoId, eventos])

  const [itemsPorEventoLocal, setItemsPorEventoLocal] =
    useState<Record<string, AtletaLeaderboardItem[]>>(itemsPorEvento)

  useEffect(() => {
    setItemsPorEventoLocal(itemsPorEvento)
  }, [itemsPorEvento])

  const items = useMemo(() => {
    if (!eventoActual) return []
    return itemsPorEventoLocal[eventoActual.id] || []
  }, [eventoActual, itemsPorEventoLocal])

  // Pestaña activa de Modalidad / Categoría
  const [activeTab, setActiveTab] = useState<string>('overall_individual')
  const [busqueda, setBusqueda] = useState('')
  const [heatFiltro, setHeatFiltro] = useState('TODOS')
  const [modalLiberar, setModalLiberar] = useState(false)
  const [isProcessing, setIsProcessing] = useState(false)
  const lockRef = useRef(false)

  const tablaLiberada = Boolean(eventoActual?.tabla_liberada)

  // Modalidades disponibles en el evento actual
  const modalidadesDelEvento = useMemo(() => {
    if (!eventoActual) return MODALIDADES_EVENTO
    const activas = Array.isArray(eventoActual.modalidades_activas)
      ? eventoActual.modalidades_activas
      : []
    if (activas.length === 0) return MODALIDADES_EVENTO
    return MODALIDADES_EVENTO.filter(
      (m) => activas.includes(m.code) || items.some((i) => i.modalidad === m.code)
    )
  }, [eventoActual, items])

  // 1. Filtrar atletas según la pestaña activa (Modalidad o Categoría)
  const itemsPorTab = useMemo(() => {
    const tabKey = (activeTab || '').toUpperCase().trim()

    if (tabKey === 'OVERALL_INDIVIDUAL') {
      return items.filter(
        (i) =>
          i.categoriaTipo === 'individual' ||
          i.modalidad === 'INDIVIDUAL_M' ||
          i.modalidad === 'INDIVIDUAL_F'
      )
    }

    if (tabKey === 'OVERALL_DUPLA' || tabKey === 'OVERALL_DUPLAS') {
      return items.filter(
        (i) =>
          i.categoriaTipo === 'dupla' ||
          i.modalidad === 'DUPLA_M' ||
          i.modalidad === 'DUPLA_F' ||
          i.modalidad === 'DUPLA_MIXTA'
      )
    }

    // Filtrado por Modalidad Oficial ('INDIVIDUAL_M', 'INDIVIDUAL_F', 'DUPLA_M', 'DUPLA_F', 'DUPLA_MIXTA')
    if (MODALIDADES_EVENTO.some((m) => m.code === tabKey)) {
      return items.filter((i) => i.modalidad === tabKey)
    }

    // Fallback a Categoría heredada por ID o Nombre
    const tabLower = activeTab.toLowerCase().trim()
    return items.filter(
      (i) =>
        i.categoriaId?.toLowerCase().trim() === tabLower ||
        i.categoriaNombre?.toLowerCase().trim() === tabLower
    )
  }, [items, activeTab])

  // 2. Ranking estricto ordenado por `tiempo_ms ASC` (precisión de milisegundos incorruptible)
  const itemsRankeados = useMemo(() => {
    const conTiempo = itemsPorTab.filter(
      (i) => typeof i.tiempoMs === 'number' && Number.isFinite(i.tiempoMs) && i.tiempoMs > 0
    )
    conTiempo.sort((a, b) => (a.tiempoMs || 0) - (b.tiempoMs || 0))

    const rankeadosConPos = conTiempo.map((item, index) => ({
      ...item,
      posicion: index + 1,
    }))

    const sinTiempo = itemsPorTab
      .filter((i) => i.tiempoMs === null || i.tiempoMs <= 0)
      .map((item) => ({
        ...item,
        posicion: null,
      }))
    sinTiempo.sort((a, b) => a.nombres.localeCompare(b.nombres))

    return [...rankeadosConPos, ...sinTiempo]
  }, [itemsPorTab])

  // 3. Heats dinámicos disponibles en el tab activo
  const heatsEnTab = useMemo(() => {
    const set = new Set<string>()
    itemsPorTab.forEach((i) => {
      if (i.heatAsignado && i.heatAsignado !== 'Sin Asignar') {
        set.add(i.heatAsignado)
      }
    })
    const list = Array.from(set)
    list.sort((a, b) => {
      const numA = parseInt(a.match(/\d+/)?.[0] || '0', 10)
      const numB = parseInt(b.match(/\d+/)?.[0] || '0', 10)
      return numA - numB
    })
    return ['TODOS', ...list]
  }, [itemsPorTab])

  // 4. Filtrar por búsqueda y Heat
  const itemsFiltrados = useMemo(() => {
    return itemsRankeados.filter((item) => {
      const matchHeat = heatFiltro === 'TODOS' || item.heatAsignado === heatFiltro
      const q = busqueda.trim().toLowerCase()
      if (!q) return matchHeat

      const qSinHash = q.replace(/^#/, '')
      const qCleanNum = qSinHash.replace(/^0+/, '')
      const dorsalClean = item.dorsal ? item.dorsal.replace(/^0+/, '') : ''

      const matchDorsal = !!(
        item.dorsal &&
        (item.dorsal.toLowerCase().includes(q) ||
          `#${item.dorsal.toLowerCase()}`.includes(q) ||
          (qCleanNum && (dorsalClean === qCleanNum || dorsalClean.includes(qCleanNum))))
      )

      const matchBusqueda =
        item.nombres.toLowerCase().includes(q) ||
        (item.partnerNombres && item.partnerNombres.toLowerCase().includes(q)) ||
        (item.cedula && item.cedula.toLowerCase().includes(q)) ||
        (item.partnerCedula && item.partnerCedula.toLowerCase().includes(q)) ||
        (item.cedulasTexto && item.cedulasTexto.toLowerCase().includes(q)) ||
        matchDorsal

      return matchHeat && matchBusqueda
    })
  }, [itemsRankeados, heatFiltro, busqueda])

  const handleTabChange = (tabKey: string) => {
    setActiveTab(tabKey)
    setHeatFiltro('TODOS')
  }

  // Confirmar liberación de la tabla
  const handleConfirmarLiberacion = async () => {
    if (!eventoActual?.id || lockRef.current || isProcessing) return
    lockRef.current = true
    setIsProcessing(true)
    const toastId = toast.loading('Liberando tabla de posiciones a los atletas...')
    try {
      const res = await toggleTablaLiberadaEventoAction(eventoActual.id, true)
      if (res.success) {
        toast.success('¡Tabla de posiciones liberada y visible para todos los usuarios!', {
          id: toastId,
          duration: 3500,
        })
        setModalLiberar(false)
        router.refresh()
      } else {
        toast.error(res.error || 'Error al liberar la tabla.', { id: toastId })
      }
    } catch {
      toast.error('Error de red al liberar la tabla.', { id: toastId })
    } finally {
      setIsProcessing(false)
      lockRef.current = false
    }
  }

  // Ocultar tabla de posiciones
  const handleOcultarTabla = async () => {
    if (!eventoActual?.id || lockRef.current || isProcessing) return
    lockRef.current = true
    setIsProcessing(true)
    const toastId = toast.loading('Ocultando tabla de posiciones...')
    try {
      const res = await toggleTablaLiberadaEventoAction(eventoActual.id, false)
      if (res.success) {
        toast.success('Tabla de posiciones ocultada. Ahora está en modo privado.', {
          id: toastId,
        })
        router.refresh()
      } else {
        toast.error(res.error || 'Error al ocultar la tabla.', { id: toastId })
      }
    } catch {
      toast.error('Error de red al ocultar la tabla.', { id: toastId })
    } finally {
      setIsProcessing(false)
      lockRef.current = false
    }
  }

  const countIndiv = useMemo(() => {
    return items.filter(
      (i) =>
        i.categoriaTipo === 'individual' ||
        i.modalidad === 'INDIVIDUAL_M' ||
        i.modalidad === 'INDIVIDUAL_F'
    ).length
  }, [items])

  const countDupla = useMemo(() => {
    return items.filter(
      (i) =>
        i.categoriaTipo === 'dupla' ||
        i.modalidad === 'DUPLA_M' ||
        i.modalidad === 'DUPLA_F' ||
        i.modalidad === 'DUPLA_MIXTA'
    ).length
  }, [items])

  return (
    <div className="space-y-6">
      {/* 0. Selector Dinámico de Eventos (Activos e Históricos, Filtrable por TEST / SIMULACRO) */}
      <div className="p-5 rounded-3xl bg-zinc-950/85 border border-white/10 backdrop-blur-xl shadow-xl space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#02D7E5]" />
            <span className="text-xs font-bold uppercase tracking-wider text-white">
              Selector Dinámico de Eventos (Activos e Históricos)
            </span>
          </div>

          {/* Filtro por Tipo de Evento: Todos / Simulacros / Tests */}
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold text-zinc-400 flex items-center gap-1">
              <Filter className="w-3.5 h-3.5 text-[#02D7E5]" />
              Tipo:
            </span>
            {(['TODOS', 'SIMULACRO', 'TEST'] as const).map((tipoBtn) => {
              const active = filtroTipoEvento === tipoBtn
              return (
                <button
                  key={tipoBtn}
                  type="button"
                  onClick={() => {
                    setFiltroTipoEvento(tipoBtn)
                    const filtrados =
                      tipoBtn === 'TODOS'
                        ? eventos
                        : eventos.filter((e) => e.tipo === tipoBtn)
                    if (filtrados.length > 0) {
                      setSelectedEventoId(filtrados[0].id)
                    }
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    active
                      ? 'bg-[#02D7E5] text-black shadow-md shadow-[#02D7E5]/20'
                      : 'bg-zinc-900 text-zinc-400 hover:text-white border border-white/5'
                  }`}
                >
                  {tipoBtn === 'TODOS'
                    ? 'Todos'
                    : tipoBtn === 'SIMULACRO'
                    ? 'Simulacros'
                    : 'Tests'}
                </button>
              )
            })}
          </div>
        </div>

        {/* Selector desplegable y píldoras de Eventos */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <select
            value={eventoActual?.id || ''}
            onChange={(e) => setSelectedEventoId(e.target.value)}
            className="w-full sm:w-96 px-4 py-2.5 rounded-2xl bg-zinc-900 border border-zinc-800 text-white text-xs font-bold focus:outline-none focus:border-[#02D7E5]"
          >
            {eventosVisibles.map((ev) => {
              const optionLabel = `[${ev.tipo}] ${ev.nombre} (${ev.estado.replace(/_/g, ' ')})`
              return (
                <option key={ev.id} value={ev.id}>
                  {optionLabel}
                </option>
              )
            })}
          </select>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {eventosVisibles.slice(0, 5).map((ev) => {
              const isSelected = eventoActual?.id === ev.id
              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => setSelectedEventoId(ev.id)}
                  className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center gap-1.5 ${
                    isSelected
                      ? 'bg-white text-black border-white shadow-md'
                      : 'bg-zinc-900/70 text-zinc-400 border-zinc-800 hover:text-white'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      ev.tipo === 'TEST' ? 'bg-amber-400' : 'bg-[#02D7E5]'
                    }`}
                  />
                  <span>{ev.nombre}</span>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* 1. Barra de Control de Publicación y Estado */}
      <div className="p-5 md:p-6 rounded-3xl bg-zinc-950/85 border border-white/10 backdrop-blur-xl shadow-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={`px-2.5 py-0.5 rounded-lg text-[10px] font-extrabold uppercase tracking-wider border ${
                eventoActual?.tipo === 'TEST'
                  ? 'bg-amber-400/15 text-amber-300 border-amber-400/30'
                  : 'bg-[#02D7E5]/15 text-[#02D7E5] border-[#02D7E5]/30'
              }`}
            >
              {eventoActual?.tipo || 'SIMULACRO'}
            </span>

            {tablaLiberada ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                <Eye className="w-3.5 h-3.5" />
                ESTADO: RANKING PÚBLICO
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-zinc-900 text-zinc-400 border border-zinc-800">
                <EyeOff className="w-3.5 h-3.5" />
                ESTADO: RANKING OCULTO
              </span>
            )}

            {eventoActual?.estado === 'FINALIZADO' && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-500/15 text-amber-300 border border-amber-500/40">
                <Pencil className="w-3 h-3" />
                MODO CORRECCIÓN POST-PUBLICACIÓN
              </span>
            )}
          </div>

          <h2 className="text-2xl font-bold text-white tracking-tight">
            {eventoActual?.nombre || 'Competición'}
          </h2>
          <p className="text-xs text-zinc-400">
            Ordenamiento estricto por <code className="text-[#02D7E5]">tiempo_ms ASC</code> en formato oficial <code className="text-white">HH:MM:SS.mmm</code>.
          </p>
        </div>

        {/* Botón Exclusivo de Publicación */}
        <div>
          {!tablaLiberada ? (
            <button
              type="button"
              onClick={() => setModalLiberar(true)}
              disabled={!eventoActual || isProcessing}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-[#02D7E5] hover:bg-[#02D7E5]/90 text-black font-extrabold text-sm shadow-xl shadow-[#02D7E5]/25 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
            >
              <Globe className="w-4 h-4 text-black" />
              <span>Mostrar Ranking a Usuarios</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleOcultarTabla}
              disabled={isProcessing || !eventoActual}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 font-bold text-xs active:scale-95 transition-all cursor-pointer disabled:opacity-50"
            >
              <Lock className="w-4 h-4 text-zinc-400" />
              <span>Ocultar Ranking a Usuarios</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. Sistema de Navegación por Pestañas (Overalls + Modalidades Oficiales) */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none border-b border-zinc-900 pt-1">
        {/* Tab 1: Overall Individual */}
        <button
          type="button"
          onClick={() => handleTabChange('overall_individual')}
          className={`shrink-0 flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'overall_individual'
              ? 'bg-[#02D7E5] text-black shadow-lg shadow-[#02D7E5]/25'
              : 'bg-zinc-900/90 text-zinc-400 hover:text-white border border-white/5'
          }`}
        >
          <User className="w-3.5 h-3.5" />
          <span>Overall Individual</span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
              activeTab === 'overall_individual'
                ? 'bg-black text-[#02D7E5]'
                : 'bg-white/10 text-zinc-300'
            }`}
          >
            {countIndiv}
          </span>
        </button>

        {/* Tab 2: Overall Duplas */}
        <button
          type="button"
          onClick={() => handleTabChange('overall_dupla')}
          className={`shrink-0 flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'overall_dupla'
              ? 'bg-[#02D7E5] text-black shadow-lg shadow-[#02D7E5]/25'
              : 'bg-zinc-900/90 text-zinc-400 hover:text-white border border-white/5'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Overall Duplas</span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
              activeTab === 'overall_dupla'
                ? 'bg-black text-[#02D7E5]'
                : 'bg-white/10 text-zinc-300'
            }`}
          >
            {countDupla}
          </span>
        </button>

        <div className="h-6 w-px bg-zinc-800 mx-1 shrink-0" />

        {/* Tabs por Modalidad Oficial (INDIVIDUAL_M, INDIVIDUAL_F, DUPLA_M, DUPLA_F, DUPLA_MIXTA) */}
        {modalidadesDelEvento.map((mod) => {
          const isSelected = activeTab === mod.code
          const countMod = items.filter((i) => i.modalidad === mod.code).length

          return (
            <button
              key={mod.code}
              type="button"
              onClick={() => handleTabChange(mod.code)}
              className={`shrink-0 flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer ${
                isSelected
                  ? 'bg-amber-400 text-black shadow-lg shadow-amber-400/25'
                  : 'bg-zinc-900/90 text-zinc-400 hover:text-white border border-white/5'
              }`}
            >
              <Medal className="w-3.5 h-3.5" />
              <span>{mod.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                  isSelected ? 'bg-black text-amber-400' : 'bg-white/10 text-zinc-300'
                }`}
              >
                {countMod}
              </span>
            </button>
          )
        })}
      </div>

      {/* 3. Filtros Secundarios y Búsqueda */}
      <div className="p-4 md:p-5 rounded-3xl bg-zinc-950/70 border border-white/10 backdrop-blur-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2 overflow-x-auto pb-1">
          <span className="text-xs font-bold text-zinc-500 mr-1 flex items-center gap-1">
            <Flame className="w-3.5 h-3.5 text-amber-400" />
            Heats:
          </span>
          {heatsEnTab.map((heat) => {
            const isSel = heatFiltro === heat
            return (
              <button
                key={heat}
                type="button"
                onClick={() => setHeatFiltro(heat)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 ${
                  isSel
                    ? 'bg-[#02D7E5] text-black shadow-md shadow-[#02D7E5]/20'
                    : 'bg-zinc-900 text-zinc-400 hover:text-white border border-white/5'
                }`}
              >
                {heat}
              </button>
            )
          })}
        </div>

        <div className="relative w-full md:w-64 shrink-0">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Buscar por atleta, CI o # dorsal..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-zinc-900/90 border border-white/10 rounded-xl text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#02D7E5]"
          />
        </div>
      </div>

      {/* 4. Tabla de Leaderboard con Precisión HH:MM:SS.mmm */}
      <div className="rounded-3xl bg-zinc-950/80 border border-white/10 backdrop-blur-xl overflow-hidden shadow-2xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/10 bg-zinc-900/40 text-[11px] font-bold text-zinc-400 uppercase tracking-wider">
                <th className="py-3.5 px-4 text-center w-16">Pos</th>
                <th className="py-3.5 px-4">Atleta</th>
                <th className="py-3.5 px-4 text-center">Modalidad</th>
                <th className="py-3.5 px-4 text-center">Heat</th>
                <th className="py-3.5 px-4 text-center">Promedio Previo</th>
                <th className="py-3.5 px-4 text-center">Tiempo Oficial (HH:MM:SS.mmm)</th>
                <th className="py-3.5 px-4 text-center">Diferencia</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-xs">
              {itemsFiltrados.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-zinc-500">
                    No se encontraron atletas registrados para esta modalidad o filtro.
                  </td>
                </tr>
              ) : (
                itemsFiltrados.map((item) => {
                  const tieneTiempo =
                    typeof item.tiempoMs === 'number' && item.tiempoMs > 0
                  const esPodio =
                    tieneTiempo && item.posicion !== null && item.posicion <= 3

                  return (
                    <tr
                      key={`${item.eventoId}-${item.usuarioId}`}
                      className="hover:bg-white/[0.02] transition-colors"
                    >
                      {/* Posición */}
                      <td className="py-3.5 px-4 text-center font-bold">
                        {tieneTiempo && item.posicion !== null ? (
                          item.posicion === 1 ? (
                            <span className="inline-flex items-center justify-center w-7 h-7 rounded-xl bg-amber-400 text-black font-extrabold text-xs shadow-md shadow-amber-400/25">
                              🥇
                            </span>
                          ) : item.posicion === 2 ? (
                            <span className="inline-flex items-center justify-center w-7 h-7 rounded-xl bg-zinc-300 text-black font-extrabold text-xs shadow-md">
                              🥈
                            </span>
                          ) : item.posicion === 3 ? (
                            <span className="inline-flex items-center justify-center w-7 h-7 rounded-xl bg-amber-700 text-white font-extrabold text-xs shadow-md">
                              🥉
                            </span>
                          ) : (
                            <span className="text-zinc-400 font-bold">
                              #{item.posicion}
                            </span>
                          )
                        ) : (
                          <span className="inline-block px-2 py-0.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-500 font-bold text-[10px]">
                            DNF
                          </span>
                        )}
                      </td>

                      {/* Atleta */}
                      <td className="py-3.5 px-4">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            {item.dorsal ? (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold bg-[#02D7E5]/15 text-[#02D7E5] border border-[#02D7E5]/30 shrink-0">
                                #{item.dorsal}
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-1 py-0.5 rounded-md text-[9px] font-mono font-semibold bg-zinc-800 text-zinc-500 border border-zinc-700/50 shrink-0">
                                S/D
                              </span>
                            )}
                            <p
                              className={`font-bold text-sm ${
                                esPodio ? 'text-white' : 'text-zinc-200'
                              }`}
                            >
                              {item.nombres}
                              {item.partnerNombres && (
                                <span className="text-[#02D7E5] font-semibold text-xs ml-1.5">
                                  & {item.partnerNombres}
                                </span>
                              )}
                            </p>
                          </div>
                          {(item.cedulasTexto || item.cedula) && (
                            <p className="text-[10px] text-zinc-500">
                              CI: {item.cedulasTexto || item.cedula}
                            </p>
                          )}
                        </div>
                      </td>

                      {/* Modalidad */}
                      <td className="py-3.5 px-4 text-center">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg bg-zinc-900 border border-white/10 text-[11px] font-bold text-[#02D7E5]">
                          {MODALIDADES_LABELS[item.modalidad] ||
                            item.categoriaNombre ||
                            item.modalidad}
                        </span>
                      </td>

                      {/* Heat */}
                      <td className="py-3.5 px-4 text-center">
                        <div className="inline-flex flex-col items-center gap-0.5">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-zinc-900 border border-white/10 text-xs font-bold text-white max-w-[180px] truncate">
                            <Flame className="w-3 h-3 text-amber-400 shrink-0" />
                            <span className="truncate">{item.heatAsignado}</span>
                          </span>
                          {item.salidaAsignada && (
                            <span className="text-[10px] text-zinc-400 font-semibold">
                              {formatHora12h(item.salidaAsignada)}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Promedio Previo */}
                      <td className="py-3.5 px-4 text-center text-zinc-400 font-mono font-semibold">
                        {item.promedioFormato}
                      </td>

                      {/* Tiempo Final Oficial en HH:MM:SS.mmm (Edición inline directa) */}
                      <td className="py-3.5 px-4 text-center">
                        <InlineTiempoCell
                          eventoId={item.eventoId}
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
                          emptyLabel="DNF"
                          emptyVariant="dnf"
                          onSaved={(nuevoTiempoMs, nuevoFormato) => {
                            setItemsPorEventoLocal((prev) => {
                              const listaEvento = prev[item.eventoId] || []
                              return {
                                ...prev,
                                [item.eventoId]: listaEvento.map((row) => {
                                  if (row.usuarioId !== item.usuarioId) return row
                                  const diff =
                                    row.promedioMs > 0
                                      ? nuevoTiempoMs - row.promedioMs
                                      : null
                                  return {
                                    ...row,
                                    tiempoMs: nuevoTiempoMs,
                                    tiempoFormato: nuevoFormato,
                                    diferenciaMs: diff,
                                    diferenciaTexto: formatDiffMs(diff),
                                  }
                                }),
                              }
                            })
                            router.refresh()
                          }}
                        />
                      </td>

                      {/* Diferencia vs Promedio */}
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
                          <span className="text-zinc-600 font-semibold">—</span>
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

      {/* DRAWER LATERAL: Confirmación para Liberar Tabla de Posiciones */}
      <div
        className={`fixed inset-0 z-50 transition-opacity duration-300 ${
          modalLiberar ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div
          className="absolute inset-0 bg-black/80 backdrop-blur-sm cursor-pointer"
          onClick={() => !isProcessing && setModalLiberar(false)}
        />

        <div
          className={`absolute inset-y-0 right-0 w-full sm:w-96 bg-zinc-950 border-l border-white/10 shadow-2xl p-6 flex flex-col justify-between transform transition-transform duration-300 ease-in-out ${
            modalLiberar ? 'translate-x-0' : 'translate-x-full'
          }`}
        >
          <div className="space-y-6">
            <div className="flex items-center justify-between pb-4 border-b border-white/10">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[#02D7E5]/10 border border-[#02D7E5]/30 flex items-center justify-center text-[#02D7E5]">
                  <Trophy className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-[#02D7E5]">
                    Confirmación
                  </span>
                  <h3 className="text-lg font-bold text-white tracking-tight">
                    Liberar Tabla
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !isProcessing && setModalLiberar(false)}
                className="p-1.5 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-zinc-900/70 border border-zinc-800 text-xs text-zinc-300 leading-relaxed">
                ¿Estás seguro que deseas liberar la tabla de posiciones de{' '}
                <strong className="text-white">{eventoActual?.nombre}</strong>? Todos los atletas podrán consultar el ranking ordenado en milisegundos.
              </div>

              <div className="p-3.5 rounded-2xl bg-cyan-950/20 border border-[#02D7E5]/20 flex items-start gap-2.5">
                <Globe className="w-4 h-4 text-[#02D7E5] shrink-0 mt-0.5" />
                <p className="text-[11px] text-[#02D7E5] font-semibold leading-relaxed">
                  Esta acción hace pública la clasificación oficial en tiempo real para todos los participantes.
                </p>
              </div>
            </div>
          </div>

          <div className="pt-6 border-t border-white/10 flex items-center gap-3">
            <button
              type="button"
              onClick={() => setModalLiberar(false)}
              disabled={isProcessing}
              className="flex-1 py-3 rounded-2xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-bold text-xs border border-zinc-800 transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleConfirmarLiberacion}
              disabled={isProcessing}
              className="flex-1 py-3 rounded-2xl bg-[#02D7E5] hover:bg-[#02D7E5]/90 text-black font-extrabold text-xs shadow-lg shadow-[#02D7E5]/25 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
            >
              {isProcessing ? 'Liberando...' : 'Confirmar y Liberar'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
