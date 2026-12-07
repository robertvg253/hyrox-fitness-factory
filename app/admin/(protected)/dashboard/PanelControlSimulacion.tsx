'use client'

import { useState, useRef } from 'react'
import Link from 'next/link'
import {
  Trophy,
  Play,
  CheckCircle2,
  PlusCircle,
  Clock,
  Flame,
  Users,
  Timer,
  ArrowRight,
  Calendar,
  Check
} from 'lucide-react'
import toast from 'react-hot-toast'
import { crearEventoAction } from '../eventos/actions'
import {
  TipoEvento,
  EstadoEvento,
  ModalidadEvento,
  MODALIDADES_EVENTO,
} from '@/src/types'
import ModalLateralDerecho from '@/components/admin/ModalLateralDerecho'

interface SimulacionData {
  id: string
  nombre: string
  estado: string
  tabla_liberada: boolean
  fecha_creacion: string
}

interface PanelControlProps {
  simulacion: SimulacionData | null
  totalAtletas: number
  totalAsignados: number
  totalTiemposRegistrados: number
}

export default function PanelControlSimulacion({
  simulacion,
  totalAtletas,
  totalAsignados,
  totalTiemposRegistrados
}: PanelControlProps) {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const submitLockRef = useRef(false)
  const [nombreNueva, setNombreNueva] = useState('')
  const [tipoEvento, setTipoEvento] = useState<TipoEvento>('SIMULACRO')
  const [estadoEvento, setEstadoEvento] = useState<EstadoEvento>('INSCRIPCIONES_ABIERTAS')
  const [fechaEvento, setFechaEvento] = useState('')
  const [modalidadesActivas, setModalidadesActivas] = useState<ModalidadEvento[]>([
    'INDIVIDUAL_M',
    'INDIVIDUAL_F',
    'DUPLA_M',
    'DUPLA_F',
    'DUPLA_MIXTA',
  ])
  const [mostrarModalCrear, setMostrarModalCrear] = useState(false)

  const toggleModalidad = (code: ModalidadEvento) => {
    setModalidadesActivas((prev) => {
      if (prev.includes(code)) {
        if (prev.length <= 1) {
          toast.error('Debes mantener al menos una modalidad activa.')
          return prev
        }
        return prev.filter((m) => m !== code)
      }
      return [...prev, code]
    })
  }

  // Manejador para Crear Nuevo Evento Multi-Evento con bloqueo anti-doble-clic
  const handleCrear = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if (submitLockRef.current || isSubmitting) return

    const nombreFinal =
      nombreNueva.trim() ||
      (tipoEvento === 'TEST' ? 'Test Oficial Hyrox' : 'Simulacro Oficial Hyrox')

    submitLockRef.current = true
    setIsSubmitting(true)
    try {
      const res = await crearEventoAction({
        nombre: nombreFinal,
        tipo: tipoEvento,
        estado: estadoEvento,
        fecha_evento: fechaEvento ? new Date(fechaEvento).toISOString() : null,
        modalidades_activas: modalidadesActivas,
      })
      if (res.success) {
        toast.success(`Evento "${res.data?.nombre || nombreFinal}" creado exitosamente.`)
        setMostrarModalCrear(false)
        setNombreNueva('')
      } else {
        toast.error(res.error || 'Error al crear el evento.')
      }
    } catch {
      toast.error('Error de conexión al crear evento.')
    } finally {
      setIsSubmitting(false)
      submitLockRef.current = false
    }
  }

  // Visual Helper para Estado
  const getBadgeEstado = () => {
    if (!simulacion) {
      return (
        <span className="px-3 py-1 rounded-full text-xs font-bold bg-zinc-800 text-zinc-400 border border-zinc-700">
          SIN SIMULACIÓN ACTIVA
        </span>
      )
    }

    switch (simulacion.estado) {
      case 'PENDIENTE':
      case 'BORRADOR':
      case 'INSCRIPCIONES_ABIERTAS':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30">
            <Clock className="w-3.5 h-3.5" />
            {simulacion.estado === 'INSCRIPCIONES_ABIERTAS'
              ? 'INSCRIPCIONES ABIERTAS'
              : simulacion.estado === 'BORRADOR'
              ? 'BORRADOR'
              : 'PENDIENTE (ASIGNACIÓN)'}
          </span>
        )
      case 'EN_CURSO':
      case 'INSCRIPCIONES_CERRADAS':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            {simulacion.estado === 'INSCRIPCIONES_CERRADAS'
              ? 'INSCRIPCIONES CERRADAS / EN CURSO'
              : 'EN CURSO (COMPITIENDO)'}
          </span>
        )
      case 'FINALIZADA':
      case 'FINALIZADO':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#02D7E5]/15 text-[#02D7E5] border border-[#02D7E5]/30">
            <CheckCircle2 className="w-3.5 h-3.5" />
            FINALIZADO
          </span>
        )
      default:
        return null
    }
  }

  return (
    <section className="space-y-4">
      {/* Bento Grid Superior */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Card 1 (Span 2): Control Central de la Simulación */}
        <div className="lg:col-span-2 relative overflow-hidden rounded-3xl bg-zinc-950/80 backdrop-blur-xl border border-white/10 p-6 shadow-2xl flex flex-col justify-between">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-[#02D7E5] to-transparent opacity-80" />
          <div className="absolute -top-16 -right-16 w-44 h-44 bg-[#02D7E5]/10 rounded-full blur-3xl pointer-events-none" />

          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Trophy className="w-5 h-5 text-[#02D7E5]" />
                <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">
                  Centro de Control Hyrox
                </span>
              </div>
              {getBadgeEstado()}
            </div>

            <div>
              <h2 className="text-2xl font-bold text-white tracking-tight">
                {simulacion?.nombre || 'Ninguna Competición Activa'}
              </h2>
              <p className="text-xs text-zinc-400 mt-1">
                {simulacion
                  ? `Estado actual del evento. Accede al módulo de Competición para la gestión de largada y registro de tiempos.`
                  : `Crea una nueva simulación para empezar a convocar atletas y asignar heats de salida.`}
              </p>
            </div>
          </div>

          {/* Botonera de Acciones del Dashboard */}
          <div className="pt-6 mt-4 border-t border-zinc-900 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setMostrarModalCrear(true)}
              disabled={isSubmitting}
              className="px-5 py-3 bg-[#02D7E5] hover:bg-[#02D7E5]/90 text-black font-extrabold text-sm rounded-2xl transition-all shadow-[0_4px_20px_rgba(2,215,229,0.35)] flex items-center gap-2 active:scale-[0.98] disabled:opacity-50 cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Crear Evento (Test / Simulacro)</span>
            </button>

            <Link
              href="/admin/eventos"
              className="px-5 py-3 bg-zinc-900 hover:bg-zinc-800 text-white font-bold text-xs rounded-2xl border border-zinc-800 transition-all flex items-center gap-2"
            >
              <Calendar className="w-4 h-4 text-[#02D7E5]" />
              <span>Gestor Multi-Evento</span>
            </Link>

            {simulacion && (
              <Link
                href={`/admin/eventos/${simulacion.id}`}
                className="px-5 py-3 bg-gradient-to-r from-emerald-500 to-[#02D7E5] hover:from-emerald-400 hover:to-[#02D7E5]/90 text-black font-extrabold text-xs rounded-2xl transition-all shadow-[0_4px_20px_rgba(2,215,229,0.25)] flex items-center gap-2 active:scale-[0.98]"
              >
                <Timer className="w-4 h-4 text-black" />
                <span>Gestionar Evento Activo</span>
                <ArrowRight className="w-4 h-4 text-black" />
              </Link>
            )}
          </div>
        </div>

        {/* Card 2: Métricas Bento Resumen */}
        <div className="rounded-3xl bg-zinc-950/80 backdrop-blur-xl border border-white/10 p-6 shadow-2xl flex flex-col justify-between space-y-4">
          <div className="space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-widest text-[#02D7E5]">
              Estadísticas de Jornada
            </span>
            <h3 className="text-base font-bold text-white tracking-tight">
              Métricas Operativas
            </h3>
          </div>

          <div className="space-y-3">
            {/* Total Atletas */}
            <div className="p-3.5 rounded-2xl bg-zinc-900/60 border border-zinc-800/80 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-zinc-800 flex items-center justify-center text-[#02D7E5]">
                  <Users className="w-4 h-4" />
                </div>
                <div className="flex flex-col">
                  <span className="text-[10px] font-bold text-zinc-400 uppercase">
                    Atletas Registrados
                  </span>
                  <span className="text-xs text-zinc-500">Censo general</span>
                </div>
              </div>
              <span className="text-lg font-bold text-white">{totalAtletas}</span>
            </div>

            {/* Heats Asignados */}
            <div className="p-3.5 rounded-2xl bg-zinc-900/60 border border-zinc-800/80 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-amber-500/10 flex items-center justify-center text-amber-400">
                  <Flame className="w-4 h-4" />
                </div>
                <div className="flex flex-col">
                  <span className="text-[10px] font-bold text-zinc-400 uppercase">
                    Heats Asignados
                  </span>
                  <span className="text-xs text-zinc-500">Atletas con tanda</span>
                </div>
              </div>
              <span className="text-lg font-bold text-amber-300">
                {totalAsignados} / {totalAtletas}
              </span>
            </div>

            {/* Tiempos Registrados */}
            <div className="p-3.5 rounded-2xl bg-zinc-900/60 border border-zinc-800/80 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-400">
                  <Timer className="w-4 h-4" />
                </div>
                <div className="flex flex-col">
                  <span className="text-[10px] font-bold text-zinc-400 uppercase">
                    Tiempos Finales
                  </span>
                  <span className="text-xs text-zinc-500">Resultados cargados</span>
                </div>
              </div>
              <span className="text-lg font-bold text-emerald-400">
                {totalTiemposRegistrados}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Modal Lateral Derecho para Crear Nuevo Evento Parametrizable */}
      <ModalLateralDerecho
        isOpen={mostrarModalCrear}
        onClose={() => setMostrarModalCrear(false)}
        disabledClose={isSubmitting}
        subtitulo="Configuración Multi-Evento"
        titulo="Crear Nuevo Evento Oficial"
        icono={tipoEvento === 'TEST' ? <Timer className="w-5 h-5" /> : <Flame className="w-5 h-5" />}
        footer={
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMostrarModalCrear(false)}
              disabled={isSubmitting}
              className="flex-1 py-3 rounded-2xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="form-crear-evento-dashboard"
              disabled={isSubmitting}
              className="flex-[2] py-3 bg-[#02D7E5] hover:bg-[#02D7E5]/90 text-black font-extrabold text-xs rounded-2xl transition-all shadow-lg shadow-[#02D7E5]/20 disabled:opacity-50 cursor-pointer"
            >
              {isSubmitting ? 'Creando...' : 'Crear Evento'}
            </button>
          </div>
        }
      >
        <p className="text-xs text-zinc-400">
          Parametriza el tipo de competencia, estado de inscripciones y modalidades activas.
        </p>

        <form id="form-crear-evento-dashboard" onSubmit={handleCrear} className="space-y-4">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setTipoEvento('SIMULACRO')}
              className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                tipoEvento === 'SIMULACRO'
                  ? 'bg-[#02D7E5]/15 border-[#02D7E5] text-white'
                  : 'bg-zinc-900 border-zinc-800 text-zinc-400'
              }`}
            >
              <span className="text-xs font-bold block">Simulacro</span>
              <span className="text-[10px] text-zinc-400">Evento completo</span>
            </button>
            <button
              type="button"
              onClick={() => setTipoEvento('TEST')}
              className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                tipoEvento === 'TEST'
                  ? 'bg-amber-400/15 border-amber-400 text-white'
                  : 'bg-zinc-900 border-zinc-800 text-zinc-400'
              }`}
            >
              <span className="text-xs font-bold block">Test Oficial</span>
              <span className="text-[10px] text-zinc-400">Control de marca</span>
            </button>
          </div>

          <div className="space-y-3">
            <div>
              <label className="text-[11px] font-bold text-zinc-300 uppercase block mb-1.5">
                Nombre del Evento
              </label>
              <input
                type="text"
                placeholder={
                  tipoEvento === 'TEST'
                    ? 'Ej. Test Oficial #5'
                    : 'Ej. Simulacro Hyrox Factory'
                }
                value={nombreNueva}
                onChange={(e) => setNombreNueva(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-zinc-900/80 border border-zinc-800 rounded-xl text-white placeholder-zinc-500 text-xs focus:outline-none focus:border-[#02D7E5]"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-zinc-300 uppercase block mb-1.5">
                Fecha del Evento
              </label>
              <input
                type="datetime-local"
                value={fechaEvento}
                onChange={(e) => setFechaEvento(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-zinc-900/80 border border-zinc-800 rounded-xl text-white text-xs focus:outline-none focus:border-[#02D7E5]"
              />
            </div>
          </div>

          <div>
            <label className="text-[11px] font-bold text-zinc-300 uppercase block mb-1.5">
              Estado de Inscripciones
            </label>
            <select
              value={estadoEvento}
              onChange={(e) => setEstadoEvento(e.target.value as EstadoEvento)}
              className="w-full px-3.5 py-2.5 bg-zinc-900 border border-zinc-800 rounded-xl text-white text-xs focus:outline-none focus:border-[#02D7E5]"
            >
              <option value="INSCRIPCIONES_ABIERTAS">Inscripciones Abiertas</option>
              <option value="INSCRIPCIONES_CERRADAS">Inscripciones Cerradas</option>
              <option value="BORRADOR">Borrador</option>
              <option value="FINALIZADO">Finalizado</option>
            </select>
          </div>

          <div>
            <label className="text-[11px] font-bold text-zinc-300 uppercase block mb-1.5">
              Modalidades Permitidas
            </label>
            <div className="flex flex-wrap gap-2">
              {MODALIDADES_EVENTO.map((mod) => {
                const active = modalidadesActivas.includes(mod.code)
                return (
                  <button
                    key={mod.code}
                    type="button"
                    onClick={() => toggleModalidad(mod.code)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all cursor-pointer ${
                      active
                        ? 'bg-[#02D7E5]/15 border-[#02D7E5]/50 text-[#02D7E5]'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-500'
                    }`}
                  >
                    <Check className="w-3 h-3" />
                    <span>{mod.shortLabel}</span>
                  </button>
                )
              })}
            </div>
          </div>
        </form>
      </ModalLateralDerecho>
    </section>
  )
}
