import { BottomNav } from '@/components/BottomNav'
import Link from 'next/link'

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="min-h-[100dvh] bg-[#080808] text-white pb-20 font-sans selection:bg-[#02D7E5] selection:text-[#080808]">
      <div className="max-w-lg mx-auto relative min-h-[100dvh] md:border-x md:border-white/15 bg-[#080808]">
        {/* Header Editorial Fijo Superior con Safe-Area */}
        <header className="sticky top-0 z-40 w-full bg-[#080808] border-b border-white/15 pt-4 sm:pt-5 pb-3 px-5">
          <div className="flex items-center justify-between w-full">
            <Link
              href="/dashboard"
              className="font-display text-xl font-black uppercase tracking-wider text-white leading-none"
            >
              HYROX <span className="text-[#02D7E5]">FACTORY</span>
            </Link>

            <span className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#02D7E5]">
              (Portal Atleta)
            </span>
          </div>
        </header>

        {children}
        <BottomNav />
      </div>
    </div>
  )
}
