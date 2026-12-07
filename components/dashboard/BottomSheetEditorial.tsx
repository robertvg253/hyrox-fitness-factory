'use client'

import React, { useEffect, useState, useRef } from 'react'
import { X } from 'lucide-react'

interface BottomSheetEditorialProps {
  isOpen: boolean
  onClose: () => void
  disabledClose?: boolean
  /** Clase de altura opcional cuando no se usa modo progresivo (ej. 'min-h-[45dvh] max-h-[52dvh]') */
  heightClass?: string
  /** Proporción inicial de altura respecto a visualViewport.height (ej. 0.68 = 68%) */
  initialHeightRatio?: number
  /** Proporción expandida cuando expanded === true (ej. 0.94 = 94%) */
  expandedHeightRatio?: number
  /** Activa Etapa 2 (ej. al enfocar el buscador mientras sube el teclado virtual) */
  expanded?: boolean
  /** Si es false, el contenedor del cuerpo actúa como flex-col sin scroll externo para fijar un buscador arriba y scrollear solo la lista */
  bodyScrollable?: boolean
  eyebrow: string
  title: string
  subtitle?: string
  children: React.ReactNode
  footer?: React.ReactNode
}

const ANIMATION_MS = 300

/**
 * Bottom Sheet Mobile-First en estética editorial deportiva de alto contraste:
 * - Animación fluida real al abrir y al cerrar (desmonta tras 300ms sin destellos).
 * - Soporte cross-browser para Safari iOS, Chrome iOS y Chrome Android usando
 *   window.visualViewport (resize + scroll) y safe-area-inset-bottom.
 * - Soporta expansión progresiva en 2 etapas (ej. 68% -> 94% al enfocar buscador).
 */
export default function BottomSheetEditorial({
  isOpen,
  onClose,
  disabledClose = false,
  heightClass = 'max-h-[75dvh]',
  initialHeightRatio,
  expandedHeightRatio = 0.94,
  expanded = false,
  bodyScrollable = true,
  eyebrow,
  title,
  subtitle,
  children,
  footer,
}: BottomSheetEditorialProps) {
  const [shouldRender, setShouldRender] = useState(isOpen)
  const [isVisible, setIsVisible] = useState(false)
  const [viewportMetrics, setViewportMetrics] = useState<{
    height: number
    offsetTop: number
  }>({ height: 0, offsetTop: 0 })

  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const raf1Ref = useRef<number | null>(null)
  const raf2Ref = useRef<number | null>(null)

  // 1. Ciclo de montaje y animación suave de entrada/salida (300ms)
  useEffect(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
    if (raf1Ref.current !== null) cancelAnimationFrame(raf1Ref.current)
    if (raf2Ref.current !== null) cancelAnimationFrame(raf2Ref.current)

    if (isOpen) {
      setShouldRender(true)
      // Doble rAF para garantizar que el primer frame pinte opacity-0 + translate-y-full
      raf1Ref.current = requestAnimationFrame(() => {
        raf2Ref.current = requestAnimationFrame(() => {
          setIsVisible(true)
        })
      })
    } else {
      setIsVisible(false)
      closeTimerRef.current = setTimeout(() => {
        setShouldRender(false)
      }, ANIMATION_MS)
    }

    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current)
      if (raf1Ref.current !== null) cancelAnimationFrame(raf1Ref.current)
      if (raf2Ref.current !== null) cancelAnimationFrame(raf2Ref.current)
    }
  }, [isOpen])

  // 2. Tracking en tiempo real de visualViewport (Safari iOS + Chrome iOS + Chrome Android)
  useEffect(() => {
    if (!shouldRender || typeof window === 'undefined') return

    const updateViewport = () => {
      const vv = window.visualViewport
      if (vv) {
        setViewportMetrics({
          height: Math.round(vv.height),
          offsetTop: Math.max(0, Math.round(vv.offsetTop)),
        })
      } else {
        setViewportMetrics({
          height: window.innerHeight,
          offsetTop: 0,
        })
      }
    }

    updateViewport()

    const vv = window.visualViewport
    if (vv) {
      vv.addEventListener('resize', updateViewport)
      vv.addEventListener('scroll', updateViewport)
    }
    window.addEventListener('resize', updateViewport)

    return () => {
      if (vv) {
        vv.removeEventListener('resize', updateViewport)
        vv.removeEventListener('scroll', updateViewport)
      }
      window.removeEventListener('resize', updateViewport)
    }
  }, [shouldRender])

  // 3. Bloqueo de scroll de fondo y cierre con Escape
  useEffect(() => {
    if (!shouldRender) return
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
  }, [shouldRender, onClose, disabledClose])

  if (!shouldRender) return null

  const hasViewportHeight = viewportMetrics.height > 0

  // Estilo de contenedor externo anclado exactamente al visualViewport visible
  const overlayStyle: React.CSSProperties = hasViewportHeight
    ? {
        top: `${viewportMetrics.offsetTop}px`,
        height: `${viewportMetrics.height}px`,
      }
    : {}

  // Cálculo dinámico de altura en 2 etapas cuando se define initialHeightRatio
  const panelStyle: React.CSSProperties = {}
  if (typeof initialHeightRatio === 'number') {
    const ratio = expanded ? expandedHeightRatio : initialHeightRatio
    if (hasViewportHeight) {
      const computedHeight = Math.round(viewportMetrics.height * ratio)
      panelStyle.height = `${computedHeight}px`
      panelStyle.maxHeight = `${Math.round(viewportMetrics.height * 0.96)}px`
    } else {
      panelStyle.height = `${Math.round(ratio * 100)}dvh`
      panelStyle.maxHeight = '96dvh'
    }
  } else if (hasViewportHeight) {
    panelStyle.maxHeight = `${Math.round(viewportMetrics.height * 0.92)}px`
  }

  return (
    <div
      style={overlayStyle}
      className={`fixed inset-x-0 ${
        hasViewportHeight ? '' : 'inset-y-0'
      } z-50 flex items-end justify-center transition-opacity duration-300 ease-out ${
        isVisible
          ? 'bg-black/75 opacity-100 pointer-events-auto'
          : 'bg-black/75 opacity-0 pointer-events-none'
      }`}
      onClick={() => !disabledClose && onClose()}
      role="dialog"
      aria-modal="true"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={panelStyle}
        className={`w-full max-w-lg bg-white text-[#080808] rounded-t-3xl border-t-4 border-[#02D7E5] flex flex-col overflow-hidden transition-[transform,height,max-height] duration-300 ease-out will-change-transform ${
          isVisible ? 'translate-y-0' : 'translate-y-full'
        } ${typeof initialHeightRatio === 'number' ? '' : heightClass}`}
      >
        {/* Cabecera Editorial en Negro Puro con Tirador Superior */}
        <div
          className={`bg-[#080808] text-white px-5 shrink-0 transition-all duration-200 ${
            expanded ? 'pt-2.5 pb-3 space-y-2' : 'pt-3 pb-4 space-y-3'
          }`}
        >
          {/* Tirador superior táctil */}
          <div className="w-12 h-1.5 bg-white/25 rounded-full mx-auto" />

          <div className="flex items-start justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <span className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#02D7E5] block">
                {eyebrow}
              </span>
              <h2
                className={`font-display font-black uppercase leading-[0.94] tracking-tight text-white transition-all duration-200 ${
                  expanded ? 'text-2xl' : 'text-3xl'
                }`}
              >
                {title}
              </h2>
              {subtitle && !expanded && (
                <p className="text-xs text-neutral-300 leading-snug pt-0.5 truncate">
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

        {/* Cuerpo */}
        <div
          className={`flex-1 min-h-0 bg-white text-[#080808] ${
            bodyScrollable
              ? 'overflow-y-auto overscroll-contain px-5 py-5'
              : 'flex flex-col overflow-hidden px-5 pt-4 pb-3'
          }`}
        >
          {children}
        </div>

        {/* Footer Fijo con Safe Area para Safari iOS / Chrome iOS / Android */}
        {footer && (
          <div className="px-5 pt-3.5 pb-[max(1rem,env(safe-area-inset-bottom))] bg-[#080808] border-t border-white/15 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}
