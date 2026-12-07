import { BottomNav } from '@/components/BottomNav'
import FitnessFactoryLogo from '@/components/brand/FitnessFactoryLogo'
import EditorialFooter from '@/components/brand/EditorialFooter'
import Link from 'next/link'

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="min-h-[100dvh] bg-[#080808] text-white pb-16 font-sans selection:bg-[#02D7E5] selection:text-[#080808]">
      <div className="max-w-lg mx-auto relative min-h-[100dvh] flex flex-col md:border-x md:border-white/15 bg-[#080808]">
        {/* Header Editorial Fijo Superior con Logo Oficial Fitness Factory */}
        <header className="sticky top-0 z-40 w-full bg-[#080808] border-b border-white/15 pt-3.5 sm:pt-4 pb-3 px-5">
          <div className="flex items-center justify-between gap-3 w-full">
            <Link
              href="/dashboard"
              className="flex items-center gap-2.5 min-w-0"
              aria-label="Hyrox Fitness Factory Inicio"
            >
              <FitnessFactoryLogo tone="onDark" size="sm" priority />
              <div className="h-4 w-px bg-white/20 shrink-0" aria-hidden="true" />
              <span className="font-display text-lg font-black uppercase tracking-wider text-white leading-none truncate">
                HYROX <span className="text-[#02D7E5]">FACTORY</span>
              </span>
            </Link>

            <span className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#02D7E5] shrink-0">
              (Atleta)
            </span>
          </div>
        </header>

        <div className="flex-1 flex flex-col">{children}</div>

        {/* Footer Editorial Global con Marca Fitness Factory */}
        <EditorialFooter className="pb-10" />

        <BottomNav />
      </div>
    </div>
  )
}
