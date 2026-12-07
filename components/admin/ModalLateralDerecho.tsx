'use client'

import React from 'react'
import { X } from 'lucide-react'

interface ModalLateralDerechoProps {
  isOpen: boolean
  onClose: () => void
  subtitulo?: string
  titulo: string
  icono?: React.ReactNode
  children: React.ReactNode
  footer?: React.ReactNode
  maxWidthClass?: string
  disabledClose?: boolean
}

/**
 * Componente Oficial de Modal Lateral Derecho (Slide-Over Drawer)
 * Estándar único de modales para el panel administrativo (abre siempre desde la derecha).
 */
export default function ModalLateralDerecho({
  isOpen,
  onClose,
  subtitulo,
  titulo,
  icono,
  children,
  footer,
  maxWidthClass = 'max-w-md sm:max-w-lg',
  disabledClose = false,
}: ModalLateralDerechoProps) {
  return (
    <div
      className={`fixed inset-0 z-50 transition-opacity duration-300 ${
        isOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
      aria-hidden={!isOpen}
    >
      {/* Backdrop oscuro con desenfoque */}
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-sm cursor-pointer"
        onClick={() => {
          if (!disabledClose) onClose()
        }}
      />

      {/* Panel lateral derecho deslizante */}
      <div
        className={`fixed inset-y-0 right-0 w-full ${maxWidthClass} bg-zinc-950 border-l border-white/10 shadow-2xl flex flex-col transform transition-transform duration-300 ease-in-out ${
          isOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {/* Cabecera fija */}
        <div className="flex items-center justify-between p-6 border-b border-white/10 bg-zinc-900/50 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {icono && (
              <div className="w-10 h-10 rounded-2xl bg-[#02D7E5]/10 border border-[#02D7E5]/30 flex items-center justify-center text-[#02D7E5] shrink-0">
                {icono}
              </div>
            )}
            <div className="min-w-0">
              {subtitulo && (
                <span className="text-[10px] font-bold uppercase tracking-widest text-[#02D7E5] block">
                  {subtitulo}
                </span>
              )}
              <h2 className="text-xl font-bold text-white tracking-tight truncate">
                {titulo}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (!disabledClose) onClose()
            }}
            disabled={disabledClose}
            className="p-2 text-zinc-400 hover:text-white bg-zinc-900 hover:bg-zinc-800 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Cuerpo con scroll interno */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {children}
        </div>

        {/* Footer fijo al fondo */}
        {footer && (
          <div className="p-6 border-t border-white/10 bg-zinc-900/50 mt-auto shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}
