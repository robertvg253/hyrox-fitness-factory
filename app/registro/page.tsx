'use client'

import React, { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ArrowRight,
  ArrowLeft,
  Eye,
  EyeOff,
  Check,
  AlertCircle,
  Loader2,
  RefreshCw,
  Calendar,
  ExternalLink,
  Mail,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { createClient } from '@/src/utils/supabase/client'
import {
  obtenerEventosAbiertosRegistro,
  evaluarDisponibilidadRegistro,
  registrarAtletaAutonomo,
} from './actions'
import {
  Evento,
  ModalidadEvento,
  MODALIDADES_EVENTO,
} from '@/src/types'
import { formatFechaEvento12h } from '@/src/utils/time'
import ModalPrivacidadDerecho from '@/components/legal/ModalPrivacidadDerecho'

type WizardStep = 1 | 2 | 3 | 4 | 5

const STEP_EDITORIAL: Record<
  WizardStep,
  {
    code: string
    label: string
    headlineTop: string
    headlineAccent: string
    helper: string
  }
> = {
  1: {
    code: '01 / 05',
    label: '(Identidad)',
    headlineTop: 'ENTRA A LA',
    headlineAccent: 'PISTA OFICIAL',
    helper: 'Documento de identidad y nombre completo para tu ficha y ranking.',
  },
  2: {
    code: '02 / 05',
    label: '(Perfil de Atleta)',
    headlineTop: 'CONTACTO Y',
    headlineAccent: 'NACIMIENTO',
    helper: 'Tu correo será tu llave al portal multi-evento Hyrox Factory.',
  },
  3: {
    code: '03 / 05',
    label: '(Verificación de Correo)',
    headlineTop: 'VALIDA TU',
    headlineAccent: 'CORREO',
    helper: 'Te enviaremos un código de 6 dígitos a tu correo para confirmar tu cuenta.',
  },
  4: {
    code: '04 / 05',
    label: '(Acceso y Privacidad)',
    headlineTop: 'EQUIPAMIENTO',
    headlineAccent: 'Y SEGURIDAD',
    helper: 'Selecciona tu talla, define tu contraseña y acepta las políticas.',
  },
  5: {
    code: '05 / 05',
    label: '(Convocatoria Opcional)',
    headlineTop: 'COMPLETA TU',
    headlineAccent: 'REGISTRO',
    helper: 'Inscríbete ahora en un evento abierto o entra directo a tu panel.',
  },
}

export default function RegistroEditorialPage() {
  const router = useRouter()
  const supabase = createClient()

  const [step, setStep] = useState<WizardStep>(1)
  const [direction, setDirection] = useState<1 | -1>(1)

  // Bloqueo anti-doble-clic (estado + ref síncrono)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const submitLockRef = useRef(false)
  const [globalError, setGlobalError] = useState<string | null>(null)

  // Eventos abiertos y futuros (opcionales)
  const [eventosAbiertos, setEventosAbiertos] = useState<Evento[]>([])
  const [loadingEventos, setLoadingEventos] = useState(true)

  // Paso 1: Identidad + Campo Honeypot Anti-Bot (invisible para humanos)
  const [tipoDoc, setTipoDoc] = useState('V')
  const [numeroDoc, setNumeroDoc] = useState('')
  const [nombres, setNombres] = useState('')
  const [websiteHoneypot, setWebsiteHoneypot] = useState('')

  // Paso 2: Correo, Teléfono y Fecha de Nacimiento
  const [email, setEmail] = useState('')
  const [countryCode, setCountryCode] = useState('+58')
  const [phoneRaw, setPhoneRaw] = useState('')
  const [fechaNacimiento, setFechaNacimiento] = useState('')

  // Paso 3: Verificación OTP por Correo (Supabase Auth)
  const [otpSent, setOtpSent] = useState(false)
  const [emailVerified, setEmailVerified] = useState(false)
  const [verifiedEmailValue, setVerifiedEmailValue] = useState('')
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', ''])
  const [timer, setTimer] = useState(60)
  const [isSendingOtp, setIsSendingOtp] = useState(false)
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false)
  const otpInputRefs = useRef<(HTMLInputElement | null)[]>([])

  // Paso 4: Talla, Contraseña y Privacidad (inicia estrictamente en false)
  const [tallaFranela, setTallaFranela] = useState<
    'S' | 'M' | 'L' | 'XL' | 'XXL' | ''
  >('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [aceptaPrivacidad, setAceptaPrivacidad] = useState(false)
  const [modalPrivacidadOpen, setModalPrivacidadOpen] = useState(false)

  // Paso 5: Convocatoria Opcional (modalidades individuales directas)
  const [eventoSeleccionadoId, setEventoSeleccionadoId] = useState<string>('')
  const [modalidadSeleccionada, setModalidadSeleccionada] = useState<
    ModalidadEvento | ''
  >('')

  // Refs de foco
  const cedulaInputRef = useRef<HTMLInputElement | null>(null)
  const emailInputRef = useRef<HTMLInputElement | null>(null)

  // Cargar eventos abiertos y futuros (opcionales)
  useEffect(() => {
    async function loadEventos() {
      setLoadingEventos(true)
      const res = await obtenerEventosAbiertosRegistro()
      if (res.success && Array.isArray(res.eventos)) {
        setEventosAbiertos(res.eventos)
        if (res.eventos.length > 0) {
          const primero = res.eventos[0]
          const modIndiv = primero.modalidades_activas?.find(
            (m) => !m.startsWith('DUPLA_')
          )
          setEventoSeleccionadoId(primero.id)
          setModalidadSeleccionada(modIndiv || '')
        }
      }
      setLoadingEventos(false)
    }
    loadEventos()
  }, [])

  // Auto-scroll arriba y foco suave al cambiar de paso
  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
    const timeout = setTimeout(() => {
      if (step === 1) cedulaInputRef.current?.focus()
      if (step === 2) emailInputRef.current?.focus()
    }, 180)
    return () => clearTimeout(timeout)
  }, [step])

  // Si cambia el correo después de verificarlo, resetear verificación
  useEffect(() => {
    const clean = email.trim().toLowerCase()
    if (emailVerified && clean !== verifiedEmailValue) {
      setEmailVerified(false)
      setOtpSent(false)
      setOtpDigits(['', '', '', '', '', ''])
    }
  }, [email, emailVerified, verifiedEmailValue])

  // Temporizador OTP
  useEffect(() => {
    let interval: NodeJS.Timeout
    if (otpSent && timer > 0) {
      interval = setInterval(() => setTimer((t) => t - 1), 1000)
    }
    return () => clearInterval(interval)
  }, [otpSent, timer])

  // Validaciones de contraseña
  const hasMinLength = password.length >= 8
  const hasUppercase = /[A-Z]/.test(password)
  const hasNumber = /[0-9]/.test(password)
  const hasSpecial = /[^A-Za-z0-9]/.test(password)
  const passwordsMatch = password === confirmPassword && password.length > 0
  const isPasswordReady =
    hasMinLength && hasUppercase && hasNumber && hasSpecial && passwordsMatch

  const goToStep = (next: WizardStep) => {
    setDirection(next > step ? 1 : -1)
    setGlobalError(null)
    setStep(next)
  }

  const handleBack = () => {
    setGlobalError(null)
    if (step > 1) {
      goToStep((step - 1) as WizardStep)
    } else {
      router.push('/login')
    }
  }

  // ============================================================================
  // HANDLERS OTP POR CORREO (SUPABASE AUTH)
  // ============================================================================
  const handleEnviarEmailOtp = async () => {
    // Honeypot anti-bot: detener silenciosamente sin despachar OTP
    if (websiteHoneypot.trim().length > 0) return

    const cleanEmail = email.trim().toLowerCase()
    if (!cleanEmail || !cleanEmail.includes('@')) {
      return toast.error('Ingresa un correo electrónico válido.')
    }

    setIsSendingOtp(true)
    setGlobalError(null)

    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: cleanEmail,
        options: {
          shouldCreateUser: true,
        },
      })

      if (error) {
        toast.error(error.message || 'No se pudo enviar el código al correo.')
        return
      }

      setOtpSent(true)
      setTimer(60)
      setOtpDigits(['', '', '', '', '', ''])
      toast.success('Código de 6 dígitos enviado a tu correo.')
      setTimeout(() => otpInputRefs.current[0]?.focus(), 120)
    } catch {
      toast.error('Error de conexión enviando el código por correo.')
    } finally {
      setIsSendingOtp(false)
    }
  }

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault()
    const pastedData = e.clipboardData
      .getData('text')
      .trim()
      .replace(/\D/g, '')
    if (!pastedData) return

    const digits = pastedData.slice(0, 6).split('')
    const newOtp = [...otpDigits]

    digits.forEach((digit, idx) => {
      if (idx < 6) newOtp[idx] = digit
    })

    setOtpDigits(newOtp)

    const targetIndex = Math.min(digits.length, 6) - 1
    if (targetIndex >= 0) {
      otpInputRefs.current[targetIndex]?.focus()
    }

    if (digits.length >= 6) {
      handleVerificarEmailOtp(digits.slice(0, 6).join(''))
    }
  }

  const handleOtpChange = (index: number, val: string) => {
    const clean = val.replace(/\D/g, '')

    if (!clean) {
      const newOtp = [...otpDigits]
      newOtp[index] = ''
      setOtpDigits(newOtp)
      return
    }

    if (clean.length > 1) {
      if (
        clean.length === 2 &&
        otpDigits[index] &&
        clean.includes(otpDigits[index])
      ) {
        const replacement =
          clean.replace(otpDigits[index], '').slice(-1) || clean.slice(-1)
        const newOtp = [...otpDigits]
        newOtp[index] = replacement
        setOtpDigits(newOtp)
        if (replacement && index < 5) {
          otpInputRefs.current[index + 1]?.focus()
        }
        return
      }

      const digits = clean.slice(0, 6).split('')
      const newOtp = [...otpDigits]

      if (digits.length >= 4 || index === 0) {
        digits.forEach((d, idx) => {
          if (idx < 6) newOtp[idx] = d
        })
      } else {
        digits.forEach((d, idx) => {
          if (index + idx < 6) newOtp[index + idx] = d
        })
      }

      setOtpDigits(newOtp)

      const targetIndex = Math.min(index + digits.length, 6) - 1
      if (targetIndex >= 0) {
        otpInputRefs.current[Math.min(targetIndex, 5)]?.focus()
      }

      const fullCode = newOtp.join('')
      if (fullCode.length === 6 && newOtp.every((d) => d !== '')) {
        handleVerificarEmailOtp(fullCode)
      }
      return
    }

    const digit = clean.slice(-1)
    const newOtp = [...otpDigits]
    newOtp[index] = digit
    setOtpDigits(newOtp)

    if (digit && index < 5) {
      otpInputRefs.current[index + 1]?.focus()
    }

    if (digit && index === 5 && newOtp.every((d) => d !== '')) {
      handleVerificarEmailOtp(newOtp.join(''))
    }
  }

  const handleOtpKeyDown = (
    index: number,
    e: React.KeyboardEvent<HTMLInputElement>
  ) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus()
    }
  }

  const handleVerificarEmailOtp = async (codigoCompleto?: string) => {
    const code = codigoCompleto || otpDigits.join('')
    if (code.length !== 6) {
      return toast.error('Ingresa el código de 6 dígitos.')
    }

    const cleanEmail = email.trim().toLowerCase()
    setIsVerifyingOtp(true)
    setGlobalError(null)

    try {
      let { error } = await supabase.auth.verifyOtp({
        email: cleanEmail,
        token: code,
        type: 'email',
      })

      if (error) {
        const retrySignup = await supabase.auth.verifyOtp({
          email: cleanEmail,
          token: code,
          type: 'signup',
        })
        error = retrySignup.error
      }

      if (error) {
        toast.error('Código incorrecto o expirado. Intenta nuevamente.')
        return
      }

      setEmailVerified(true)
      setVerifiedEmailValue(cleanEmail)
      toast.success('¡Correo electrónico verificado!')
    } catch {
      toast.error('Error validando el código de correo.')
    } finally {
      setIsVerifyingOtp(false)
    }
  }

  // ============================================================================
  // AVANCE ENTRE PASOS
  // ============================================================================
  const handleStep1Continue = (e: React.FormEvent) => {
    e.preventDefault()
    setGlobalError(null)
    if (numeroDoc.trim().length < 6) {
      return toast.error('Ingresa una cédula válida de al menos 6 dígitos.')
    }
    if (nombres.trim().length < 3) {
      return toast.error('Ingresa tus nombres y apellidos completos.')
    }
    goToStep(2)
  }

  const handleStep2Continue = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submitLockRef.current || isSubmitting) return
    setGlobalError(null)

    if (!email.trim() || !email.includes('@')) {
      return toast.error('Ingresa un correo electrónico válido.')
    }
    if (phoneRaw.replace(/\D/g, '').length < 7) {
      return toast.error('Ingresa un número telefónico válido.')
    }
    if (!fechaNacimiento) {
      return toast.error('Selecciona tu fecha de nacimiento.')
    }

    submitLockRef.current = true
    setIsSubmitting(true)
    const fullCedula = `${tipoDoc}${numeroDoc.trim()}`

    try {
      const check = await evaluarDisponibilidadRegistro({
        cedula: fullCedula,
        email: email.trim(),
        website: websiteHoneypot,
      })

      if (!check.success) {
        setGlobalError(check.error || 'No se puede continuar con el registro.')
        toast.error(check.error || 'Cédula o correo ya registrados.')
        return
      }

      goToStep(3)
    } catch {
      setGlobalError('Error de conexión verificando disponibilidad.')
    } finally {
      setIsSubmitting(false)
      submitLockRef.current = false
    }
  }

  const handleStep3Continue = (e: React.FormEvent) => {
    e.preventDefault()
    setGlobalError(null)
    if (!emailVerified) {
      return toast.error(
        'Debes verificar tu correo electrónico con el código de 6 dígitos.'
      )
    }
    goToStep(4)
  }

  const handleStep4Continue = (e: React.FormEvent) => {
    e.preventDefault()
    setGlobalError(null)
    if (!tallaFranela) {
      return toast.error('Selecciona tu talla de franela.')
    }
    if (!isPasswordReady) {
      return toast.error('Tu contraseña debe cumplir todos los requisitos.')
    }
    if (!aceptaPrivacidad) {
      return toast.error(
        'Debes aceptar las Políticas de Privacidad para continuar.'
      )
    }
    goToStep(5)
  }

  // Registro Final en Supabase (con o sin inscripción opcional individual)
  const ejecutarRegistroFinal = async (conEventoOpcional: boolean) => {
    if (submitLockRef.current || isSubmitting) return
    setGlobalError(null)

    if (!emailVerified) {
      toast.error('Tu correo electrónico debe estar verificado.')
      goToStep(3)
      return
    }

    if (!aceptaPrivacidad) {
      toast.error('Debes aceptar las Políticas de Privacidad.')
      goToStep(4)
      return
    }

    if (conEventoOpcional && (!eventoSeleccionadoId || !modalidadSeleccionada)) {
      toast.error('Selecciona un evento y una modalidad individual.')
      return
    }

    submitLockRef.current = true
    setIsSubmitting(true)

    const fullCedula = `${tipoDoc}${numeroDoc.trim()}`
    const fullPhone = `${countryCode}${phoneRaw.replace(/\D/g, '')}`

    try {
      const res = await registrarAtletaAutonomo({
        cedula: fullCedula,
        nombres: nombres.trim(),
        email: email.trim().toLowerCase(),
        telefono: fullPhone,
        tallaFranela,
        fechaNacimiento,
        password,
        aceptoTerminos: true,
        website: websiteHoneypot,
        eventoId: conEventoOpcional ? eventoSeleccionadoId : null,
        modalidad:
          conEventoOpcional && modalidadSeleccionada
            ? modalidadSeleccionada
            : null,
      })

      if (res.success) {
        toast.success(
          res.inscritoEnEvento
            ? '¡Cuenta creada e inscripción confirmada!'
            : '¡Cuenta oficial creada! Bienvenido a Hyrox Factory.',
          { duration: 3500 }
        )

        // Refrescar sesión con la contraseña recién configurada
        await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password,
        })

        router.push('/dashboard')
        router.refresh()
      } else {
        setGlobalError(res.error || 'No se pudo completar el registro.')
        toast.error(res.error || 'Error en el registro.')
        setIsSubmitting(false)
        submitLockRef.current = false
      }
    } catch {
      setGlobalError('Error de conexión al procesar tu registro.')
      toast.error('Error de red.')
      setIsSubmitting(false)
      submitLockRef.current = false
    }
  }

  const eventoActivoObj =
    eventosAbiertos.find((ev) => ev.id === eventoSeleccionadoId) || null

  // En el registro inicial solo se inscriben directamente modalidades individuales;
  // las duplas requieren invitación interna a un compañero registrado desde /dashboard/competicion.
  const modalidadesIndividualesEvento = eventoActivoObj
    ? MODALIDADES_EVENTO.filter(
        (m) =>
          m.tipo === 'individual' &&
          eventoActivoObj.modalidades_activas.includes(m.code)
      )
    : []

  const tieneModalidadesDuplaEvento = eventoActivoObj
    ? eventoActivoObj.modalidades_activas.some((m) => m.startsWith('DUPLA_'))
    : false

  const currentEditorial = STEP_EDITORIAL[step]
  const progressPercent = (step / 5) * 100

  const slideVariants = {
    enter: (dir: number) => ({ x: dir > 0 ? 24 : -24, opacity: 0 }),
    center: { x: 0, opacity: 1 },
    exit: (dir: number) => ({ x: dir > 0 ? -24 : 24, opacity: 0 }),
  }

  return (
    <main className="min-h-[100dvh] bg-[#080808] text-white flex flex-col justify-start selection:bg-[#02D7E5] selection:text-[#080808]">
      {/* Columna Editorial Centrada */}
      <div className="w-full max-w-lg mx-auto min-h-[100dvh] flex flex-col bg-white text-[#080808] md:border-x md:border-white/15">
        {/* =====================================================================
            BLOQUE SUPERIOR: HERO EDITORIAL EN NEGRO PURO (#080808) + FOTO
        ===================================================================== */}
        <header className="relative bg-[#080808] text-white overflow-hidden shrink-0">
          <div
            className="absolute inset-0 bg-cover bg-center opacity-35 pointer-events-none"
            style={{ backgroundImage: `url('/images/admin-bg.png')` }}
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#080808]/65 via-[#080808]/75 to-[#080808] pointer-events-none" />

          <div className="relative z-10 px-5 sm:px-7 pt-4 pb-6 space-y-5">
            {/* Barra de Navegación Superior */}
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleBack}
                className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-white hover:text-[#02D7E5] transition-colors cursor-pointer py-1"
              >
                <ArrowLeft className="w-4 h-4 text-[#02D7E5]" />
                <span>{step === 1 ? 'Login' : 'Volver'}</span>
              </button>

              <Link
                href="/"
                className="font-display text-lg font-black uppercase tracking-wider text-white"
              >
                HYROX <span className="text-[#02D7E5]">FACTORY</span>
              </Link>

              <span className="text-[11px] font-bold uppercase tracking-widest text-[#02D7E5]">
                (Paso {currentEditorial.code})
              </span>
            </div>

            {/* Titular Editorial de Alto Impacto en Dos Tonos */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-neutral-400">
                  (Registro Oficial) • {currentEditorial.label}
                </span>

                {emailVerified && step >= 3 && (
                  <span className="px-2 py-0.5 bg-[#02D7E5] text-[#080808] text-[10px] font-extrabold uppercase tracking-wider">
                    EMAIL VERIFICADO
                  </span>
                )}
              </div>

              <h1 className="font-display text-[44px] sm:text-[54px] font-black uppercase leading-[0.92] tracking-tight text-white">
                {currentEditorial.headlineTop}{' '}
                <span className="text-[#02D7E5] block">
                  {currentEditorial.headlineAccent}
                </span>
              </h1>

              <p className="text-xs sm:text-sm text-neutral-300 leading-relaxed max-w-sm pt-0.5">
                {currentEditorial.helper}
              </p>
            </div>
          </div>

          {/* Barra de Progreso Editorial Ultra-Fina Sólida */}
          <div className="relative z-10 w-full h-1 bg-white/15">
            <motion.div
              className="h-full bg-[#02D7E5]"
              initial={false}
              animate={{ width: `${progressPercent}%` }}
              transition={{ duration: 0.3, ease: 'easeOut' }}
            />
          </div>
        </header>

        {/* =====================================================================
            BLOQUE CENTRAL: FORMULARIO MINIMALISTA EN BLANCO PURO (#FFFFFF)
        ===================================================================== */}
        <section className="flex-1 bg-white text-[#080808] px-5 sm:px-7 py-7 flex flex-col justify-between">
          <div>
            {globalError && (
              <div className="mb-6 px-4 py-3.5 bg-[#080808] text-white border-l-4 border-red-500 flex items-start gap-3">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <p className="text-xs font-medium leading-relaxed">
                  {globalError}
                </p>
              </div>
            )}

            <AnimatePresence mode="wait" custom={direction}>
              {/* =============================================================
                  PASO 01: IDENTIDAD (CÉDULA + NOMBRES)
              ============================================================= */}
              {step === 1 && (
                <motion.form
                  key="step-1"
                  custom={direction}
                  variants={slideVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={{ duration: 0.2 }}
                  onSubmit={handleStep1Continue}
                  className="space-y-6"
                >
                  {/* Campo Honeypot anti-bot (oculto para humanos) */}
                  <input
                    type="text"
                    name="website"
                    value={websiteHoneypot}
                    onChange={(e) => setWebsiteHoneypot(e.target.value)}
                    aria-hidden="true"
                    tabIndex={-1}
                    autoComplete="off"
                    className="hidden"
                  />

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="registro-cedula"
                        className="text-xs font-extrabold uppercase tracking-widest text-[#080808]"
                      >
                        Documento de Identidad
                      </label>
                      <span className="text-[11px] font-semibold text-neutral-500">
                        (Solo números)
                      </span>
                    </div>

                    <div className="flex gap-2">
                      <select
                        value={tipoDoc}
                        onChange={(e) => setTipoDoc(e.target.value)}
                        aria-label="Tipo de documento"
                        className="h-14 px-3.5 bg-neutral-100 border-b-2 border-[#080808] text-base font-extrabold text-[#080808] focus:outline-none focus:border-[#02D7E5] cursor-pointer"
                      >
                        <option value="V">V</option>
                        <option value="E">E</option>
                        <option value="J">J</option>
                        <option value="P">P</option>
                      </select>

                      <input
                        id="registro-cedula"
                        ref={cedulaInputRef}
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        required
                        placeholder="Ej. 24123456"
                        value={numeroDoc}
                        onChange={(e) =>
                          setNumeroDoc(
                            e.target.value.replace(/\D/g, '').slice(0, 9)
                          )
                        }
                        className="flex-1 h-14 px-4 bg-neutral-100 border-b-2 border-[#080808] text-base font-semibold text-[#080808] placeholder-neutral-400 focus:outline-none focus:bg-white focus:border-[#02D7E5] transition-colors"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label
                      htmlFor="registro-nombres"
                      className="text-xs font-extrabold uppercase tracking-widest text-[#080808] block"
                    >
                      Nombre y Apellido
                    </label>
                    <input
                      id="registro-nombres"
                      type="text"
                      autoComplete="name"
                      required
                      placeholder="Ej. Roberto Gómez"
                      value={nombres}
                      onChange={(e) => setNombres(e.target.value)}
                      className="w-full h-14 px-4 bg-neutral-100 border-b-2 border-[#080808] text-base font-semibold text-[#080808] placeholder-neutral-400 focus:outline-none focus:bg-white focus:border-[#02D7E5] transition-colors"
                    />
                  </div>

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={
                        numeroDoc.trim().length < 6 || nombres.trim().length < 3
                      }
                      className="w-full h-14 bg-[#080808] hover:bg-neutral-900 text-white font-display text-xl font-extrabold uppercase tracking-wider flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-35"
                    >
                      <span>Continuar</span>
                      <ArrowRight className="w-5 h-5 text-[#02D7E5]" />
                    </button>
                  </div>
                </motion.form>
              )}

              {/* =============================================================
                  PASO 02: PERFIL DE ATLETA (EMAIL + TELÉFONO + NACIMIENTO)
              ============================================================= */}
              {step === 2 && (
                <motion.form
                  key="step-2"
                  custom={direction}
                  variants={slideVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={{ duration: 0.2 }}
                  onSubmit={handleStep2Continue}
                  className="space-y-5"
                >
                  <div className="space-y-2">
                    <label
                      htmlFor="registro-email"
                      className="text-xs font-extrabold uppercase tracking-widest text-[#080808] block"
                    >
                      Correo Electrónico
                    </label>
                    <input
                      id="registro-email"
                      ref={emailInputRef}
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      required
                      placeholder="atleta@correo.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full h-14 px-4 bg-neutral-100 border-b-2 border-[#080808] text-base font-semibold text-[#080808] placeholder-neutral-400 focus:outline-none focus:bg-white focus:border-[#02D7E5] transition-colors"
                    />
                  </div>

                  <div className="space-y-2">
                    <label
                      htmlFor="registro-telefono"
                      className="text-xs font-extrabold uppercase tracking-widest text-[#080808] block"
                    >
                      Teléfono de Contacto
                    </label>
                    <div className="flex gap-2">
                      <select
                        value={countryCode}
                        onChange={(e) => setCountryCode(e.target.value)}
                        aria-label="Código de país"
                        className="h-14 px-3 bg-neutral-100 border-b-2 border-[#080808] text-base font-extrabold text-[#080808] focus:outline-none focus:border-[#02D7E5] cursor-pointer"
                      >
                        <option value="+58">+58</option>
                        <option value="+1">+1</option>
                        <option value="+34">+34</option>
                        <option value="+57">+57</option>
                        <option value="+56">+56</option>
                      </select>

                      <input
                        id="registro-telefono"
                        type="tel"
                        inputMode="numeric"
                        autoComplete="tel-national"
                        required
                        placeholder="4121234567"
                        value={phoneRaw}
                        onChange={(e) =>
                          setPhoneRaw(
                            e.target.value.replace(/\D/g, '').slice(0, 10)
                          )
                        }
                        className="flex-1 h-14 px-4 bg-neutral-100 border-b-2 border-[#080808] text-base font-semibold text-[#080808] placeholder-neutral-400 focus:outline-none focus:bg-white focus:border-[#02D7E5] transition-colors"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label
                      htmlFor="registro-nacimiento"
                      className="text-xs font-extrabold uppercase tracking-widest text-[#080808] block"
                    >
                      Fecha de Nacimiento
                    </label>
                    <input
                      id="registro-nacimiento"
                      type="date"
                      required
                      value={fechaNacimiento}
                      onChange={(e) => setFechaNacimiento(e.target.value)}
                      className="block w-full max-w-full min-w-0 box-border h-14 px-4 bg-neutral-100 border-b-2 border-[#080808] text-base font-semibold text-[#080808] focus:outline-none focus:bg-white focus:border-[#02D7E5] appearance-none [-webkit-appearance:none] transition-colors"
                    />
                  </div>

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={
                        isSubmitting ||
                        !email.trim() ||
                        !email.includes('@') ||
                        phoneRaw.length < 7 ||
                        !fechaNacimiento
                      }
                      className="w-full h-14 bg-[#080808] hover:bg-neutral-900 text-white font-display text-xl font-extrabold uppercase tracking-wider flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-35"
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 className="w-5 h-5 animate-spin text-[#02D7E5]" />
                          <span>Verificando...</span>
                        </>
                      ) : (
                        <>
                          <span>Continuar</span>
                          <ArrowRight className="w-5 h-5 text-[#02D7E5]" />
                        </>
                      )}
                    </button>
                  </div>
                </motion.form>
              )}

              {/* =============================================================
                  PASO 03: VERIFICACIÓN DE CORREO POR OTP (SUPABASE AUTH)
              ============================================================= */}
              {step === 3 && (
                <motion.form
                  key="step-3"
                  custom={direction}
                  variants={slideVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={{ duration: 0.2 }}
                  onSubmit={handleStep3Continue}
                  className="space-y-6"
                >
                  {/* Correo destino */}
                  <div className="p-4 bg-neutral-100 border-l-4 border-[#080808] flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <span className="text-[10px] font-extrabold uppercase tracking-widest text-neutral-500 block">
                        (Correo a verificar)
                      </span>
                      <p className="text-base font-bold text-[#080808] truncate">
                        {email.trim().toLowerCase()}
                      </p>
                    </div>

                    {!emailVerified && (
                      <button
                        type="button"
                        onClick={() => goToStep(2)}
                        className="text-xs font-extrabold uppercase tracking-wider text-[#080808] underline underline-offset-4 hover:text-[#02A8B3] shrink-0 cursor-pointer"
                      >
                        Editar
                      </button>
                    )}
                  </div>

                  {/* Estado A: Aún no se ha enviado el código */}
                  {!emailVerified && !otpSent && (
                    <button
                      type="button"
                      onClick={handleEnviarEmailOtp}
                      disabled={isSendingOtp}
                      className="w-full h-14 bg-[#02D7E5] hover:bg-[#02D7E5]/90 text-[#080808] font-display text-xl font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-40"
                    >
                      {isSendingOtp ? (
                        <>
                          <Loader2 className="w-5 h-5 animate-spin text-[#080808]" />
                          <span>Enviando código...</span>
                        </>
                      ) : (
                        <>
                          <Mail className="w-5 h-5 text-[#080808]" />
                          <span>Enviar Código al Correo</span>
                        </>
                      )}
                    </button>
                  )}

                  {/* Estado B: Ingresar 6 dígitos */}
                  {!emailVerified && otpSent && (
                    <div className="space-y-5 pt-2 border-t border-black/15">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold uppercase tracking-widest text-[#080808]">
                          Código de 6 dígitos
                        </span>
                        <span className="text-[11px] font-semibold text-neutral-500">
                          Revisa bandeja o spam
                        </span>
                      </div>

                      <div className="grid grid-cols-6 gap-2">
                        {otpDigits.map((digit, i) => (
                          <input
                            key={i}
                            ref={(el) => {
                              otpInputRefs.current[i] = el
                            }}
                            type="text"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            maxLength={6}
                            value={digit}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) => handleOtpChange(i, e.target.value)}
                            onKeyDown={(e) => handleOtpKeyDown(i, e)}
                            onPaste={handleOtpPaste}
                            className={`w-full h-14 text-center text-lg font-extrabold border-b-2 transition-colors focus:outline-none ${
                              digit
                                ? 'bg-[#080808] text-[#02D7E5] border-[#02D7E5]'
                                : 'bg-neutral-100 text-[#080808] border-[#080808] focus:border-[#02D7E5] focus:bg-white'
                            }`}
                          />
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleVerificarEmailOtp()}
                        disabled={
                          isVerifyingOtp || otpDigits.join('').length !== 6
                        }
                        className="w-full h-14 bg-[#080808] hover:bg-neutral-900 text-white font-display text-xl font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-35"
                      >
                        {isVerifyingOtp ? (
                          <>
                            <Loader2 className="w-5 h-5 animate-spin text-[#02D7E5]" />
                            <span>Verificando...</span>
                          </>
                        ) : (
                          <span>Validar Código</span>
                        )}
                      </button>

                      <div className="flex items-center justify-between text-xs pt-1">
                        <span className="text-neutral-500 font-medium">
                          {timer > 0
                            ? `Reenviar disponible en ${timer}s`
                            : '¿No llegó el correo?'}
                        </span>
                        {timer === 0 && (
                          <button
                            type="button"
                            onClick={handleEnviarEmailOtp}
                            disabled={isSendingOtp}
                            className="inline-flex items-center gap-1.5 font-extrabold uppercase tracking-wider text-[#080808] underline underline-offset-4 hover:text-[#02A8B3] cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Reenviar</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Estado C: Email Verificado */}
                  {emailVerified && (
                    <div className="space-y-5 pt-2 border-t border-black/15">
                      <div className="p-4 bg-[#080808] text-white flex items-center justify-between gap-3">
                        <div className="space-y-0.5 min-w-0">
                          <span className="text-[11px] font-bold uppercase tracking-widest text-[#02D7E5] block">
                            (Email Verificado)
                          </span>
                          <p className="text-sm font-bold text-white truncate">
                            {verifiedEmailValue} confirmado
                          </p>
                        </div>
                        <div className="w-8 h-8 bg-[#02D7E5] text-[#080808] flex items-center justify-center shrink-0">
                          <Check className="w-5 h-5 stroke-[3]" />
                        </div>
                      </div>

                      <button
                        type="submit"
                        className="w-full h-14 bg-[#02D7E5] hover:bg-[#02D7E5]/90 text-[#080808] font-display text-xl font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        <span>Continuar</span>
                        <ArrowRight className="w-5 h-5 text-[#080808]" />
                      </button>
                    </div>
                  )}
                </motion.form>
              )}

              {/* =============================================================
                  PASO 04: TALLA, CONTRASEÑA Y PRIVACIDAD (CHECKBOX FALSE)
              ============================================================= */}
              {step === 4 && (
                <motion.form
                  key="step-4"
                  custom={direction}
                  variants={slideVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={{ duration: 0.2 }}
                  onSubmit={handleStep4Continue}
                  className="space-y-6"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold uppercase tracking-widest text-[#080808]">
                        Talla de Franela
                      </span>
                      {tallaFranela && (
                        <span className="text-xs font-extrabold uppercase tracking-wider text-[#02A8B3]">
                          ({tallaFranela})
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-5 gap-2">
                      {(['S', 'M', 'L', 'XL', 'XXL'] as const).map((t) => {
                        const active = tallaFranela === t
                        return (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setTallaFranela(t)}
                            className={`h-13 font-display text-xl font-black uppercase border-2 transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#080808] text-[#02D7E5] border-[#080808]'
                                : 'bg-white text-[#080808] border-black/20 hover:border-[#080808]'
                            }`}
                          >
                            {t}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div className="space-y-4 pt-2 border-t border-black/15">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="registro-password"
                        className="text-xs font-extrabold uppercase tracking-widest text-[#080808] block"
                      >
                        Contraseña
                      </label>
                      <div className="relative">
                        <input
                          id="registro-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          required
                          placeholder="Mínimo 8 caracteres"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="w-full h-13 pl-4 pr-12 bg-neutral-100 border-b-2 border-[#080808] text-base font-semibold text-[#080808] placeholder-neutral-400 focus:outline-none focus:bg-white focus:border-[#02D7E5]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label="Ver u ocultar contraseña"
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
                        htmlFor="registro-password-confirm"
                        className="text-xs font-extrabold uppercase tracking-widest text-[#080808] block"
                      >
                        Confirmar Contraseña
                      </label>
                      <div className="relative">
                        <input
                          id="registro-password-confirm"
                          type={showConfirmPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          required
                          placeholder="Repite tu contraseña"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          className="w-full h-13 pl-4 pr-12 bg-neutral-100 border-b-2 border-[#080808] text-base font-semibold text-[#080808] placeholder-neutral-400 focus:outline-none focus:bg-white focus:border-[#02D7E5]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword((v) => !v)}
                          aria-label="Ver u ocultar confirmación"
                          className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-neutral-600 hover:text-[#080808] cursor-pointer"
                        >
                          {showConfirmPassword ? (
                            <EyeOff className="w-5 h-5" />
                          ) : (
                            <Eye className="w-5 h-5" />
                          )}
                        </button>
                      </div>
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
                          className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold uppercase tracking-wider transition-colors ${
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
                  </div>

                  {/* Checkbox Explícito de Políticas de Privacidad */}
                  <div className="pt-3 border-t border-black/15 space-y-2.5">
                    <label className="flex items-start gap-3 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={aceptaPrivacidad}
                        onChange={(e) => setAceptaPrivacidad(e.target.checked)}
                        className="mt-0.5 w-5 h-5 accent-[#080808] cursor-pointer shrink-0"
                      />
                      <span className="text-xs text-neutral-700 leading-relaxed">
                        He leído y acepto las{' '}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault()
                            setModalPrivacidadOpen(true)
                          }}
                          className="font-extrabold text-[#080808] underline decoration-[#02D7E5] decoration-2 underline-offset-4 hover:text-[#02A8B3] cursor-pointer"
                        >
                          Políticas de Privacidad
                        </button>{' '}
                        sobre la visibilidad pública de mi nombre, categoría y
                        tiempos oficiales en leaderboards y perfiles deportivos.
                      </span>
                    </label>

                    <div className="pl-8">
                      <Link
                        href="/privacidad"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-neutral-500 hover:text-[#080808]"
                      >
                        <span>Ver documento completo en /privacidad</span>
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={
                      !tallaFranela || !isPasswordReady || !aceptaPrivacidad
                    }
                    className="w-full h-14 bg-[#080808] hover:bg-neutral-900 text-white font-display text-xl font-extrabold uppercase tracking-wider flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-35"
                  >
                    <span>Continuar</span>
                    <ArrowRight className="w-5 h-5 text-[#02D7E5]" />
                  </button>
                </motion.form>
              )}

              {/* =============================================================
                  PASO 05: CONVOCATORIA OPCIONAL (SOLO EVENTOS FUTUROS ABIERTOS)
              ============================================================= */}
              {step === 5 && (
                <motion.div
                  key="step-5"
                  custom={direction}
                  variants={slideVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={{ duration: 0.2 }}
                  className="space-y-6"
                >
                  {loadingEventos ? (
                    <div className="py-10 flex flex-col items-center justify-center gap-3 text-neutral-500">
                      <Loader2 className="w-6 h-6 animate-spin text-[#080808]" />
                      <span className="text-xs font-bold uppercase tracking-widest">
                        Consultando convocatorias abiertas...
                      </span>
                    </div>
                  ) : eventosAbiertos.length === 0 ? (
                    <div className="space-y-6">
                      <div className="p-5 bg-[#080808] text-white space-y-2">
                        <span className="text-[11px] font-bold uppercase tracking-widest text-[#02D7E5] block">
                          (Cuenta Lista en Cero)
                        </span>
                        <h2 className="font-display text-3xl font-black uppercase leading-none text-white">
                          SIN CONVOCATORIAS ABIERTAS HOY
                        </h2>
                        <p className="text-xs text-neutral-300 leading-relaxed pt-1">
                          Tu cuenta oficial quedará activa de inmediato. Cuando
                          se habiliten próximos Tests o Simulacros, podrás
                          inscribirte en un clic desde tu panel de atleta.
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => ejecutarRegistroFinal(false)}
                        disabled={isSubmitting}
                        className="w-full h-14 bg-[#02D7E5] hover:bg-[#02D7E5]/90 text-[#080808] font-display text-xl font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-40"
                      >
                        {isSubmitting ? (
                          <>
                            <Loader2 className="w-5 h-5 animate-spin text-[#080808]" />
                            <span>Creando Cuenta...</span>
                          </>
                        ) : (
                          <>
                            <span>Crear Mi Cuenta Oficial</span>
                            <ArrowRight className="w-5 h-5 text-[#080808]" />
                          </>
                        )}
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-6">
                      <div className="space-y-2.5">
                        <span className="text-xs font-extrabold uppercase tracking-widest text-[#080808] block">
                          (Opcional) Inscríbete en un evento abierto
                        </span>

                        <div className="divide-y divide-black/15 border-y border-black/15">
                          {eventosAbiertos.map((ev) => {
                            const selected = ev.id === eventoSeleccionadoId
                            return (
                              <button
                                key={ev.id}
                                type="button"
                                onClick={() => {
                                  setEventoSeleccionadoId(ev.id)
                                  const modIndiv = ev.modalidades_activas?.find(
                                    (m) => !m.startsWith('DUPLA_')
                                  )
                                  setModalidadSeleccionada(modIndiv || '')
                                }}
                                className={`w-full text-left py-4 px-3 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                                  selected
                                    ? 'bg-[#080808] text-white'
                                    : 'bg-white text-[#080808] hover:bg-neutral-100'
                                }`}
                              >
                                <div className="space-y-1 min-w-0">
                                  <span
                                    className={`text-[10px] font-extrabold uppercase tracking-widest block ${
                                      selected
                                        ? 'text-[#02D7E5]'
                                        : 'text-neutral-500'
                                    }`}
                                  >
                                    (
                                    {ev.tipo === 'TEST'
                                      ? 'Test Oficial'
                                      : 'Simulacro Oficial'}
                                    )
                                  </span>
                                  <h3 className="font-display text-2xl font-bold uppercase leading-none truncate">
                                    {ev.nombre}
                                  </h3>
                                  <p
                                    className={`text-xs flex items-center gap-1.5 pt-0.5 ${
                                      selected
                                        ? 'text-neutral-300'
                                        : 'text-neutral-500'
                                    }`}
                                  >
                                    <Calendar className="w-3.5 h-3.5 text-[#02D7E5] shrink-0" />
                                    <span>
                                      {formatFechaEvento12h(ev.fecha_evento)}
                                    </span>
                                  </p>
                                </div>

                                <div
                                  className={`w-6 h-6 border-2 flex items-center justify-center shrink-0 ${
                                    selected
                                      ? 'bg-[#02D7E5] border-[#02D7E5] text-[#080808]'
                                      : 'border-black/30'
                                  }`}
                                >
                                  {selected && (
                                    <Check className="w-4 h-4 stroke-[3]" />
                                  )}
                                </div>
                              </button>
                            )
                          })}
                        </div>
                      </div>

                      {eventoActivoObj &&
                        modalidadesIndividualesEvento.length > 0 && (
                          <div className="space-y-2.5">
                            <span className="text-xs font-extrabold uppercase tracking-widest text-[#080808] block">
                              Modalidad Individual Directa
                            </span>

                            <div className="grid grid-cols-1 gap-2">
                              {modalidadesIndividualesEvento.map((mod) => {
                                const active = modalidadSeleccionada === mod.code
                                return (
                                  <button
                                    key={mod.code}
                                    type="button"
                                    onClick={() =>
                                      setModalidadSeleccionada(mod.code)
                                    }
                                    className={`h-12 px-4 border-2 flex items-center justify-between transition-colors cursor-pointer ${
                                      active
                                        ? 'bg-[#080808] text-white border-[#080808]'
                                        : 'bg-white text-[#080808] border-black/15 hover:border-[#080808]'
                                    }`}
                                  >
                                    <span className="text-sm font-bold">
                                      {mod.label}
                                    </span>
                                    <span
                                      className={`text-[10px] font-extrabold uppercase tracking-widest ${
                                        active
                                          ? 'text-[#02D7E5]'
                                          : 'text-neutral-400'
                                      }`}
                                    >
                                      Individual
                                    </span>
                                  </button>
                                )
                              })}
                            </div>
                          </div>
                        )}

                      {tieneModalidadesDuplaEvento && (
                        <p className="text-xs text-neutral-600 border-l-2 border-[#02D7E5] pl-3 leading-relaxed">
                          <strong className="text-[#080808]">
                            ¿Compites en Dupla?
                          </strong>{' '}
                          Crea tu cuenta ahora omitiendo este paso y envía la
                          invitación oficial a tu compañero desde tu panel.
                        </p>
                      )}

                      <div className="space-y-3 pt-2">
                        {modalidadesIndividualesEvento.length > 0 && (
                          <button
                            type="button"
                            onClick={() => ejecutarRegistroFinal(true)}
                            disabled={
                              isSubmitting ||
                              !eventoSeleccionadoId ||
                              !modalidadSeleccionada
                            }
                            className="w-full h-14 bg-[#02D7E5] hover:bg-[#02D7E5]/90 text-[#080808] font-display text-xl font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-40"
                          >
                            {isSubmitting ? (
                              <>
                                <Loader2 className="w-5 h-5 animate-spin text-[#080808]" />
                                <span>Procesando...</span>
                              </>
                            ) : (
                              <>
                                <span>Crear Cuenta e Inscribirme</span>
                                <ArrowRight className="w-5 h-5 text-[#080808]" />
                              </>
                            )}
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => ejecutarRegistroFinal(false)}
                          disabled={isSubmitting}
                          className="w-full h-12 border-2 border-[#080808] bg-white hover:bg-neutral-100 text-[#080808] text-xs font-extrabold uppercase tracking-widest transition-colors cursor-pointer disabled:opacity-40"
                        >
                          Omitir evento y entrar directo a mi panel
                        </button>
                      </div>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <footer className="mt-10 pt-5 border-t border-black/15 flex items-center justify-between gap-3 text-xs">
            <Link
              href="/login"
              className="font-semibold text-neutral-600 hover:text-[#080808]"
            >
              ¿Ya tienes cuenta?{' '}
              <span className="font-extrabold text-[#080808] underline decoration-[#02D7E5] decoration-2 underline-offset-4">
                Inicia sesión
              </span>
            </Link>

            <Link
              href="/privacidad"
              className="font-bold uppercase tracking-wider text-neutral-500 hover:text-[#080808]"
            >
              Privacidad
            </Link>
          </footer>
        </section>
      </div>

      {/* Modal Lateral Derecho Reutilizable de Políticas de Privacidad */}
      <ModalPrivacidadDerecho
        isOpen={modalPrivacidadOpen}
        onClose={() => setModalPrivacidadOpen(false)}
        onAceptar={() => setAceptaPrivacidad(true)}
      />
    </main>
  )
}
