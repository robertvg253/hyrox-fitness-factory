import React from 'react'
import Link from 'next/link'
import FitnessFactoryLogo from './FitnessFactoryLogo'

interface EditorialFooterProps {
  showPrivacyLink?: boolean
  className?: string
}

/**
 * Footer editorial de cierre consistente en fondo negro puro (#080808)
 * con logo oficial de Fitness Factory y firma Hyrox.
 */
export default function EditorialFooter({
  showPrivacyLink = true,
  className = '',
}: EditorialFooterProps) {
  return (
    <footer
      className={`bg-[#080808] text-white border-t border-white/15 px-5 py-6 ${className}`.trim()}
    >
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <FitnessFactoryLogo tone="onDark" size="sm" />
          <div className="h-5 w-px bg-white/15" aria-hidden="true" />
          <span className="font-display text-sm font-black uppercase tracking-wider text-white">
            HYROX <span className="text-[#02D7E5]">FACTORY</span>
          </span>
        </div>

        {showPrivacyLink && (
          <Link
            href="/privacidad"
            className="text-[10px] font-extrabold uppercase tracking-widest text-neutral-400 hover:text-[#02D7E5] transition-colors"
          >
            Privacidad
          </Link>
        )}
      </div>

      <p className="mt-4 pt-3 border-t border-white/10 text-[10px] font-semibold uppercase tracking-widest text-neutral-500">
        © 2026 Hyrox — Fitness Factory • Plataforma Oficial de Competición
      </p>
    </footer>
  )
}
