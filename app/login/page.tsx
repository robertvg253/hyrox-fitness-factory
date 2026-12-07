'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Image from 'next/image'
import Link from 'next/link'
import { Loader2, ArrowRight } from 'lucide-react'
import { iniciarSesionUsuario } from '@/app/auth/actions'
import toast from 'react-hot-toast'

export default function LoginPage() {
  const router = useRouter()
  
  const [loading, setLoading] = useState(false)
  const [identificador, setIdentificador] = useState('')
  const [password, setPassword] = useState('')

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!identificador.trim()) return toast.error('Ingresa tu correo electrónico')
    if (!password) return toast.error('Ingresa tu contraseña')

    setLoading(true)
    try {
      const res = await iniciarSesionUsuario(identificador.trim(), password)
      
      if (!res.success) {
        toast.error('Credenciales inválidas')
        return
      }

      toast.success('¡Bienvenido!')
      router.push(res.redirectUrl || res.redirect || '/dashboard')
      router.refresh()
    } catch {
      toast.error('Credenciales inválidas')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-black p-6 text-white">
      <div className="w-full max-w-sm space-y-8 bg-zinc-950/80 p-8 rounded-2xl border border-zinc-900 shadow-2xl animate-in fade-in zoom-in-95 duration-300">
        <div className="flex flex-col items-center text-center">
          <Image
            src="/images/LOGO TEXTURA01.png"
            alt="Logo"
            width={150}
            height={50}
            className="h-auto w-[150px] object-contain mb-2"
            priority
          />
          <h2 className="text-xs font-bold tracking-widest text-zinc-400 uppercase">
            ACCESO ATLETAS
          </h2>
        </div>

        <form onSubmit={handleLoginSubmit} className="space-y-6">
          <div className="space-y-2">
            <label className="block text-sm font-medium text-zinc-400 ml-1">
              Correo Electrónico
            </label>
            <input
              required
              type="text"
              autoComplete="username"
              value={identificador}
              onChange={e => setIdentificador(e.target.value)}
              disabled={loading}
              className="w-full p-4 bg-black border border-zinc-800 rounded-xl text-white placeholder-zinc-600 focus:outline-none focus:ring-1 focus:ring-[#02D7E5] focus:border-[#02D7E5] transition-all disabled:opacity-50 font-medium"
              placeholder="tu@email.com"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="block text-sm font-medium text-zinc-400 ml-1">
                Contraseña
              </label>
              <Link
                href="/recuperar-contrasena"
                className="text-xs font-bold text-[#02D7E5] hover:underline"
              >
                ¿Olvidaste tu contraseña?
              </Link>
            </div>
            <input
              required
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              disabled={loading}
              className="w-full p-4 bg-black border border-zinc-800 rounded-xl text-base text-white placeholder-zinc-600 focus:outline-none focus:ring-1 focus:ring-[#02D7E5] focus:border-[#02D7E5] transition-all disabled:opacity-50 font-medium"
              placeholder="••••••••"
            />
          </div>

          <button
            type="submit"
            disabled={loading || !identificador.trim() || !password}
            className="w-full flex items-center justify-center gap-2 py-4 font-bold text-black bg-[#02D7E5] hover:bg-[#02D7E5]/90 rounded-xl transition-all disabled:opacity-50 shadow-[0_0_15px_rgba(2,215,229,0.2)] cursor-pointer"
          >
            {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : (
              <>Iniciar Sesión <ArrowRight className="w-4 h-4" /></>
            )}
          </button>
        </form>

        <div className="flex flex-col items-center gap-2.5 pt-6 border-t border-zinc-900">
          <Link href="/registro" className="text-sm font-medium text-zinc-300 hover:text-white transition-colors">
            ¿Nuevo atleta? <span className="text-[#02D7E5] font-bold">Regístrate gratis aquí</span>
          </Link>
          <Link href="/activacion" className="text-xs font-medium text-zinc-500 hover:text-zinc-300 transition-colors">
            ¿Tienes cupo asignado? Activa tu cuenta
          </Link>
        </div>
      </div>
    </div>
  )
}
