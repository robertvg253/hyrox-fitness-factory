'use client'

import React, { useState, useRef } from 'react'
import { useRouter } from 'next/navigation'
import toast from 'react-hot-toast'
import { Check, Loader2, ShieldAlert } from 'lucide-react'
import { SexoAtleta } from '@/src/types'
import { actualizarSexoAtletaAction } from '@/app/(protected)/dashboard/actions'

interface SelectorSexoAtletaBannerProps {
  /** Contexto visual: 'perfil' o 'competicion' */
  context: 'perfil' | 'competicion'
  onSaved?: (sexo: SexoAtleta) => void
}

/**
 * Selector rápido de Sexo / Categoría Competitiva ('M' | 'F')
 * para atletas antiguos que aún tienen `sexo = null`.
 */
export default function SelectorSexoAtletaBanner({
  context,
  onSaved,
}: SelectorSexoAtletaBannerProps) {
  const router = useRouter()
  const [seleccion, setSeleccion] = useState<SexoAtleta | ''>('')
  const [isSaving, setIsSaving] = useState(false)
  const lockRef = useRef(false)

  const handleGuardar = async () => {
    if (!seleccion || lockRef.current || isSaving) return
    lockRef.current = true
    setIsSaving(true)
    const toastId = toast.loading('Guardando categoría competitiva...')

    try {
      const res = await actualizarSexoAtletaAction(seleccion)
      if (res.success) {
        toast.success(
          `Categoría guardada: ${seleccion === 'M' ? 'Hombre' : 'Mujer'}.`,
          { id: toastId }
        )
        onSaved?.(seleccion)
        router.refresh()
      } else {
        toast.error(res.error || 'No se pudo guardar tu categoría.', {
          id: toastId,
        })
      }
    } catch {
      toast.error('Error de conexión al guardar.', { id: toastId })
    } finally {
      setIsSaving(false)
      lockRef.current = false
    }
  }

  return (
    <section className="bg-[#080808] text-white px-5 py-6 border-b-4 border-[#02D7E5] space-y-4">
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 bg-[#02D7E5] text-[#080808] flex items-center justify-center shrink-0 mt-0.5">
          <ShieldAlert className="w-5 h-5" />
        </div>
        <div className="space-y-1">
          <span className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#02D7E5] block">
            (Acción Requerida • Categoría Competitiva)
          </span>
          <h2 className="font-display text-3xl font-black uppercase leading-[0.94] text-white">
            DEFINE TU <span className="text-[#02D7E5]">CATEGORÍA</span>
          </h2>
          <p className="text-xs text-neutral-300 leading-relaxed">
            {context === 'competicion'
              ? 'Selecciona tu categoría competitiva para habilitar tus modalidades oficiales y buscar compañeros compatibles.'
              : 'Tu ficha aún no tiene categoría competitiva asignada. Elígela ahora para poder inscribirte en próximos eventos.'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {(
          [
            { value: 'M' as const, label: 'Hombre', sub: 'Masculino' },
            { value: 'F' as const, label: 'Mujer', sub: 'Femenino' },
          ] as const
        ).map((opt) => {
          const active = seleccion === opt.value
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => setSeleccion(opt.value)}
              disabled={isSaving}
              aria-pressed={active}
              className={`h-16 px-4 border-2 flex flex-col items-start justify-center transition-colors cursor-pointer disabled:opacity-50 ${
                active
                  ? 'bg-[#02D7E5] text-[#080808] border-[#02D7E5]'
                  : 'bg-white/5 text-white border-white/25 hover:border-[#02D7E5]'
              }`}
            >
              <div className="w-full flex items-center justify-between">
                <span className="font-display text-2xl font-black uppercase leading-none">
                  {opt.label}
                </span>
                {active && <Check className="w-4 h-4 stroke-[3]" />}
              </div>
              <span
                className={`text-[10px] font-bold uppercase tracking-widest mt-1 ${
                  active ? 'text-[#080808]/80' : 'text-neutral-400'
                }`}
              >
                {opt.sub}
              </span>
            </button>
          )
        })}
      </div>

      <button
        type="button"
        onClick={handleGuardar}
        disabled={!seleccion || isSaving}
        className="w-full h-12 bg-white hover:bg-neutral-200 text-[#080808] font-display text-lg font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-35"
      >
        {isSaving ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Guardando...</span>
          </>
        ) : (
          <span>Guardar Categoría Competitiva</span>
        )}
      </button>
    </section>
  )
}
