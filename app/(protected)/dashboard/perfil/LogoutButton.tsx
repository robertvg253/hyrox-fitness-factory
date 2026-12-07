'use client'

import { createClient } from '@/src/utils/supabase/client'
import { useRouter } from 'next/navigation'
import { LogOut } from 'lucide-react'
import { useState } from 'react'

export default function LogoutButton() {
  const router = useRouter()
  const supabase = createClient()
  const [loading, setLoading] = useState(false)

  const handleLogout = async () => {
    setLoading(true)
    try {
      await supabase.auth.signOut()
      router.push('/login')
      router.refresh()
    } catch (err) {
      console.error('Error al cerrar sesión:', err)
      setLoading(false)
    }
  }

  return (
    <button
      type="button"
      onClick={handleLogout}
      disabled={loading}
      className="w-full h-13 flex items-center justify-center gap-2 border-2 border-red-500 bg-[#080808] text-red-400 hover:bg-red-600 hover:text-white hover:border-red-600 transition-colors font-display text-lg font-extrabold uppercase tracking-wider cursor-pointer disabled:opacity-50"
    >
      <LogOut className="w-4 h-4" />
      <span>{loading ? 'Cerrando sesión...' : 'Cerrar Sesión'}</span>
    </button>
  )
}
