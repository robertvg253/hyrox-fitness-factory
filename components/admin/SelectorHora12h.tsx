'use client'

import React from 'react'
import { Clock, X } from 'lucide-react'
import {
  parseHora12hParts,
  buildHora12h,
  formatHora12h,
} from '@/src/utils/time'

interface SelectorHora12hProps {
  value: string | null | undefined
  onChange: (nuevaHora12h: string) => void
  allowClear?: boolean
  compact?: boolean
}

const HORAS_12 = [
  '01',
  '02',
  '03',
  '04',
  '05',
  '06',
  '07',
  '08',
  '09',
  '10',
  '11',
  '12',
]

const MINUTOS_60 = Array.from({ length: 12 }, (_, i) =>
  (i * 5).toString().padStart(2, '0')
)

/**
 * Selector estricto de Hora en formato 12 Horas (`hh:mm AM` / `hh:mm PM`).
 * Garantiza que jamás se guarde ni muestre hora en formato 24h.
 */
export default function SelectorHora12h({
  value,
  onChange,
  allowClear = true,
  compact = false,
}: SelectorHora12hProps) {
  const tieneValor = Boolean(value && value.trim())
  const parts = parseHora12hParts(value)

  // Asegurar que si el minuto actual no es múltiplo de 5, igual aparezca en las opciones
  const opcionesMinutos = MINUTOS_60.includes(parts.minute)
    ? MINUTOS_60
    : [...MINUTOS_60, parts.minute].sort()

  const handleUpdate = (
    next: Partial<{ hour: string; minute: string; period: 'AM' | 'PM' }>
  ) => {
    const merged = {
      hour: next.hour ?? parts.hour,
      minute: next.minute ?? parts.minute,
      period: next.period ?? parts.period,
    }
    onChange(buildHora12h(merged))
  }

  if (!tieneValor && allowClear) {
    return (
      <button
        type="button"
        onClick={() => onChange('08:00 AM')}
        className={`inline-flex items-center gap-1.5 rounded-xl bg-zinc-950 border border-zinc-800 hover:border-[#02D7E5]/50 text-zinc-400 hover:text-white transition-colors cursor-pointer ${
          compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-2 text-xs'
        } font-bold`}
        title="Definir hora de salida (12h AM/PM)"
      >
        <Clock className="w-3.5 h-3.5 text-[#02D7E5]" />
        <span>+ Hora (AM/PM)</span>
      </button>
    )
  }

  return (
    <div
      className={`inline-flex items-center gap-1 bg-zinc-950 border border-zinc-800 rounded-xl ${
        compact ? 'px-2 py-1' : 'px-2.5 py-1.5'
      }`}
      title={`Hora seleccionada: ${formatHora12h(value, '08:00 AM')}`}
    >
      <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0 mr-0.5" />

      {/* Hora 01-12 */}
      <select
        value={parts.hour}
        onChange={(e) => handleUpdate({ hour: e.target.value })}
        className="bg-zinc-900 text-white font-mono font-bold text-xs rounded-lg px-1.5 py-0.5 border border-zinc-800 focus:outline-none focus:border-[#02D7E5] cursor-pointer"
        aria-label="Hora (1-12)"
      >
        {HORAS_12.map((h) => (
          <option key={h} value={h}>
            {h}
          </option>
        ))}
      </select>

      <span className="text-zinc-500 font-mono font-bold text-xs">:</span>

      {/* Minutos 00-59 */}
      <select
        value={parts.minute}
        onChange={(e) => handleUpdate({ minute: e.target.value })}
        className="bg-zinc-900 text-white font-mono font-bold text-xs rounded-lg px-1.5 py-0.5 border border-zinc-800 focus:outline-none focus:border-[#02D7E5] cursor-pointer"
        aria-label="Minutos (00-59)"
      >
        {opcionesMinutos.map((m) => (
          <option key={m} value={m}>
            {m}
          </option>
        ))}
      </select>

      {/* AM / PM */}
      <button
        type="button"
        onClick={() =>
          handleUpdate({ period: parts.period === 'AM' ? 'PM' : 'AM' })
        }
        className={`px-2 py-0.5 rounded-lg font-mono font-extrabold text-[11px] transition-colors cursor-pointer ${
          parts.period === 'AM'
            ? 'bg-[#02D7E5]/20 text-[#02D7E5] border border-[#02D7E5]/40'
            : 'bg-amber-400/20 text-amber-300 border border-amber-400/40'
        }`}
        title="Cambiar entre AM y PM"
      >
        {parts.period}
      </button>

      {allowClear && (
        <button
          type="button"
          onClick={() => onChange('')}
          className="p-0.5 text-zinc-500 hover:text-red-400 transition-colors cursor-pointer ml-0.5"
          title="Quitar hora de salida"
        >
          <X className="w-3 h-3" />
        </button>
      )}
    </div>
  )
}
