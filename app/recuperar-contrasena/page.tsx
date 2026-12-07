'use client'

import React, { useState, useEffect, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  AlertCircle,
  Loader2,
  Eye,
  EyeOff,
  Mail,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { createClient } from '@/src/utils/supabase/client'

function RecuperarContrasenaContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const supabase = createClient()

  const modoInicial = searchParams.get('modo') === 'nueva-clave'
  const [modoNuevaClave, setModoNuevaClave] = useState(modoInicial)

  // Paso 1: Solicitar enlace de recuperación
  const [email, setEmail] = useState('')
  const [correoEnviado, setCorreoEnviado] = useState(false)

  // Paso 2: Definir nueva contraseña (tras volver desde el link del correo)
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [claveActualizada, setClaveActualizada] = useState(false)

  const [isLoading, setIsLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setModoNuevaClave(true)
      }
    })
    return () => subscription.unsubscribe()
  }, [supabase])

  const hasMinLength = password.length >= 8
  const hasUppercase = /[A-Z]/.test(password)
  const hasNumber = /[0-9]/.test(password)
  const hasSpecial = /[^A-Za-z0-9]/.test(password)
  const passwordsMatch = password === confirmPassword && password.length > 0
  const isPasswordReady =
    hasMinLength && hasUppercase && hasNumber && hasSpecial && passwordsMatch

  const handleEnviarEnlace = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanEmail = email.trim().toLowerCase()
    if (!cleanEmail || !cleanEmail.includes('@')) {
      return toast.error('Ingresa un correo electrónico válido.')
    }

    setIsLoading(true)
    setErrorMsg(null)

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: `${window.location.origin}/recuperar-contrasena?modo=nueva-clave`,
      })

      if (error) {
        setErrorMsg(
          error.message ||
            'No se pudo enviar el enlace de recuperación. Intenta en unos minutos.'
        )
        return
      }

      setCorreoEnviado(true)
      toast.success('Enlace de recuperación enviado.')
    } catch {
      setErrorMsg('Error de conexión al solicitar recuperación.')
    } finally {
      setIsLoading(false)
    }
  }

  const handleActualizarClave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isPasswordReady) {
      return toast.error('Tu nueva contraseña debe cumplir todos los requisitos.')
    }

    setIsLoading(true)
    setErrorMsg(null)

    try {
      const { error } = await supabase.auth.updateUser({
        password,
      })

      if (error) {
        setErrorMsg(
          error.message ||
            'El enlace expiró o la sesión de recuperación ya no es válida. Solicita un nuevo enlace.'
        )
        return
      }

      setClaveActualizada(true)
      toast.success('¡Contraseña actualizada correctamente!')
      setTimeout(() => {
        router.push('/login')
      }, 1800)
    } catch {
      setErrorMsg('Error de conexión al guardar la nueva contraseña.')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <main className="min-h-[100dvh] bg-[#080808] text-white flex flex-col justify-start selection:bg-[#02D7E5] selection:text-[#080808]">
      <div className="w-full max-w-lg mx-auto min-h-[100dvh] flex flex-col bg-white text-[#080808] md:border-x md:border-white/15">
        {/* HERO EDITORIAL EN NEGRO PURO */}
        <header className="relative bg-[#080808] text-white overflow-hidden shrink-0">
          <div
            className="absolute inset-0 bg-cover bg-center opacity-35 pointer-events-none"
            style={{ backgroundImage: `url('/images/admin-bg.png')` }}
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#080808]/65 via-[#080808]/75 to-[#080808] pointer-events-none" />

          <div className="relative z-10 px-5 sm:px-7 pt-4 pb-7 space-y-5">
            <div className="flex items-center justify-between gap-3">
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-white hover:text-[#02D7E5] transition-colors py-1"
              >
                <ArrowLeft className="w-4 h-4 text-[#02D7E5]" />
                <span>Login</span>
              </Link>

              <Link
                href="/"
                className="font-display text-lg font-black uppercase tracking-wider text-white"
              >
                HYROX <span className="text-[#02D7E5]">FACTORY</span>
              </Link>

              <span className="text-[11px] font-bold uppercase tracking-widest text-[#02D7E5]">
                (Seguridad)
              </span>
            </div>

            <div className="space-y-2 pt-1">
              <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-neutral-400 block">
                {modoNuevaClave
                  ? '(Paso Final • Nueva Clave)'
                  : '(Recuperación de Acceso)'}
              </span>
              <h1 className="font-display text-[44px] sm:text-[54px] font-black uppercase leading-[0.92] tracking-tight text-white">
                {modoNuevaClave ? 'CREA TU NUEVA' : 'RECUPERA TU'}{' '}
                <span className="text-[#02D7E5] block">CONTRASEÑA</span>
              </h1>
              <p className="text-xs sm:text-sm text-neutral-300 leading-relaxed max-w-sm">
                {modoNuevaClave
                  ? 'Define una nueva contraseña segura para volver a tu panel de atleta.'
                  : 'Ingresa el correo de tu cuenta y te enviaremos un enlace seguro para restablecerla.'}
              </p>
            </div>
          </div>

          <div className="relative z-10 w-full h-1 bg-[#02D7E5]" />
        </header>

        {/* CUERPO EN BLANCO PURO */}
        <section className="flex-1 bg-white text-[#080808] px-5 sm:px-7 py-8 flex flex-col justify-between">
          <div>
            {errorMsg && (
              <div className="mb-6 px-4 py-3.5 bg-[#080808] text-white border-l-4 border-red-500 flex items-start gap-3">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <p className="text-xs font-medium leading-relaxed">{errorMsg}</p>
              </div>
            )}

            {modoNuevaClave ? (
              claveActualizada ? (
                <div className="space-y-6">
                  <div className="p-5 bg-[#080808] text-white space-y-2">
                    <span className="text-[11px] font-bold uppercase tracking-widest text-[#02D7E5] block">
                      (Acceso Restablecido)
                    </span>
                    <h2 className="font-display text-3xl font-black uppercase leading-none">
                      CONTRASEÑA ACTUALIZADA
                    </h2>
                    <p className="text-xs text-neutral-300 leading-relaxed">
                      Ya puedes iniciar sesión con tu nueva clave. Redirigiendo...
                    </p>
                  </div>

                  <Link
                    href="/login"
                    className="w-full h-14 bg-[#02D7E5] text-[#080808] font-display text-xl font-black uppercase tracking-wider flex items-center justify-center gap-2"
                  >
                    <span>Ir al Login</span>
                    <ArrowRight className="w-5 h-5" />
                  </Link>
                </div>
              ) : (
                <form onSubmit={handleActualizarClave} className="space-y-5">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="nueva-clave"
                      className="text-xs font-extrabold uppercase tracking-widest text-[#080808] block"
                    >
                      Nueva Contraseña
                    </label>
                    <div className="relative">
                      <input
                        id="nueva-clave"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        placeholder="Mínimo 8 caracteres"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full h-14 pl-4 pr-12 bg-neutral-100 border-b-2 border-[#080808] text-base font-semibold text-[#080808] placeholder-neutral-400 focus:outline-none focus:bg-white focus:border-[#02D7E5]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label="Mostrar contraseña"
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-neutral-600 hover:text-[#080808] cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="w-5 h-5" />
                        ) : (
                          <Eye className="w-5 h-5" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="confirmar-clave"
                      className="text-xs font-extrabold uppercase tracking-widest text-[#080808] block"
                    >
                      Confirmar Contraseña
                    </label>
                    <input
                      id="confirmar-clave"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      placeholder="Repite la nueva contraseña"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full h-14 px-4 bg-neutral-100 border-b-2 border-[#080808] text-base font-semibold text-[#080808] placeholder-neutral-400 focus:outline-none focus:bg-white focus:border-[#02D7E5]"
                    />
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { ok: hasMinLength, label: '8+ caract.' },
                      { ok: hasUppercase, label: '1 Mayúscula' },
                      { ok: hasNumber, label: '1 Número' },
                      { ok: hasSpecial, label: '1 Símbolo' },
                      { ok: passwordsMatch, label: 'Coinciden' },
                    ].map((req) => (
                      <span
                        key={req.label}
                        className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold uppercase tracking-wider ${
                          req.ok
                            ? 'bg-[#080808] text-[#02D7E5]'
                            : 'bg-neutral-100 text-neutral-500'
                        }`}
                      >
                        <Check className="w-3 h-3" />
                        {req.label}
                      </span>
                    ))}
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading || !isPasswordReady}
                    className="w-full h-14 bg-[#02D7E5] hover:bg-[#02D7E5]/90 text-[#080808] font-display text-xl font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-35"
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin text-[#080808]" />
                        <span>Guardando...</span>
                      </>
                    ) : (
                      <span>Guardar Nueva Contraseña</span>
                    )}
                  </button>
                </form>
              )
            ) : correoEnviado ? (
              <div className="space-y-6">
                <div className="p-5 bg-[#080808] text-white space-y-2">
                  <span className="text-[11px] font-bold uppercase tracking-widest text-[#02D7E5] block">
                    (Correo Enviado)
                  </span>
                  <h2 className="font-display text-3xl font-black uppercase leading-none text-white">
                    REVISA TU BANDEJA
                  </h2>
                  <p className="text-xs text-neutral-300 leading-relaxed pt-1">
                    Si existe una cuenta asociada a{' '}
                    <strong className="text-white">{email}</strong>, recibirás
                    un enlace para restablecer tu contraseña. Revisa también la
                    carpeta de spam.
                  </p>
                </div>

                <Link
                  href="/login"
                  className="w-full h-14 bg-[#080808] hover:bg-neutral-900 text-white font-display text-xl font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors"
                >
                  <span>Volver al Login</span>
                  <ArrowRight className="w-5 h-5 text-[#02D7E5]" />
                </Link>
              </div>
            ) : (
              <form onSubmit={handleEnviarEnlace} className="space-y-6">
                <div className="space-y-2">
                  <label
                    htmlFor="recuperar-email"
                    className="text-xs font-extrabold uppercase tracking-widest text-[#080808] block"
                  >
                    Correo Electrónico
                  </label>
                  <input
                    id="recuperar-email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    required
                    autoFocus
                    placeholder="atleta@correo.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full h-14 px-4 bg-neutral-100 border-b-2 border-[#080808] text-base font-semibold text-[#080808] placeholder-neutral-400 focus:outline-none focus:bg-white focus:border-[#02D7E5] transition-colors"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isLoading || !email.trim() || !email.includes('@')}
                  className="w-full h-14 bg-[#02D7E5] hover:bg-[#02D7E5]/90 text-[#080808] font-display text-xl font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-35"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin text-[#080808]" />
                      <span>Enviando Enlace...</span>
                    </>
                  ) : (
                    <>
                      <Mail className="w-5 h-5 text-[#080808]" />
                      <span>Enviar Enlace de Recuperación</span>
                    </>
                  )}
                </button>
              </form>
            )}
          </div>

          <footer className="mt-10 pt-5 border-t border-black/15 flex items-center justify-between text-xs">
            <Link
              href="/login"
              className="font-extrabold text-[#080808] underline decoration-[#02D7E5] decoration-2 underline-offset-4"
            >
              Volver a iniciar sesión
            </Link>
            <Link
              href="/registro"
              className="font-bold uppercase tracking-wider text-neutral-500 hover:text-[#080808]"
            >
              Crear cuenta
            </Link>
          </footer>
        </section>
      </div>
    </main>
  )
}

export default function RecuperarContrasenaPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[100dvh] bg-[#080808] flex items-center justify-center text-white">
          <Loader2 className="w-6 h-6 animate-spin text-[#02D7E5]" />
        </div>
      }
    >
      <RecuperarContrasenaContent />
    </Suspense>
  )
}
