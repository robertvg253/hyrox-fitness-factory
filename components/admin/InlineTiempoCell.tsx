'use client'

import React, { useState, useRef, useEffect } from 'react'
import toast from 'react-hot-toast'
import { Pencil, Check, X, Loader2 } from 'lucide-react'
import { ModalidadEvento } from '@/src/types'
import {
  formatMsToTime,
  formatInputMaskHHMMSSmmm,
  parseTimeToMs,
} from '@/src/utils/time'
import { registrarTiempoEventoMsAction } from '@/app/admin/(protected)/eventos/actions'

interface InlineTiempoCellProps {
  eventoId: string
  usuarioId: string
  equipoId?: string | null
  atletaNombre: string
  modalidad: ModalidadEvento
  tiempoMs: number | null
  dorsal?: string | null
  heatAsignado?: string | null
  partnerNombres?: string | null
  esPodio?: boolean
  emptyLabel?: string
  emptyVariant?: 'dnf' | 'pendiente'
  onSaved?: (nuevoTiempoMs: number, nuevoFormato: string) => void
}

export default function InlineTiempoCell({
  eventoId,
  usuarioId,
  equipoId,
  atletaNombre,
  modalidad,
  tiempoMs,
  dorsal,
  heatAsignado,
  partnerNombres,
  esPodio = false,
  emptyLabel = 'Pendiente',
  emptyVariant = 'pendiente',
  onSaved,
}: InlineTiempoCellProps) {
  const tieneTiempo = typeof tiempoMs === 'number' && tiempoMs > 0
  const formattedCurrent = tieneTiempo ? formatMsToTime(tiempoMs) : ''

  const [isEditing, setIsEditing] = useState(false)
  const [val, setVal] = useState(formattedCurrent)
  const [isSaving, setIsSaving] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const lockRef = useRef(false)

  useEffect(() => {
    if (!isEditing) {
      setVal(formattedCurrent)
    }
  }, [formattedCurrent, isEditing])

  const startEditing = () => {
    setVal(formattedCurrent)
    setIsEditing(true)
    setTimeout(() => {
      inputRef.current?.focus()
      inputRef.current?.select()
    }, 30)
  }

  const cancelEditing = () => {
    if (isSaving) return
    setVal(formattedCurrent)
    setIsEditing(false)
  }

  const handleSave = async () => {
    if (lockRef.current || isSaving) return
    const limpio = val.trim()

    const parsed = parseTimeToMs(limpio)
    if (!parsed.valid || !parsed.tiempoMs) {
      toast.error(
        parsed.error ||
          'Formato inválido. Usa HH:MM:SS.mmm (ej. 00:42:15.250).'
      )
      return
    }

    if (tieneTiempo && parsed.tiempoMs === tiempoMs) {
      setIsEditing(false)
      return
    }

    lockRef.current = true
    setIsSaving(true)
    try {
      const res = await registrarTiempoEventoMsAction({
        eventoId,
        usuarioId,
        equipoId: equipoId || null,
        modalidad,
        tiempoTexto: limpio,
        dorsal: dorsal || null,
        heatAsignado:
          heatAsignado && heatAsignado !== 'Sin Asignar' ? heatAsignado : null,
        partnerNombres: partnerNombres || null,
      })

      if (res.success && typeof res.tiempoMs === 'number' && res.formatted) {
        setVal(res.formatted)
        setIsEditing(false)
        onSaved?.(res.tiempoMs, res.formatted)
        toast.success(`Tiempo actualizado (${atletaNombre}): ${res.formatted}`, {
          id: `inline-time-${eventoId}-${usuarioId}`,
          duration: 2500,
        })
      } else {
        toast.error(res.error || 'No se pudo actualizar el tiempo.')
      }
    } catch {
      toast.error('Error de conexión al guardar el tiempo.')
    } finally {
      setIsSaving(false)
      lockRef.current = false
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      handleSave()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      cancelEditing()
    }
  }

  if (isEditing) {
    return (
      <div className="inline-flex items-center justify-center gap-1.5">
        <input
          ref={inputRef}
          type="text"
          value={val}
          onChange={(e) => setVal(formatInputMaskHHMMSSmmm(e.target.value))}
          onKeyDown={handleKeyDown}
          placeholder="HH:MM:SS.mmm"
          maxLength={12}
          disabled={isSaving}
          aria-label={`Editar tiempo oficial de ${atletaNombre}`}
          className="w-32 px-2.5 py-1 rounded-xl bg-zinc-900 border border-[#02D7E5] text-white text-center font-mono font-bold text-xs focus:outline-none focus:ring-1 focus:ring-[#02D7E5] disabled:opacity-60"
        />
        <button
          type="button"
          onClick={handleSave}
          disabled={isSaving}
          title="Guardar tiempo (Enter)"
          className="p-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 transition-colors cursor-pointer disabled:opacity-50"
        >
          {isSaving ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Check className="w-3.5 h-3.5" />
          )}
        </button>
        <button
          type="button"
          onClick={cancelEditing}
          disabled={isSaving}
          title="Cancelar (Esc)"
          className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-white/10 text-zinc-400 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    )
  }

  return (
    <div className="inline-flex items-center justify-center gap-1.5 group/time">
      {tieneTiempo ? (
        <span
          className={`inline-block px-3 py-1 rounded-xl font-mono font-bold text-xs tracking-wider ${
            esPodio
              ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40'
              : 'bg-[#02D7E5]/15 text-[#02D7E5] border border-[#02D7E5]/30'
          }`}
        >
          {formattedCurrent}
        </span>
      ) : emptyVariant === 'dnf' ? (
        <span className="inline-flex items-center px-2.5 py-1 rounded-xl bg-red-500/10 border border-red-500/25 text-red-400 font-bold text-xs tracking-wider">
          {emptyLabel}
        </span>
      ) : (
        <span className="text-zinc-500 font-mono text-xs">{emptyLabel}</span>
      )}

      <button
        type="button"
        onClick={startEditing}
        title="Editar tiempo oficial (HH:MM:SS.mmm)"
        aria-label={`Editar tiempo oficial de ${atletaNombre}`}
        className="p-1.5 rounded-lg bg-zinc-900/90 hover:bg-[#02D7E5]/20 border border-white/10 hover:border-[#02D7E5]/40 text-zinc-400 hover:text-[#02D7E5] transition-colors cursor-pointer"
      >
        <Pencil className="w-3 h-3" />
      </button>
    </div>
  )
}
