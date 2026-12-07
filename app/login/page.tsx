'use client'

import React, { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Loader2, ArrowRight, ShieldCheck } from 'lucide-react'
import toast from 'react-hot-toast'
import { iniciarSesionUsuario } from '@/app/auth/actions'
import { sanitizeNextPath } from '@/src/utils/safeRedirect'
import PasswordInput from '@/components/ui/PasswordInput'
import FitnessFactoryLogo from '@/components/brand/FitnessFactoryLogo'
import EditorialFooter from '@/components/brand/EditorialFooter'

export default function LoginPage() {
  const router = useRouter()

  const [loading, setLoading] = useState(false)
  const [identificador, setIdentificador] = useState('')
  const [password, setPassword] = useState('')
  const [nextPath, setNextPath] = useState<string | null>(null)

  useEffect(() => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    const rawNext = params.get('next') || params.get('redirectTo')
    setNextPath(sanitizeNextPath(rawNext, '/dashboard'))
  }, [])

  const esEnlaceInvitacion = Boolean(
    nextPath && nextPath.includes('invitacion=')
  )

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!identificador.trim()) {
      return toast.error('Ingresa tu correo electrónico.')
    }
    if (!password) {
      return toast.error('Ingresa tu contraseña.')
    }

    setLoading(true)
    try {
      const res = await iniciarSesionUsuario(identificador.trim(), password)

      if (!res.success) {
        toast.error('Credenciales inválidas.')
        return
      }

      toast.success('¡Bienvenido a la pista!')

      const currentParams =
        typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search)
          : null
      const safeNext =
        sanitizeNextPath(
          currentParams?.get('next') || currentParams?.get('redirectTo'),
          '/dashboard'
        ) || nextPath

      const destinoFinal =
        res.rol !== 'admin' && safeNext
          ? safeNext
          : res.redirectUrl || res.redirect || '/dashboard'

      router.push(destinoFinal)
      router.refresh()
    } catch {
      toast.error('Credenciales inválidas.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="min-h-[100dvh] bg-[#080808] text-white flex flex-col justify-start selection:bg-[#02D7E5] selection:text-[#080808]">
      <div className="w-full max-w-lg mx-auto min-h-[100dvh] flex flex-col bg-white text-[#080808] md:border-x md:border-white/15">
        {/* =====================================================================
            BLOQUE SUPERIOR: HERO EDITORIAL EN NEGRO PURO (#080808) + FOTO
        ===================================================================== */}
        <header className="relative bg-[#080808] text-white overflow-hidden shrink-0">
          <div
            className="absolute inset-0 bg-cover bg-center opacity-35 pointer-events-none"
            style={{ backgroundImage: `url('/images/admin-bg.png')` }}
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#080808]/60 via-[#080808]/80 to-[#080808] pointer-events-none" />

          <div className="relative z-10 px-5 sm:px-7 pt-5 pb-7 space-y-6">
            {/* Barra Superior con Logo Oficial Fitness Factory */}
            <div className="flex items-center justify-between gap-3">
              <Link
                href="/"
                className="flex items-center gap-2.5"
                aria-label="Hyrox Fitness Factory"
              >
                <FitnessFactoryLogo tone="onDark" size="md" priority />
              </Link>

              <span className="px-2.5 py-1 bg-[#02D7E5] text-[#080808] text-[10px] font-black uppercase tracking-widest">
                HYROX FACTORY
              </span>
            </div>

            {/* Titular Editorial de Alto Impacto */}
            <div className="space-y-2 pt-1">
              <span className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#02D7E5] block">
                (ACCESO OFICIAL ATLETAS)
              </span>
              <h1 className="font-display text-5xl sm:text-6xl font-black uppercase leading-[0.92] tracking-tight text-white">
                INICIA{' '}
                <span className="text-[#02D7E5] block">SESIÓN</span>
              </h1>
              <p className="text-xs sm:text-sm text-neutral-300 leading-relaxed max-w-sm">
                Consulta tus tiempos oficiales, inscríbete en próximos eventos y
                gestiona tus duplas.
              </p>
            </div>
          </div>

          <div className="relative z-10 w-full h-1 bg-[#02D7E5]" />
        </header>

        {/* =====================================================================
            BLOQUE CENTRAL: FORMULARIO DE ALTO CONTRASTE EN BLANCO PURO (#FFFFFF)
        ===================================================================== */}
        <section className="flex-1 bg-white text-[#080808] px-5 sm:px-7 py-8 flex flex-col justify-between">
          <form onSubmit={handleLoginSubmit} className="space-y-6">
            {esEnlaceInvitacion && (
              <div className="p-3.5 bg-[#02D7E5]/15 border-l-4 border-[#02D7E5] text-xs font-bold text-[#080808] leading-relaxed">
                Inicia sesión con tu cuenta de atleta para ir directamente a
                aceptar o rechazar tu invitación de dupla.
              </div>
            )}
            {/* Correo Electrónico */}
            <div className="space-y-2">
              <label
                htmlFor="login-email"
                className="text-xs font-extrabold uppercase tracking-widest text-[#080808] block"
              >
                Correo Electrónico
              </label>
              <input
                id="login-email"
                required
                type="email"
                inputMode="email"
                autoComplete="username"
                value={identificador}
                onChange={(e) => setIdentificador(e.target.value)}
                disabled={loading}
                placeholder="atleta@correo.com"
                className="w-full h-14 px-4 bg-neutral-100 border-b-2 border-[#080808] text-base font-semibold text-[#080808] placeholder-neutral-400 focus:outline-none focus:bg-white focus:border-[#02D7E5] transition-colors disabled:opacity-50"
              />
            </div>

            {/* Contraseña con componente reutilizable PasswordInput ("Ojito") */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="login-password"
                  className="text-xs font-extrabold uppercase tracking-widest text-[#080808]"
                >
                  Contraseña
                </label>
                <Link
                  href="/recuperar-contrasena"
                  className="text-xs font-extrabold text-[#080808] underline decoration-[#02D7E5] decoration-2 underline-offset-4 hover:text-[#02A8B3]"
                >
                  ¿Olvidaste tu contraseña?
                </Link>
              </div>

              <PasswordInput
                id="login-password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={loading}
                placeholder="••••••••"
              />
            </div>

            {/* Botón CTA Principal Sólido */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={loading || !identificador.trim() || !password}
                className="w-full h-14 bg-[#02D7E5] hover:bg-[#02D7E5]/90 text-[#080808] font-display text-xl font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-35"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin text-[#080808]" />
                    <span>Ingresando...</span>
                  </>
                ) : (
                  <>
                    <span>Iniciar Sesión</span>
                    <ArrowRight className="w-5 h-5 text-[#080808]" />
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Enlaces Secundarios Limpios */}
          <div className="mt-10 pt-6 border-t border-black/15 space-y-4">
            <div className="flex flex-col gap-3">
              <Link
                href="/registro"
                className="w-full h-12 border-2 border-[#080808] bg-white hover:bg-neutral-100 text-[#080808] text-xs font-extrabold uppercase tracking-widest flex items-center justify-center gap-2 transition-colors"
              >
                <span>Registrar</span>
                <ArrowRight className="w-4 h-4 text-[#02A8B3]" />
              </Link>

              <div className="flex items-center justify-center pt-1 text-xs">
                <Link
                  href="/admin/login"
                  className="inline-flex items-center gap-1 font-bold uppercase tracking-wider text-[11px] text-neutral-500 hover:text-[#080808]"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Dirección de Carrera</span>
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Footer Editorial con Logo Oficial Fitness Factory */}
        <EditorialFooter />
      </div>
    </main>
  )
}
