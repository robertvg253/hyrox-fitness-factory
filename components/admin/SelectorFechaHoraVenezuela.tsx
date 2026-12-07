'use client'

import React from 'react'
import { Calendar, Clock, X } from 'lucide-react'
import {
  FechaHoraCaracasParts,
  getDefaultFechaHoraCaracas,
} from '@/src/utils/time'

interface SelectorFechaHoraVenezuelaProps {
  value: FechaHoraCaracasParts
  onChange: (next: FechaHoraCaracasParts) => void
  label?: string
}

const HORAS_12 = Array.from({ length: 12 }, (_, i) =>
  (i + 1).toString().padStart(2, '0')
)

const MINUTOS_60 = Array.from({ length: 60 }, (_, i) =>
  i.toString().padStart(2, '0')
)

/**
 * Selector intuitivo de Fecha y Hora en formato 12 horas (AM / PM)
 * estrictamente en zona horaria de Venezuela (America/Caracas, UTC-4).
 */
export default function SelectorFechaHoraVenezuela({
  value,
  onChange,
  label = 'Fecha y Hora del Evento (Venezuela • 12h AM/PM)',
}: SelectorFechaHoraVenezuelaProps) {
  const tieneFecha = Boolean(value.fecha)

  const handleChange = (patch: Partial<FechaHoraCaracasParts>) => {
    onChange({
      ...value,
      ...patch,
    })
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="text-[11px] font-bold text-zinc-300 uppercase flex items-center gap-1.5">
          <Calendar className="w-3.5 h-3.5 text-[#02D7E5]" />
          <span>{label}</span>
        </label>

        {tieneFecha && (
          <button
            type="button"
            onClick={() => onChange(getDefaultFechaHoraCaracas())}
            className="inline-flex items-center gap-1 text-[10px] font-bold text-zinc-400 hover:text-red-400 transition-colors cursor-pointer"
            title="Quitar fecha del evento"
          >
            <X className="w-3 h-3" />
            <span>Limpiar</span>
          </button>
        )}
      </div>

      <div className="p-3 rounded-2xl bg-zinc-900/90 border border-zinc-800 space-y-3">
        {/* Fila 1: Fecha YYYY-MM-DD */}
        <div className="space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 block">
            Fecha
          </span>
          <input
            type="date"
            value={value.fecha}
            onChange={(e) => handleChange({ fecha: e.target.value })}
            className="w-full px-3.5 py-2.5 bg-zinc-950 border border-zinc-800 rounded-xl text-white text-xs font-semibold focus:outline-none focus:border-[#02D7E5]"
          />
        </div>

        {/* Fila 2: Hora (01-12) : Minutos (00-59) + Selector Explícito AM / PM */}
        <div className="space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-1">
            <Clock className="w-3 h-3 text-amber-400" />
            <span>Hora Oficial (America/Caracas • UTC-4)</span>
          </span>

          <div className="flex flex-wrap items-center gap-2">
            {/* Hora 01-12 */}
            <select
              value={value.hour}
              onChange={(e) => handleChange({ hour: e.target.value })}
              disabled={!tieneFecha}
              aria-label="Hora (01 a 12)"
              className="flex-1 min-w-[74px] px-3 py-2.5 bg-zinc-950 border border-zinc-800 rounded-xl text-white font-mono font-bold text-xs focus:outline-none focus:border-[#02D7E5] disabled:opacity-45 cursor-pointer"
            >
              {HORAS_12.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>

            <span className="text-zinc-500 font-mono font-black text-sm">:</span>

            {/* Minutos 00-59 */}
            <select
              value={value.minute}
              onChange={(e) => handleChange({ minute: e.target.value })}
              disabled={!tieneFecha}
              aria-label="Minutos (00 a 59)"
              className="flex-1 min-w-[74px] px-3 py-2.5 bg-zinc-950 border border-zinc-800 rounded-xl text-white font-mono font-bold text-xs focus:outline-none focus:border-[#02D7E5] disabled:opacity-45 cursor-pointer"
            >
              {MINUTOS_60.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>

            {/* Botones explícitos AM / PM */}
            <div
              className={`inline-flex rounded-xl border border-zinc-800 bg-zinc-950 p-1 gap-1 ${
                !tieneFecha ? 'opacity-45 pointer-events-none' : ''
              }`}
              role="group"
              aria-label="Seleccionar AM o PM"
            >
              <button
                type="button"
                onClick={() => handleChange({ period: 'AM' })}
                disabled={!tieneFecha}
                className={`px-3 py-1.5 rounded-lg font-mono font-extrabold text-xs transition-all cursor-pointer ${
                  value.period === 'AM'
                    ? 'bg-[#02D7E5] text-black shadow-sm shadow-[#02D7E5]/30'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                AM
              </button>
              <button
                type="button"
                onClick={() => handleChange({ period: 'PM' })}
                disabled={!tieneFecha}
                className={`px-3 py-1.5 rounded-lg font-mono font-extrabold text-xs transition-all cursor-pointer ${
                  value.period === 'PM'
                    ? 'bg-amber-400 text-black shadow-sm shadow-amber-400/30'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                PM
              </button>
            </div>
          </div>
        </div>

        {/* Vista previa confirmatoria */}
        <p className="text-[11px] text-zinc-400">
          {tieneFecha ? (
            <>
              Se guardará como:{' '}
              <strong className="text-[#02D7E5] font-mono">
                {value.fecha} • {value.hour}:{value.minute} {value.period} (VE /
                UTC-4)
              </strong>
            </>
          ) : (
            'Selecciona una fecha para activar la hora de inicio en horario de Venezuela.'
          )}
        </p>
      </div>
    </div>
  )
}
