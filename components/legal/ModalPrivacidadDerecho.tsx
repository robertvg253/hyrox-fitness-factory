'use client'

import React, { useEffect } from 'react'
import Link from 'next/link'
import { X, ArrowUpRight, Check } from 'lucide-react'
import PoliticasPrivacidadContent, {
  POLITICA_PRIVACIDAD_VERSION,
} from './PoliticasPrivacidadContent'

interface ModalPrivacidadDerechoProps {
  isOpen: boolean
  onClose: () => void
  onAceptar?: () => void
}

/**
 * Panel lateral derecho editorial (no popup centrado) para consultar
 * las Políticas de Privacidad sin abandonar el flujo de registro.
 */
export default function ModalPrivacidadDerecho({
  isOpen,
  onClose,
  onAceptar,
}: ModalPrivacidadDerechoProps) {
  useEffect(() => {
    if (!isOpen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', handleKey)
    }
  }, [isOpen, onClose])

  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/75"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-modal-privacidad"
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className="relative h-full w-full max-w-lg bg-white text-[#080808] flex flex-col border-l-4 border-[#02D7E5] animate-in slide-in-from-right duration-200"
      >
        {/* Cabecera Editorial en Negro Puro */}
        <div className="bg-[#080808] text-white px-6 py-6 flex items-start justify-between gap-4 shrink-0">
          <div className="space-y-1.5">
            <span className="text-xs font-bold uppercase tracking-widest text-[#02D7E5] block">
              (Documento Oficial • {POLITICA_PRIVACIDAD_VERSION})
            </span>
            <h2
              id="titulo-modal-privacidad"
              className="font-display text-3xl sm:text-4xl font-black uppercase leading-[0.95] tracking-tight text-white"
            >
              POLÍTICAS DE <span className="text-[#02D7E5]">PRIVACIDAD</span>
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar políticas de privacidad"
            className="w-10 h-10 bg-white/10 hover:bg-[#02D7E5] hover:text-[#080808] text-white flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Cuerpo Scrollable en Blanco Puro */}
        <div className="flex-1 overflow-y-auto px-6 py-7">
          <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-6 pb-4 border-b border-black/15">
            Texto base informativo — Sujeto a actualización legal definitiva por Fitness Factory.
          </p>

          <PoliticasPrivacidadContent variant="light" />

          <div className="mt-8 pt-5 border-t border-black/15">
            <Link
              href="/privacidad"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#080808] hover:text-[#02A8B3] underline underline-offset-4"
            >
              <span>Abrir documento en página completa</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Footer de Acciones Sólidas */}
        <div className="px-6 py-4 bg-[#080808] flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 h-12 border border-white/25 text-white hover:border-white text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer"
          >
            Cerrar
          </button>

          {onAceptar && (
            <button
              type="button"
              onClick={() => {
                onAceptar()
                onClose()
              }}
              className="flex-1 h-12 bg-[#02D7E5] hover:bg-[#02D7E5]/90 text-[#080808] text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Check className="w-4 h-4 stroke-[3]" />
              <span>He leído y acepto</span>
            </button>
          )}
        </div>
      </aside>
    </div>
  )
}
