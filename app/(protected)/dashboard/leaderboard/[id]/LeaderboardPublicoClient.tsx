'use client'

import React, { useState, useMemo } from 'react'
import Link from 'next/link'
import {
  Trophy,
  ArrowLeft,
  Search,
  X,
  Users,
  User,
  Calendar,
  Filter,
  Lock,
  Clock,
} from 'lucide-react'
import {
  Categoria,
  Evento,
  ModalidadEvento,
  TipoEvento,
  MODALIDADES_EVENTO,
  MODALIDADES_LABELS,
} from '@/src/types'
import { formatMsToTime } from '@/src/utils/time'

export interface AtletaPublicoItem {
  id: string
  eventoId: string
  equipoId?: string | null
  usuarioId: string
  partnerUsuarioId?: string | null
  dorsal?: string | null
  nombres: string
  partnerNombres?: string | null
  modalidad: ModalidadEvento
  categoriaId?: string | null
  categoriaNombre?: string | null
  categoriaTipo: 'individual' | 'dupla'
  tiempoMs: number | null
  tiempoFormato: string
}

interface LeaderboardPublicoClientProps {
  eventos: Evento[]
  initialEventoId: string
  categorias: Categoria[]
  itemsPorEvento: Record<string, AtletaPublicoItem[]>
  currentUserId: string
}

export default function LeaderboardPublicoClient({
  eventos,
  initialEventoId,
  categorias,
  itemsPorEvento,
  currentUserId,
}: LeaderboardPublicoClientProps) {
  const [filtroTipo, setFiltroTipo] = useState<'TODOS' | TipoEvento>('TODOS')
  const [selectedEventoId, setSelectedEventoId] = useState<string>(initialEventoId)
  const [activeTab, setActiveTab] = useState<string>('overall_individual')
  const [busqueda, setBusqueda] = useState<string>('')

  const eventosFiltrados = useMemo(() => {
    if (filtroTipo === 'TODOS') return eventos
    return eventos.filter((e) => e.tipo === filtroTipo)
  }, [eventos, filtroTipo])

  const eventoActual = useMemo(() => {
    return (
      eventosFiltrados.find((e) => e.id === selectedEventoId) ||
      eventosFiltrados[0] ||
      eventos[0]
    )
  }, [eventosFiltrados, selectedEventoId, eventos])

  const items = useMemo(() => {
    if (!eventoActual) return []
    return itemsPorEvento[eventoActual.id] || []
  }, [eventoActual, itemsPorEvento])

  // Modalidades activas en el evento seleccionado
  const modalidadesTabs = useMemo(() => {
    const activas = Array.isArray(eventoActual?.modalidades_activas)
      ? eventoActual.modalidades_activas
      : []
    if (activas.length === 0) return MODALIDADES_EVENTO
    return MODALIDADES_EVENTO.filter(
      (m) => activas.includes(m.code) || items.some((i) => i.modalidad === m.code)
    )
  }, [eventoActual, items])

  // Filtrado de atletas según la pestaña activa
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

    if (MODALIDADES_EVENTO.some((m) => m.code === tabKey)) {
      return items.filter((i) => i.modalidad === tabKey)
    }

    const tabLower = activeTab.toLowerCase().trim()
    return items.filter(
      (i) =>
        i.categoriaId?.toLowerCase().trim() === tabLower ||
        i.categoriaNombre?.toLowerCase().trim() === tabLower
    )
  }, [items, activeTab])

  // Ranking estricto ordenado por `tiempo_ms ASC`
  const itemsRankeados = useMemo(() => {
    const conTiempo = itemsPorTab.filter(
      (i) => typeof i.tiempoMs === 'number' && Number.isFinite(i.tiempoMs) && i.tiempoMs > 0
    )
    conTiempo.sort((a, b) => (a.tiempoMs || 0) - (b.tiempoMs || 0))

    const rankeadosConPos = conTiempo.map((item, index) => ({
      ...item,
      posicion: (index + 1) as number | null,
    }))

    const sinTiempo = itemsPorTab
      .filter((i) => i.tiempoMs === null || i.tiempoMs <= 0)
      .map((item) => ({
        ...item,
        posicion: null, // DNF
      }))
    sinTiempo.sort((a, b) => a.nombres.localeCompare(b.nombres))

    return [...rankeadosConPos, ...sinTiempo]
  }, [itemsPorTab])

  // Filtrar por búsqueda de nombre / partner / dorsal
  const itemsFiltrados = useMemo(() => {
    if (!busqueda.trim()) return itemsRankeados
    const q = busqueda.toLowerCase().trim()
    const qSinHash = q.replace(/^#/, '')
    const qCleanNum = qSinHash.replace(/^0+/, '')

    return itemsRankeados.filter((item) => {
      const matchAtleta = item.nombres.toLowerCase().includes(q)
      const matchPartner = item.partnerNombres
        ? item.partnerNombres.toLowerCase().includes(q)
        : false
      const matchCat = item.categoriaNombre
        ? item.categoriaNombre.toLowerCase().includes(q)
        : false
      const dorsalClean = item.dorsal ? item.dorsal.replace(/^0+/, '') : ''
      const matchDorsal = !!(
        item.dorsal &&
        (item.dorsal.toLowerCase().includes(q) ||
          `#${item.dorsal.toLowerCase()}`.includes(q) ||
          (qCleanNum && (dorsalClean === qCleanNum || dorsalClean.includes(qCleanNum))))
      )
      return matchAtleta || matchPartner || matchCat || matchDorsal
    })
  }, [itemsRankeados, busqueda])

  const totalClasificados = itemsRankeados.filter((i) => i.posicion !== null).length
  const totalDNF = itemsRankeados.filter((i) => i.posicion === null).length

  const miResultadoEnTab = useMemo(() => {
    return itemsRankeados.find(
      (i) =>
        i.usuarioId === currentUserId || i.partnerUsuarioId === currentUserId
    )
  }, [itemsRankeados, currentUserId])

  return (
    <div className="space-y-4 px-4 pt-3 pb-12 max-w-md mx-auto">
      {/* 1. Header Simple Móvil */}
      <div className="space-y-2">
        <Link
          href="/dashboard/competicion"
          className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Volver a Competición</span>
        </Link>

        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-md bg-[#02D7E5]/10 border border-[#02D7E5]/30 text-[#02D7E5] font-bold text-[10px] uppercase tracking-wider">
                Ranking Oficial • HH:MM:SS.mmm
              </span>
            </div>
            <h1 className="text-2xl font-bold text-white tracking-tight mt-1">
              Leaderboard Oficial
            </h1>
            <p className="text-xs text-zinc-400 font-medium">
              {eventoActual?.nombre || 'Competición Hyrox'}
            </p>
          </div>

          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#02D7E5]/20 to-black border border-[#02D7E5]/40 flex items-center justify-center shrink-0 shadow-lg shadow-[#02D7E5]/10">
            <Trophy className="w-5 h-5 text-[#02D7E5]" />
          </div>
        </div>
      </div>

      {/* 1.5 Selector Dinámico de Eventos (Filtrable por Test / Simulacro) */}
      <div className="p-3.5 rounded-2xl bg-zinc-950/90 border border-white/10 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1">
            <Calendar className="w-3 h-3 text-[#02D7E5]" />
            Evento Oficial
          </span>
          <div className="flex items-center gap-1">
            {(['TODOS', 'SIMULACRO', 'TEST'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setFiltroTipo(t)
                  const nextList =
                    t === 'TODOS' ? eventos : eventos.filter((e) => e.tipo === t)
                  if (nextList.length > 0) setSelectedEventoId(nextList[0].id)
                }}
                className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                  filtroTipo === t
                    ? 'bg-[#02D7E5] text-black'
                    : 'bg-zinc-900 text-zinc-400 hover:text-white'
                }`}
              >
                {t === 'TODOS' ? 'Todos' : t === 'SIMULACRO' ? 'Simulacros' : 'Tests'}
              </button>
            ))}
          </div>
        </div>

        <select
          value={eventoActual?.id || ''}
          onChange={(e) => setSelectedEventoId(e.target.value)}
          className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-white text-xs font-bold focus:outline-none focus:border-[#02D7E5]"
        >
          {eventosFiltrados.map((ev) => {
            const estadoRank = ev.tabla_liberada ? 'Publicado' : 'En espera'
            const label = `[${ev.tipo}] ${ev.nombre} • ${estadoRank}`
            return (
              <option key={ev.id} value={ev.id}>
                {label}
              </option>
            )
          })}
        </select>
      </div>

      {/* BLINDAJE ESTRICTO: Si tabla_liberada === false, mostrar estado vacío informativo y ocultar tabla/DNF */}
      {!eventoActual?.tabla_liberada ? (
        <div className="p-8 rounded-3xl bg-zinc-950/90 border border-white/10 text-center space-y-4 shadow-2xl">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <div className="space-y-1.5 max-w-xs mx-auto">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30 uppercase tracking-wider">
              <Clock className="w-3 h-3" />
              Resultados no publicados
            </span>
            <h2 className="text-lg font-bold text-white tracking-tight">
              Tabla de posiciones no disponible aún
            </h2>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Los tiempos oficiales y la clasificación de{' '}
              <strong className="text-zinc-200">{eventoActual?.nombre}</strong> se publicarán cuando finalice el evento y dirección de carrera libere los resultados.
            </p>
          </div>

          {eventos.some((e) => e.tabla_liberada && e.id !== eventoActual?.id) && (
            <div className="pt-2">
              <button
                type="button"
                onClick={() => {
                  const liberado = eventos.find((e) => e.tabla_liberada)
                  if (liberado) {
                    setFiltroTipo('TODOS')
                    setSelectedEventoId(liberado.id)
                  }
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#02D7E5]/15 hover:bg-[#02D7E5]/25 text-[#02D7E5] border border-[#02D7E5]/30 text-xs font-bold transition-all cursor-pointer"
              >
                <Trophy className="w-3.5 h-3.5" />
                <span>Ver último evento con resultados publicados</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Tarjeta destacada de posición personal (si compitió en este tab) */}
          {miResultadoEnTab && (
            <div className="p-3.5 rounded-2xl bg-gradient-to-r from-[#02D7E5]/15 via-zinc-900 to-zinc-950 border border-[#02D7E5]/40 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#02D7E5] text-black font-black flex items-center justify-center text-sm shadow-md shadow-[#02D7E5]/20">
                  {miResultadoEnTab.posicion ? `#${miResultadoEnTab.posicion}` : 'DNF'}
                </div>
                <div>
                  <p className="text-[11px] font-bold text-[#02D7E5] uppercase tracking-wider">
                    Tu Posición en esta Modalidad
                  </p>
                  <p className="text-xs text-white font-semibold truncate max-w-[165px]">
                    {miResultadoEnTab.nombres}
                    {miResultadoEnTab.partnerNombres
                      ? ` & ${miResultadoEnTab.partnerNombres}`
                      : ''}
                  </p>
                </div>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-zinc-400 block font-medium">
                  Tiempo Oficial
                </span>
                <span className="text-xs font-mono font-bold text-white">
                  {formatMsToTime(miResultadoEnTab.tiempoMs, 'DNF')}
                </span>
              </div>
            </div>
          )}

          {/* 2. Botonera de Tabs deslizables horizontalmente */}
          <div className="relative">
            <div className="flex items-center gap-2 overflow-x-auto whitespace-nowrap hide-scrollbar py-1">
              <button
                type="button"
                onClick={() => setActiveTab('overall_individual')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 cursor-pointer ${
                  activeTab === 'overall_individual'
                    ? 'bg-[#02D7E5] text-black shadow-lg shadow-[#02D7E5]/25 scale-[1.02]'
                    : 'bg-zinc-900/90 text-zinc-400 hover:text-white hover:bg-zinc-800 border border-white/5'
                }`}
              >
                <User className="w-3.5 h-3.5" />
                <span>Overall Individual</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('overall_dupla')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 cursor-pointer ${
                  activeTab === 'overall_dupla'
                    ? 'bg-[#02D7E5] text-black shadow-lg shadow-[#02D7E5]/25 scale-[1.02]'
                    : 'bg-zinc-900/90 text-zinc-400 hover:text-white hover:bg-zinc-800 border border-white/5'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Overall Duplas</span>
              </button>

              {modalidadesTabs.map((mod) => {
                const isActive = activeTab === mod.code
                return (
                  <button
                    key={mod.code}
                    type="button"
                    onClick={() => setActiveTab(mod.code)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-[#02D7E5] text-black shadow-lg shadow-[#02D7E5]/25 scale-[1.02]'
                        : 'bg-zinc-900/90 text-zinc-400 hover:text-white hover:bg-zinc-800 border border-white/5'
                    }`}
                  >
                    <span>{mod.shortLabel}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* 3. Buscador sutil */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar atleta o # dorsal..."
              className="w-full bg-zinc-950/90 border border-white/10 rounded-xl pl-9 pr-8 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#02D7E5] transition-colors"
            />
            {busqueda && (
              <button
                type="button"
                onClick={() => setBusqueda('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Metadata resumen del tab */}
          <div className="flex items-center justify-between text-[11px] text-zinc-400 px-1 font-medium">
            <span>
              Mostrando <strong className="text-white font-bold">{itemsFiltrados.length}</strong> atletas
            </span>
            <div className="flex items-center gap-2">
              <span>
                Clasificados: <strong className="text-[#02D7E5] font-bold">{totalClasificados}</strong>
              </span>
              {totalDNF > 0 && (
                <span>
                  DNF: <strong className="text-zinc-500 font-bold">{totalDNF}</strong>
                </span>
              )}
            </div>
          </div>

          {/* 4. Tabla de Posiciones en HH:MM:SS.mmm */}
          <div className="relative rounded-2xl border border-white/10 bg-zinc-950/90 overflow-hidden shadow-2xl backdrop-blur-xl">
            <div className="max-h-[60vh] overflow-y-auto divide-y divide-white/5">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="sticky top-0 z-10 bg-zinc-900/95 backdrop-blur-md text-[10px] font-bold text-zinc-400 uppercase tracking-wider border-b border-white/10">
                  <tr>
                    <th className="py-2.5 px-3 w-12 text-center">Pos</th>
                    <th className="py-2.5 px-3">Atleta</th>
                    <th className="py-2.5 px-2 text-center">Modalidad</th>
                    <th className="py-2.5 px-3 text-right">HH:MM:SS.mmm</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-white/5 text-zinc-300">
                  {itemsFiltrados.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-12 text-center text-zinc-500">
                        <p className="text-xs font-medium">
                          No se encontraron atletas en esta modalidad.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    itemsFiltrados.map((item) => {
                      const esYo =
                        item.usuarioId === currentUserId ||
                        item.partnerUsuarioId === currentUserId
                      const esDNF = item.posicion === null

                      let badgePosicion: React.ReactNode = null
                      if (item.posicion === 1) {
                        badgePosicion = (
                          <span className="inline-flex items-center justify-center w-7 h-7 rounded-xl bg-amber-400 text-black font-black text-xs shadow-md shadow-amber-400/30">
                            1
                          </span>
                        )
                      } else if (item.posicion === 2) {
                        badgePosicion = (
                          <span className="inline-flex items-center justify-center w-7 h-7 rounded-xl bg-zinc-300 text-black font-black text-xs shadow-md shadow-zinc-300/20">
                            2
                          </span>
                        )
                      } else if (item.posicion === 3) {
                        badgePosicion = (
                          <span className="inline-flex items-center justify-center w-7 h-7 rounded-xl bg-amber-700 text-white font-black text-xs shadow-md shadow-amber-700/20">
                            3
                          </span>
                        )
                      } else if (esDNF) {
                        badgePosicion = (
                          <span className="inline-block px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-400 font-bold text-[9px] border border-white/5">
                            DNF
                          </span>
                        )
                      } else {
                        badgePosicion = (
                          <span className="font-bold text-zinc-400 text-xs">
                            #{item.posicion}
                          </span>
                        )
                      }

                      return (
                        <tr
                          key={item.id}
                          className={`transition-colors hover:bg-white/[0.03] ${
                            esYo ? 'bg-[#02D7E5]/10 border-l-2 border-[#02D7E5]' : ''
                          }`}
                        >
                          <td className="py-3 px-3 text-center align-middle whitespace-nowrap">
                            {badgePosicion}
                          </td>

                          <td className="py-3 px-3 align-middle">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {item.dorsal ? (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold bg-[#02D7E5]/15 text-[#02D7E5] border border-[#02D7E5]/30 shrink-0">
                                  #{item.dorsal}
                                </span>
                              ) : (
                                <span className="inline-flex items-center px-1 py-0.5 rounded-md text-[9px] font-mono font-semibold bg-zinc-800 text-zinc-500 border border-zinc-700/50 shrink-0">
                                  S/D
                                </span>
                              )}
                              <Link
                                href={`/dashboard/atletas/${item.usuarioId}`}
                                className={`font-semibold text-xs leading-tight hover:underline underline-offset-2 transition-colors ${
                                  esYo
                                    ? 'text-[#02D7E5]'
                                    : 'text-white hover:text-[#02D7E5]'
                                }`}
                              >
                                {item.nombres}
                              </Link>
                              {esYo && (
                                <span className="px-1.5 py-0.2 rounded bg-[#02D7E5] text-black font-extrabold text-[9px] uppercase tracking-wide">
                                  Tú
                                </span>
                              )}
                            </div>
                            {item.partnerNombres && (
                              <div className="text-[10px] text-zinc-400 font-medium flex items-center gap-1 mt-0.5">
                                <span className="text-[#02D7E5] font-bold">&amp;</span>
                                {item.partnerUsuarioId ? (
                                  <Link
                                    href={`/dashboard/atletas/${item.partnerUsuarioId}`}
                                    className="truncate max-w-[140px] hover:text-[#02D7E5] hover:underline underline-offset-2 transition-colors"
                                  >
                                    {item.partnerNombres}
                                  </Link>
                                ) : (
                                  <span className="truncate max-w-[140px]">
                                    {item.partnerNombres}
                                  </span>
                                )}
                              </div>
                            )}
                          </td>

                          <td className="py-3 px-2 text-center align-middle whitespace-nowrap">
                            <span className="inline-block px-2 py-0.5 rounded-full bg-zinc-900 border border-white/10 text-[10px] font-semibold text-zinc-300">
                              {MODALIDADES_LABELS[item.modalidad] ||
                                item.categoriaNombre ||
                                'General'}
                            </span>
                          </td>

                          <td className="py-3 px-3 text-right align-middle whitespace-nowrap">
                            <span
                              className={`font-mono text-xs font-bold tracking-tight ${
                                esDNF ? 'text-zinc-500 font-normal' : 'text-[#02D7E5]'
                              }`}
                            >
                              {formatMsToTime(item.tiempoMs, 'DNF')}
                            </span>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
