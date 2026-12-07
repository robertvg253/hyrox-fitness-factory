'use client'

import React, { useState } from 'react'
import {
  Flame,
  Plus,
  Trash2,
  Users,
  Save,
  Loader2,
} from 'lucide-react'
import {
  ConfiguracionHeat,
  ModalidadEvento,
  MODALIDADES_EVENTO,
  MODALIDADES_LABELS,
} from '@/src/types'
import { formatHora12h } from '@/src/utils/time'
import SelectorHora12h from './SelectorHora12h'

interface ConfiguradorHeatsProps {
  heats: ConfiguracionHeat[]
  onChange: (nuevosHeats: ConfiguracionHeat[]) => void
  modalidadesPermitidas?: ModalidadEvento[]
  onSaveDirect?: (nuevosHeats: ConfiguracionHeat[]) => Promise<void>
  isSaving?: boolean
  compact?: boolean
}

function normalizarNumeracionHeats(
  lista: ConfiguracionHeat[]
): ConfiguracionHeat[] {
  return lista.map((h, idx) => {
    const numero = idx + 1
    const labelMod = MODALIDADES_LABELS[h.modalidad] || h.modalidad
    const horaNorm = h.hora_salida ? formatHora12h(h.hora_salida) : null
    return {
      ...h,
      numero,
      nombre: `Heat ${numero} - ${labelMod}`,
      hora_salida: horaNorm || null,
    }
  })
}

export default function ConfiguradorHeats({
  heats,
  onChange,
  modalidadesPermitidas,
  onSaveDirect,
  isSaving = false,
  compact = false,
}: ConfiguradorHeatsProps) {
  const opcionesModalidad = MODALIDADES_EVENTO.filter((m) =>
    modalidadesPermitidas && modalidadesPermitidas.length > 0
      ? modalidadesPermitidas.includes(m.code)
      : true
  )

  const [modalidadLote, setModalidadLote] = useState<ModalidadEvento>(
    opcionesModalidad[0]?.code || 'INDIVIDUAL_M'
  )
  const [cantidadLote, setCantidadLote] = useState<number>(1)
  const [capacidadLote, setCapacidadLote] = useState<number>(10)
  const [horaSalidaLote, setHoraSalidaLote] = useState<string>('')

  // Agregar N heats para la modalidad seleccionada con hora en formato 12h (AM/PM)
  const handleAgregarHeats = () => {
    const cant = Math.max(1, Math.min(20, Number(cantidadLote) || 1))
    const cap = Math.max(1, Math.min(100, Number(capacidadLote) || 10))
    const modActiva = opcionesModalidad.some((m) => m.code === modalidadLote)
      ? modalidadLote
      : opcionesModalidad[0]?.code || 'INDIVIDUAL_M'
    const hora12 = horaSalidaLote ? formatHora12h(horaSalidaLote) : null

    const nuevos: ConfiguracionHeat[] = [...heats]
    for (let i = 0; i < cant; i++) {
      const nextNum = nuevos.length + 1
      nuevos.push({
        id: `heat-${Date.now()}-${nextNum}-${Math.random()
          .toString(36)
          .slice(2, 6)}`,
        numero: nextNum,
        nombre: `Heat ${nextNum} - ${MODALIDADES_LABELS[modActiva]}`,
        modalidad: modActiva,
        capacidad_maxima: cap,
        hora_salida: hora12 || null,
      })
    }

    onChange(normalizarNumeracionHeats(nuevos))
  }

  // Cambiar modalidad de un heat específico
  const handleUpdateModalidadHeat = (id: string, nuevaMod: ModalidadEvento) => {
    const actualizados = heats.map((h) =>
      h.id === id
        ? {
            ...h,
            modalidad: nuevaMod,
            nombre: `Heat ${h.numero} - ${MODALIDADES_LABELS[nuevaMod]}`,
          }
        : h
    )
    onChange(normalizarNumeracionHeats(actualizados))
  }

  // Cambiar capacidad máxima de un heat
  const handleUpdateCapacidadHeat = (id: string, nuevaCap: number) => {
    const cap = Math.max(1, Math.min(100, Number(nuevaCap) || 10))
    onChange(
      heats.map((h) => (h.id === id ? { ...h, capacidad_maxima: cap } : h))
    )
  }

  // Cambiar hora de salida en formato estricto 12h (AM/PM)
  const handleUpdateHoraHeat = (id: string, nuevaHora: string) => {
    const hora12 = nuevaHora ? formatHora12h(nuevaHora) : null
    onChange(
      heats.map((h) => (h.id === id ? { ...h, hora_salida: hora12 } : h))
    )
  }

  // Eliminar un heat y renumerar secuencialmente
  const handleEliminarHeat = (id: string) => {
    const filtrados = heats.filter((h) => h.id !== id)
    onChange(normalizarNumeracionHeats(filtrados))
  }

  return (
    <div className="space-y-4">
      {/* 1. Generador Rápido de Heats (Individual o en Lote) */}
      <div className="p-4 rounded-2xl bg-zinc-900/70 border border-zinc-800 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 text-amber-400" />
            <span className="text-xs font-bold uppercase tracking-wider text-white">
              Agregar Heats Parametrizados
            </span>
          </div>
          <span className="text-[10px] font-bold text-[#02D7E5]">
            {heats.length}{' '}
            {heats.length === 1 ? 'Heat definido' : 'Heats definidos'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Modalidad */}
          <div className="sm:col-span-2">
            <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">
              Modalidad del Heat
            </label>
            <select
              value={
                opcionesModalidad.some((m) => m.code === modalidadLote)
                  ? modalidadLote
                  : opcionesModalidad[0]?.code || 'INDIVIDUAL_M'
              }
              onChange={(e) =>
                setModalidadLote(e.target.value as ModalidadEvento)
              }
              className="w-full px-3 py-2.5 bg-zinc-950 border border-zinc-800 rounded-xl text-xs font-bold text-white focus:outline-none focus:border-[#02D7E5]"
            >
              {opcionesModalidad.map((m) => (
                <option key={m.code} value={m.code}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          {/* Cantidad de Heats a agregar */}
          <div>
            <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">
              Cant. Heats a Agregar
            </label>
            <input
              type="number"
              min={1}
              max={20}
              value={cantidadLote}
              onChange={(e) =>
                setCantidadLote(Math.max(1, parseInt(e.target.value, 10) || 1))
              }
              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-xs font-bold text-white focus:outline-none focus:border-[#02D7E5]"
            />
          </div>

          {/* Capacidad por Heat */}
          <div>
            <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">
              Cupos Máximos / Heat
            </label>
            <input
              type="number"
              min={1}
              max={100}
              value={capacidadLote}
              onChange={(e) =>
                setCapacidadLote(
                  Math.max(1, parseInt(e.target.value, 10) || 10)
                )
              }
              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-xs font-bold text-white focus:outline-none focus:border-[#02D7E5]"
            />
          </div>

          {/* Hora de Salida Opcional en formato 12h (AM / PM) */}
          <div className="sm:col-span-2 flex items-center justify-between gap-2 pt-1 flex-wrap">
            <div>
              <span className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">
                Hora de Salida 12h (Opcional)
              </span>
              <SelectorHora12h
                value={horaSalidaLote}
                onChange={setHoraSalidaLote}
                allowClear
              />
            </div>

            <button
              type="button"
              onClick={handleAgregarHeats}
              disabled={isSaving}
              className="self-end px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-black font-extrabold text-xs flex items-center gap-1.5 shadow-md shadow-amber-400/15 transition-all cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>
                Agregar {cantidadLote} {cantidadLote === 1 ? 'Heat' : 'Heats'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. Lista Editable de Heats Configurados */}
      {heats.length === 0 ? (
        <div className="p-5 rounded-2xl bg-zinc-950/60 border border-dashed border-zinc-800 text-center space-y-1">
          <p className="text-xs font-bold text-zinc-300">
            Aún no has parametrizado ningún Heat para este evento.
          </p>
          <p className="text-[11px] text-zinc-500">
            Usa el panel superior para definir cuántos heats tendrá cada modalidad.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          <div
            className={`${
              compact ? 'max-h-60' : 'max-h-[420px]'
            } overflow-y-auto space-y-2 pr-1`}
          >
            {heats.map((heat) => (
              <div
                key={heat.id}
                className="p-3 rounded-2xl bg-zinc-900/90 border border-white/10 flex flex-col gap-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <span className="px-2.5 py-1 rounded-xl bg-amber-400/15 text-amber-300 border border-amber-400/30 font-extrabold text-xs shrink-0">
                      Heat {heat.numero}
                    </span>

                    <select
                      value={heat.modalidad}
                      onChange={(e) =>
                        handleUpdateModalidadHeat(
                          heat.id,
                          e.target.value as ModalidadEvento
                        )
                      }
                      className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs font-bold text-[#02D7E5] focus:outline-none focus:border-[#02D7E5]"
                    >
                      {MODALIDADES_EVENTO.map((m) => (
                        <option key={m.code} value={m.code}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleEliminarHeat(heat.id)}
                    className="p-1.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 transition-colors cursor-pointer shrink-0"
                    title="Eliminar este heat"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 flex-wrap pt-1 border-t border-white/5">
                  {/* Capacidad máxima */}
                  <div className="flex items-center gap-1.5 bg-zinc-950 border border-zinc-800 rounded-xl px-2.5 py-1">
                    <Users className="w-3 h-3 text-zinc-500" />
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={heat.capacidad_maxima}
                      onChange={(e) =>
                        handleUpdateCapacidadHeat(
                          heat.id,
                          parseInt(e.target.value, 10) || 10
                        )
                      }
                      className="w-10 bg-transparent text-xs font-bold text-white text-center focus:outline-none"
                      title="Capacidad máxima de atletas en este heat"
                    />
                    <span className="text-[10px] text-zinc-400">cupos máx.</span>
                  </div>

                  {/* Hora de salida en formato estricto 12h (AM / PM) */}
                  <SelectorHora12h
                    value={heat.hora_salida}
                    onChange={(val) => handleUpdateHoraHeat(heat.id, val)}
                    allowClear
                    compact
                  />
                </div>
              </div>
            ))}
          </div>

          {onSaveDirect && (
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => onSaveDirect(heats)}
                disabled={isSaving}
                className="px-5 py-2.5 rounded-xl bg-[#02D7E5] hover:bg-[#02D7E5]/90 text-black font-extrabold text-xs flex items-center gap-2 shadow-lg shadow-[#02D7E5]/20 transition-all cursor-pointer disabled:opacity-50"
              >
                {isSaving ? (
                  <Loader2 className="w-4 h-4 animate-spin text-black" />
                ) : (
                  <Save className="w-4 h-4 text-black" />
                )}
                <span>Guardar Estructura de Heats</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
