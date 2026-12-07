'use client'

import { useState, useRef } from 'react'
import { useRouter } from 'next/navigation'
import toast from 'react-hot-toast'
import {
  Users,
  Search,
  Timer,
  Zap,
  Shirt,
  ShieldCheck,
  AlertCircle,
  Phone,
  Mail,
  UserPlus,
  ChevronRight,
  Loader2,
} from 'lucide-react'
import ModalLateralDerecho from '@/components/admin/ModalLateralDerecho'
import { SexoAtleta } from '@/src/types'
import { crearAtletaManualAdminAction } from './actions'

export interface MarcaTestAtleta {
  etiqueta: string
  tiempoMs: number
  tiempoFormato: string
}

export interface AtletaDirectorioItem {
  id: string
  dorsal?: string | null
  nombres: string
  cedula: string
  telefono: string | null
  email: string
  talla_franela: string | null
  marcasTests: MarcaTestAtleta[]
  promedioFormato: string
  prFormato: string
}

interface Props {
  atletas: AtletaDirectorioItem[]
}

const TALLAS_FRANELA = ['XS', 'S', 'M', 'L', 'XL', 'XXL']

export default function AtletasDirectorioClient({ atletas }: Props) {
  const router = useRouter()
  const [busqueda, setBusqueda] = useState('')

  // Estado del Drawer lateral "Nuevo Atleta"
  const [drawerNuevoOpen, setDrawerNuevoOpen] = useState(false)
  const [nombres, setNombres] = useState('')
  const [sexoNuevo, setSexoNuevo] = useState<SexoAtleta | ''>('')
  const [email, setEmail] = useState('')
  const [cedula, setCedula] = useState('')
  const [telefono, setTelefono] = useState('')
  const [tallaFranela, setTallaFranela] = useState('M')
  const [password, setPassword] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const submitLockRef = useRef(false)

  const resetFormNuevo = () => {
    setNombres('')
    setSexoNuevo('')
    setEmail('')
    setCedula('')
    setTelefono('')
    setTallaFranela('M')
    setPassword('')
  }

  const handleCrearAtleta = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submitLockRef.current || isSubmitting) return

    if (!sexoNuevo) {
      toast.error('Selecciona el sexo / categoría competitiva del atleta.')
      return
    }

    submitLockRef.current = true
    setIsSubmitting(true)
    const toastId = toast.loading('Registrando nuevo atleta...')

    try {
      const res = await crearAtletaManualAdminAction({
        nombres,
        sexo: sexoNuevo,
        email,
        cedula,
        telefono: telefono || null,
        tallaFranela: tallaFranela || null,
        password: password || null,
      })

      if (res.success && res.atletaId) {
        toast.success('¡Atleta registrado correctamente!', { id: toastId })
        setDrawerNuevoOpen(false)
        resetFormNuevo()
        router.refresh()
      } else {
        toast.error(res.error || 'No se pudo registrar el atleta.', {
          id: toastId,
        })
      }
    } catch {
      toast.error('Error de conexión al registrar el atleta.', { id: toastId })
    } finally {
      setIsSubmitting(false)
      submitLockRef.current = false
    }
  }

  const atletasFiltrados = atletas.filter((a) => {
    const q = busqueda.toLowerCase().trim()
    if (!q) return true
    const qSinHash = q.replace(/^#/, '')
    const qCleanNum = qSinHash.replace(/^0+/, '')
    const dorsalClean = a.dorsal ? a.dorsal.replace(/^0+/, '') : ''

    const matchDorsal = !!(
      a.dorsal &&
      (a.dorsal.toLowerCase().includes(q) ||
        `#${a.dorsal.toLowerCase()}`.includes(q) ||
        (qCleanNum &&
          (dorsalClean === qCleanNum || dorsalClean.includes(qCleanNum))))
    )

    return (
      a.nombres.toLowerCase().includes(q) ||
      a.cedula.toLowerCase().includes(q) ||
      a.email.toLowerCase().includes(q) ||
      matchDorsal
    )
  })

  return (
    <div className="space-y-4">
      {/* Buscador + Botón Nuevo Atleta */}
      <div className="p-4 rounded-3xl bg-zinc-950/70 backdrop-blur-xl border border-white/10 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
          <input
            type="text"
            placeholder="Buscar por nombre, cédula, correo o # dorsal..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-zinc-900/80 border border-zinc-800 rounded-2xl text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#02D7E5]"
          />
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
          <span className="text-xs text-zinc-500 font-bold px-2">
            {atletasFiltrados.length} atleta(s)
          </span>

          <button
            type="button"
            onClick={() => setDrawerNuevoOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-[#02D7E5] hover:bg-[#02D7E5]/90 text-black font-extrabold text-xs shadow-lg shadow-[#02D7E5]/20 active:scale-95 transition-all cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>Nuevo Atleta</span>
          </button>
        </div>
      </div>

      {/* Tabla Glassmorphism */}
      <div className="overflow-hidden rounded-3xl bg-zinc-950/80 backdrop-blur-xl border border-white/10 shadow-2xl">
        <div className="p-5 border-b border-zinc-900 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-[#02D7E5]" />
            <h2 className="text-base font-bold text-white tracking-tight">
              Directorio General de Atletas (N Tests • HH:MM:SS.mmm)
            </h2>
          </div>
          <span className="text-[11px] text-zinc-500 hidden sm:inline">
            Haz clic en cualquier atleta para abrir su ficha completa
          </span>
        </div>

        {atletasFiltrados.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <AlertCircle className="w-8 h-8 text-zinc-600 mx-auto" />
            <p className="text-sm font-bold text-zinc-400">
              No se encontraron atletas registrados
            </p>
            <p className="text-xs text-zinc-600">
              Prueba cambiando el término de búsqueda o registra uno nuevo.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-900 text-[10px] font-bold uppercase tracking-wider text-zinc-400 bg-zinc-900/40">
                  <th className="py-3 px-5">Atleta</th>
                  <th className="py-3 px-4">Contacto</th>
                  <th className="py-3 px-4 text-center">
                    Historial Dinámico de Tests
                  </th>
                  <th className="py-3 px-4 text-center">
                    Promedio (HH:MM:SS.mmm)
                  </th>
                  <th className="py-3 px-5 text-center">Mejor Marca (PR)</th>
                  <th className="py-3 px-3 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-900 text-xs">
                {atletasFiltrados.map((atleta) => (
                  <tr
                    key={atleta.id}
                    onClick={() => router.push(`/admin/atletas/${atleta.id}`)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        router.push(`/admin/atletas/${atleta.id}`)
                      }
                    }}
                    tabIndex={0}
                    role="link"
                    aria-label={`Ver ficha completa de ${atleta.nombres}`}
                    className="hover:bg-white/[0.03] focus:bg-white/[0.04] focus:outline-none transition-colors group cursor-pointer"
                  >
                    {/* Datos Atleta */}
                    <td className="py-4 px-5">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          {atleta.dorsal ? (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold bg-[#02D7E5]/15 text-[#02D7E5] border border-[#02D7E5]/30 shrink-0">
                              #{atleta.dorsal}
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-1 py-0.5 rounded-md text-[9px] font-mono font-semibold bg-zinc-800 text-zinc-500 border border-zinc-700/50 shrink-0">
                              S/D
                            </span>
                          )}
                          <span className="font-bold text-white group-hover:text-[#02D7E5] transition-colors text-sm block tracking-tight">
                            {atleta.nombres}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-400">
                          <span className="flex items-center gap-1 font-mono">
                            <ShieldCheck className="w-3 h-3 text-[#02D7E5]" />
                            {atleta.cedula}
                          </span>
                          {atleta.talla_franela && (
                            <span className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-zinc-900 border border-zinc-800 text-zinc-300 font-semibold text-[10px]">
                              <Shirt className="w-2.5 h-2.5 text-[#02D7E5]" />
                              Talla {atleta.talla_franela}
                            </span>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* Contacto */}
                    <td className="py-4 px-4">
                      <div className="space-y-1 text-zinc-400 text-[11px]">
                        <span className="flex items-center gap-1.5 truncate max-w-[200px]">
                          <Mail className="w-3 h-3 text-zinc-500 shrink-0" />
                          {atleta.email}
                        </span>
                        {atleta.telefono && (
                          <span className="flex items-center gap-1.5 font-mono">
                            <Phone className="w-3 h-3 text-zinc-500 shrink-0" />
                            {atleta.telefono}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Tiempos Dinámicos de N Tests */}
                    <td className="py-4 px-4 text-center">
                      {atleta.marcasTests.length === 0 ? (
                        <span className="text-[11px] text-zinc-500 italic">
                          Sin tests registrados
                        </span>
                      ) : (
                        <div className="flex flex-wrap items-center justify-center gap-1.5 font-mono text-[11px]">
                          {atleta.marcasTests.map((marca, idx) => (
                            <span
                              key={idx}
                              className="px-2 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-200"
                              title={marca.etiqueta}
                            >
                              <strong className="text-[#02D7E5] mr-1 font-sans text-[10px]">
                                {marca.etiqueta}:
                              </strong>
                              {marca.tiempoFormato}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>

                    {/* Promedio */}
                    <td className="py-4 px-4 text-center">
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-zinc-900/80 border border-zinc-800 font-mono text-zinc-200 font-bold text-xs">
                        <Timer className="w-3.5 h-3.5 text-[#02D7E5]" />
                        <span>{atleta.promedioFormato}</span>
                      </div>
                    </td>

                    {/* PR */}
                    <td className="py-4 px-5 text-center">
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-amber-500/10 border border-amber-500/30 font-mono text-amber-300 font-bold text-xs shadow-sm shadow-amber-500/5">
                        <Zap className="w-3.5 h-3.5 text-amber-400" />
                        <span>{atleta.prFormato}</span>
                      </div>
                    </td>

                    {/* Flecha navegación */}
                    <td className="py-4 px-3 text-right">
                      <ChevronRight className="w-4 h-4 text-zinc-600 group-hover:text-[#02D7E5] group-hover:translate-x-0.5 transition-all inline-block" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* PANEL LATERAL DERECHO: Registrar Nuevo Atleta Manualmente */}
      <ModalLateralDerecho
        isOpen={drawerNuevoOpen}
        onClose={() => {
          if (!isSubmitting) setDrawerNuevoOpen(false)
        }}
        disabledClose={isSubmitting}
        subtitulo="Registro Manual de Administrador"
        titulo="Nuevo Atleta"
        icono={<UserPlus className="w-5 h-5" />}
        footer={
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerNuevoOpen(false)}
              disabled={isSubmitting}
              className="flex-1 py-3 rounded-2xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-bold text-xs cursor-pointer disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="form-nuevo-atleta-admin"
              disabled={isSubmitting}
              className="flex-[2] py-3 rounded-2xl bg-[#02D7E5] hover:bg-[#02D7E5]/90 text-black font-extrabold text-xs shadow-lg shadow-[#02D7E5]/20 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Registrando...</span>
                </>
              ) : (
                <span>Registrar Atleta</span>
              )}
            </button>
          </div>
        }
      >
        <form
          id="form-nuevo-atleta-admin"
          onSubmit={handleCrearAtleta}
          className="space-y-4"
        >
          <p className="text-xs text-zinc-400 leading-relaxed">
            Crea un perfil oficial en{' '}
            <code className="text-[#02D7E5]">public.usuarios</code> con cuenta
            habilitada para inscribirlo en eventos y cargar sus marcas.
          </p>

          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
              Nombre Completo *
            </label>
            <input
              type="text"
              required
              value={nombres}
              onChange={(e) => setNombres(e.target.value)}
              placeholder="Ej. María Fernanda Gómez"
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-[#02D7E5]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
              Sexo / Categoría Competitiva *
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  { value: 'M' as const, label: 'Hombre (M)' },
                  { value: 'F' as const, label: 'Mujer (F)' },
                ] as const
              ).map((opt) => {
                const active = sexoNuevo === opt.value
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setSexoNuevo(opt.value)}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-extrabold transition-all cursor-pointer ${
                      active
                        ? 'bg-[#02D7E5]/15 border-[#02D7E5] text-[#02D7E5]'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
              Correo Electrónico *
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="atleta@correo.com"
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-[#02D7E5]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                Cédula de Identidad *
              </label>
              <input
                type="text"
                required
                value={cedula}
                onChange={(e) => setCedula(e.target.value)}
                placeholder="Ej. V25123456"
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-sm font-mono text-white placeholder-zinc-500 focus:outline-none focus:border-[#02D7E5]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                Talla de Franela
              </label>
              <select
                value={tallaFranela}
                onChange={(e) => setTallaFranela(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-white focus:outline-none focus:border-[#02D7E5]"
              >
                {TALLAS_FRANELA.map((t) => (
                  <option key={t} value={t}>
                    Talla {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
              Teléfono (Opcional)
            </label>
            <input
              type="tel"
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
              placeholder="+58 412 0000000"
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-sm font-mono text-white placeholder-zinc-500 focus:outline-none focus:border-[#02D7E5]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
              Contraseña Inicial (Opcional)
            </label>
            <input
              type="text"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Si la dejas vacía se generará una segura"
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-[#02D7E5]"
            />
            <p className="text-[11px] text-zinc-500">
              El atleta siempre podrá definir o restablecer su contraseña desde{' '}
              <code className="text-zinc-300">/recuperar-contrasena</code>.
            </p>
          </div>
        </form>
      </ModalLateralDerecho>
    </div>
  )
}
