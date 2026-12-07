'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Home, Trophy, User } from 'lucide-react'

export function BottomNav() {
  const pathname = usePathname()

  const navItems = [
    {
      href: '/dashboard',
      label: 'Inicio',
      icon: Home,
      isActive: pathname === '/dashboard',
    },
    {
      href: '/dashboard/competicion',
      label: 'Competición',
      icon: Trophy,
      isActive:
        pathname?.startsWith('/dashboard/competicion') ||
        pathname?.startsWith('/dashboard/leaderboard'),
    },
    {
      href: '/dashboard/perfil',
      label: 'Perfil',
      icon: User,
      isActive: pathname?.startsWith('/dashboard/perfil'),
    },
  ]

  return (
    <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-lg bg-[#080808] border-t-2 border-white/15 z-40">
      <div className="grid grid-cols-3">
        {navItems.map((item) => {
          const Icon = item.icon
          const active = item.isActive
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`relative flex flex-col items-center justify-center gap-1 py-3 transition-colors ${
                active
                  ? 'bg-[#02D7E5] text-[#080808]'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              <Icon className={`w-5 h-5 ${active ? 'stroke-[2.5]' : 'stroke-[1.8]'}`} />
              <span className="text-[10px] font-extrabold uppercase tracking-widest">
                {item.label}
              </span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
