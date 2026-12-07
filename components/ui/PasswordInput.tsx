'use client'

import React, { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'

export interface PasswordInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  inputRef?: React.Ref<HTMLInputElement>
  /** 'light' para bloques blancos editoriales (#FFFFFF), 'dark' para fondos oscuros (#080808) */
  variant?: 'light' | 'dark'
}

/**
 * Input de contraseña reutilizable con botón accesible de visibilidad ("Ojito").
 * Mantiene estrictamente text-base (16px) para evitar auto-zoom en iOS/Android.
 */
export default function PasswordInput({
  inputRef,
  variant = 'light',
  className = '',
  disabled,
  ...props
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false)

  const baseInputClasses =
    variant === 'light'
      ? 'w-full h-14 pl-4 pr-12 bg-neutral-100 border-b-2 border-[#080808] text-base font-semibold text-[#080808] placeholder-neutral-400 focus:outline-none focus:bg-white focus:border-[#02D7E5] transition-colors disabled:opacity-50'
      : 'w-full h-14 pl-4 pr-12 bg-[#0F1115] border-b-2 border-white/30 text-base font-semibold text-white placeholder-neutral-500 focus:outline-none focus:border-[#02D7E5] transition-colors disabled:opacity-50'

  const toggleButtonClasses =
    variant === 'light'
      ? 'text-neutral-600 hover:text-[#080808]'
      : 'text-neutral-400 hover:text-[#02D7E5]'

  return (
    <div className="relative w-full">
      <input
        ref={inputRef}
        type={visible ? 'text' : 'password'}
        disabled={disabled}
        className={`${baseInputClasses} ${className}`.trim()}
        {...props}
      />
      <button
        type="button"
        onClick={() => setVisible((prev) => !prev)}
        disabled={disabled}
        aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
        aria-pressed={visible}
        className={`absolute right-3 top-1/2 -translate-y-1/2 p-1.5 transition-colors cursor-pointer disabled:opacity-40 ${toggleButtonClasses}`}
      >
        {visible ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
      </button>
    </div>
  )
}
