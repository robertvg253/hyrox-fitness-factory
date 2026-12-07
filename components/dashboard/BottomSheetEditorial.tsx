'use client'

import React, { useEffect } from 'react'
import { X } from 'lucide-react'

interface BottomSheetEditorialProps {
  isOpen: boolean
  onClose: () => void
  disabledClose?: boolean
  /** Ej. 'h-[72dvh] max-h-[75dvh]' o 'min-h-[45dvh] max-h-[52dvh]' */
  heightClass?: string
  eyebrow: string
  title: string
  subtitle?: string
  children: React.ReactNode
  footer?: React.ReactNode
}

/**
 * Bottom Sheet Mobile-First en estética editorial deportiva de alto contraste:
 * - Se despliega desde la parte inferior hacia arriba con backdrop oscuro y tirador superior.
 * - Negro puro #080808, blanco puro #FFFFFF, acento sólido #02D7E5 y Barlow Condensed.
 */
export default function BottomSheetEditorial({
  isOpen,
  onClose,
  disabledClose = false,
  heightClass = 'max-h-[75dvh]',
  eyebrow,
  title,
  subtitle,
  children,
  footer,
}: BottomSheetEditorialProps) {
  useEffect(() => {
    if (!isOpen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !disabledClose) onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', handleKey)
    }
  }, [isOpen, onClose, disabledClose])

  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75"
      onClick={() => !disabledClose && onClose()}
      role="dialog"
      aria-modal="true"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-lg bg-white text-[#080808] rounded-t-3xl border-t-4 border-[#02D7E5] flex flex-col overflow-hidden animate-in slide-in-from-bottom duration-200 ${heightClass}`}
      >
        {/* Cabecera Editorial en Negro Puro con Tirador Superior */}
        <div className="bg-[#080808] text-white px-5 pt-3 pb-4 shrink-0 space-y-3">
          {/* Tirador superior táctil */}
          <div className="w-12 h-1.5 bg-white/25 rounded-full mx-auto" />

          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <span className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#02D7E5] block">
                {eyebrow}
              </span>
              <h2 className="font-display text-3xl font-black uppercase leading-[0.94] tracking-tight text-white">
                {title}
              </h2>
              {subtitle && (
                <p className="text-xs text-neutral-300 leading-snug pt-0.5">
                  {subtitle}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => !disabledClose && onClose()}
              disabled={disabledClose}
              aria-label="Cerrar panel"
              className="w-9 h-9 bg-white/10 hover:bg-[#02D7E5] hover:text-[#080808] text-white flex items-center justify-center transition-colors shrink-0 cursor-pointer disabled:opacity-40"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Cuerpo Scrollable */}
        <div className="flex-1 overflow-y-auto px-5 py-5 bg-white text-[#080808]">
          {children}
        </div>

        {/* Footer Fijo con Botones Sólidos */}
        {footer && (
          <div className="px-5 py-4 bg-[#080808] border-t border-white/15 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}
