'use client'

import React, { useState, useMemo, useRef } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import toast from 'react-hot-toast'
import {
  ArrowLeft,
  Mail,
  Phone,
  ShieldCheck,
  Shirt,
  CheckCircle2,
  Clock,
  Zap,
  Timer,
  Trophy,
  PlusCircle,
  Loader2,
  Calendar,
  ExternalLink,
  Pencil,
  AlertCircle,
} from 'lucide-react'
import {
  ModalidadEvento,
  MODALIDADES_EVENTO,
  MODALIDADES_LABELS,
  SEXO_ATLETA_LABELS,
  SexoAtleta,
  TipoEvento,
} from '@/src/types'
import {
  formatInputMaskHHMMSSmmm,
  formatFechaEvento12h,
  parseTimeToMs,
} from '@/src/utils/time'
import InlineTiempoCell from '@/components/admin/InlineTiempoCell'
import { guardarTiempoAtletaManualAdminAction } from '../actions'

export interface PerfilAtletaAdmin {
  id: string
  nombres: string
  sexo: SexoAtleta | null
  email: string | null
  cedula: string | null
  telefono: string | null
  talla_franela: string | null
  rol: string
  acepto_terminos: boolean
  acepto_privacidad_at: string | null
  creado_en: string | null
}

export interface EventoSelectOption {
  id: string
  nombre: string
  tipo: TipoEvento
  estado: string
  fecha_evento: string | null
  modalidades_activas: ModalidadEvento[]
}

export interface HistorialAtletaAdminItem {
  id: string
  eventoId: string | null
  nombre: string
  tipo: TipoEvento
  fecha: string | null
  modalidad: ModalidadEvento
  modalidadLabel: string
  dorsal: string | null
  heatAsignado: string | null
  partnerNombres: string | null
  tiempoMs: number | null
  tiempoFormato: string
  estado: 'CLASIFICADO' | 'INSCRITO' | 'DNF'
  esPR: boolean
}

interface Props {
  atleta: PerfilAtletaAdmin
  eventosDisponibles: EventoSelectOption[]
  historial: HistorialAtletaAdminItem[]
  prFormateado: string
  promedioFormateado: string
  totalEventos: number
  eventosCompletados: number
}

export default function AtletaDetalleAdminClient({
  atleta,
  eventosDisponibles,
  historial,
  prFormateado,
  promedioFormateado,
  totalEventos,
  eventosCompletados,
}: Props) {
  const router = useRouter()

  const historialPorEvento = useMemo(() => {
    const map = new Map<string, HistorialAtletaAdminItem>()
    historial.forEach((h) => {
      if (h.eventoId) map.set(h.eventoId, h)
    })
    return map
  }, [historial])

  const primerEvento = eventosDisponibles[0] || null
  const registroInicial = primerEvento
    ? historialPorEvento.get(primerEvento.id)
    : undefined

  const [selectedEventoId, setSelectedEventoId] = useState<string>(
    primerEvento?.id || ''
  )
  const [modalidad, setModalidad] = useState<ModalidadEvento>(
    registroInicial?.modalidad ||
      primerEvento?.modalidades_activas?.[0] ||
      'INDIVIDUAL_M'
  )
  const [tiempoTexto, setTiempoTexto] = useState<string>(
    registroInicial?.tiempoMs ? registroInicial.tiempoFormato : ''
  )
  const [dorsal, setDorsal] = useState<string>(registroInicial?.dorsal || '')
  const [isSaving, setIsSaving] = useState(false)
  const lockRef = useRef(false)
  const formRef = useRef<HTMLFormElement>(null)

  const eventoSeleccionado = useMemo(
    () => eventosDisponibles.find((e) => e.id === selectedEventoId) || null,
    [eventosDisponibles, selectedEventoId]
  )

  const modalidadesPermitidas = useMemo(() => {
    if (!eventoSeleccionado || !eventoSeleccionado.modalidades_activas?.length) {
      return MODALIDADES_EVENTO
    }
    return MODALIDADES_EVENTO.filter((m) =>
      eventoSeleccionado.modalidades_activas.includes(m.code)
    )
  }, [eventoSeleccionado])

  const registroEventoActual = selectedEventoId
    ? historialPorEvento.get(selectedEventoId)
    : undefined

  const handleSelectEvento = (nuevoEventoId: string) => {
    setSelectedEventoId(nuevoEventoId)
    const ev = eventosDisponibles.find((e) => e.id === nuevoEventoId)
    const existente = historialPorEvento.get(nuevoEventoId)

    if (existente) {
      setModalidad(existente.modalidad)
      setTiempoTexto(existente.tiempoMs ? existente.tiempoFormato : '')
      setDorsal(existente.dorsal || '')
    } else {
      const primeraMod =
        ev?.modalidades_activas?.[0] || ('INDIVIDUAL_M' as ModalidadEvento)
      setModalidad(primeraMod)
      setTiempoTexto('')
      setDorsal('')
    }
  }

  const handleCargarEnFormulario = (item: HistorialAtletaAdminItem) => {
    if (!item.eventoId) return
    setSelectedEventoId(item.eventoId)
    setModalidad(item.modalidad)
    setTiempoTexto(item.tiempoMs ? item.tiempoFormato : '')
    setDorsal(item.dorsal || '')
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  const handleGuardarTiempoManual = async (e: React.FormEvent) => {
    e.preventDefault()
    if (lockRef.current || isSaving) return

    if (!selectedEventoId) {
      toast.error('Selecciona un evento primero.')
      return
    }

    const parsed = parseTimeToMs(tiempoTexto)
    if (!parsed.valid) {
      toast.error(
        parsed.error || 'Ingresa un tiempo válido en formato HH:MM:SS.mmm.'
      )
      return
    }

    lockRef.current = true
    setIsSaving(true)
    const toastId = toast.loading('Guardando marca oficial del atleta...')

    try {
      const res = await guardarTiempoAtletaManualAdminAction({
        usuarioId: atleta.id,
        eventoId: selectedEventoId,
        modalidad,
        tiempoTexto: tiempoTexto.trim(),
        dorsal: dorsal.trim() || null,
      })

      if (res.success && res.formatted) {
        setTiempoTexto(res.formatted)
        toast.success(
          res.inscritoAutomaticamente
            ? `Marca guardada (${res.formatted}) e inscrito automáticamente en el evento.`
            : `Marca oficial actualizada: ${res.formatted}`,
          { id: toastId, duration: 3500 }
        )
        router.refresh()
      } else {
        toast.error(res.error || 'No se pudo guardar el tiempo.', {
          id: toastId,
        })
      }
    } catch {
      toast.error('Error de conexión al guardar la marca.', { id: toastId })
    } finally {
      setIsSaving(false)
      lockRef.current = false
    }
  }

  return (
    <div className="p-6 md:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Cabecera y Breadcrumb */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Link
              href="/admin/atletas"
              className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Directorio de Atletas</span>
            </Link>
            <span className="text-zinc-600">/</span>
            <span className="px-2.5 py-0.5 rounded-lg bg-[#02D7E5]/10 border border-[#02D7E5]/30 text-[#02D7E5] font-bold text-[10px] uppercase tracking-widest">
              Ficha Individual
            </span>
          </div>

          <h1 className="text-3xl font-bold text-white tracking-tight mt-1">
            {atleta.nombres}
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Perfil deportivo completo, métricas consolidadas e historial de N
            Tests y N Simulacros en precisión de milisegundos.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {atleta.acepto_terminos ? (
            <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>Privacidad Aceptada</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-bold">
              <Clock className="w-4 h-4 text-amber-400" />
              <span>Consentimiento Pendiente</span>
            </span>
          )}
        </div>
      </header>

      {/* Fila Superior: Ficha Personal + KPIs */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Ficha Personal Completa */}
        <section className="lg:col-span-2 p-6 rounded-3xl bg-zinc-950/80 border border-white/10 backdrop-blur-xl shadow-xl space-y-5">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <h2 className="text-base font-bold text-white tracking-tight">
              Datos Personales y Consentimiento
            </h2>
            <span className="px-2.5 py-0.5 rounded-lg bg-zinc-900 border border-zinc-800 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
              Rol: {atleta.rol}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="p-3.5 rounded-2xl bg-zinc-900/60 border border-white/5 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                <Mail className="w-3 h-3 text-[#02D7E5]" />
                Correo Electrónico
              </span>
              <p className="font-semibold text-white break-all">
                {atleta.email || 'No registrado'}
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-zinc-900/60 border border-white/5 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                <ShieldCheck className="w-3 h-3 text-[#02D7E5]" />
                Cédula de Identidad
              </span>
              <p className="font-mono font-bold text-white">
                {atleta.cedula || 'No registrada'}
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-zinc-900/60 border border-white/5 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                <Phone className="w-3 h-3 text-[#02D7E5]" />
                Teléfono
              </span>
              <p className="font-mono font-semibold text-white">
                {atleta.telefono || 'No registrado'}
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-zinc-900/60 border border-white/5 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                <Shirt className="w-3 h-3 text-[#02D7E5]" />
                Talla / Categoría Competitiva
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-bold text-white">
                  {atleta.talla_franela
                    ? `Talla ${atleta.talla_franela}`
                    : 'Sin talla'}
                </p>
                <span className="text-zinc-600">•</span>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider ${
                    atleta.sexo
                      ? 'bg-[#02D7E5]/15 text-[#02D7E5] border border-[#02D7E5]/30'
                      : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                  }`}
                >
                  {atleta.sexo
                    ? `${SEXO_ATLETA_LABELS[atleta.sexo]} (${atleta.sexo})`
                    : 'Sexo sin definir'}
                </span>
              </div>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-zinc-900/40 border border-white/5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-zinc-400">
              Consentimiento de Privacidad y Leaderboards:
            </span>
            <span className="font-bold text-white">
              {atleta.acepto_terminos
                ? atleta.acepto_privacidad_at
                  ? `Aceptado (${formatFechaEvento12h(atleta.acepto_privacidad_at)})`
                  : 'Aceptado'
                : 'No registrado aún'}
            </span>
          </div>
        </section>

        {/* Resumen de Métricas */}
        <section className="p-6 rounded-3xl bg-zinc-950/80 border border-white/10 backdrop-blur-xl shadow-xl flex flex-col justify-between gap-4">
          <h2 className="text-base font-bold text-white tracking-tight border-b border-white/10 pb-3">
            Métricas Consolidadas
          </h2>

          <div className="space-y-3">
            <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300/80 block">
                  Mejor Marca (PR)
                </span>
                <p className="font-mono text-xl font-black text-amber-300 mt-0.5">
                  {prFormateado}
                </p>
              </div>
              <Zap className="w-6 h-6 text-amber-400 shrink-0" />
            </div>

            <div className="p-4 rounded-2xl bg-[#02D7E5]/10 border border-[#02D7E5]/30 flex items-center justify-between gap-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#02D7E5]/80 block">
                  Promedio General
                </span>
                <p className="font-mono text-xl font-black text-white mt-0.5">
                  {promedioFormateado}
                </p>
              </div>
              <Timer className="w-6 h-6 text-[#02D7E5] shrink-0" />
            </div>

            <div className="p-4 rounded-2xl bg-zinc-900/70 border border-white/10 flex items-center justify-between gap-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 block">
                  Total de Eventos
                </span>
                <p className="text-xl font-black text-white mt-0.5">
                  {totalEventos}{' '}
                  <span className="text-xs font-semibold text-zinc-400">
                    ({eventosCompletados} con marca)
                  </span>
                </p>
              </div>
              <Trophy className="w-6 h-6 text-zinc-400 shrink-0" />
            </div>
          </div>
        </section>
      </div>

      {/* Formulario Manual de Carga / Edición de Tiempo en Cualquier Evento */}
      <section className="p-6 rounded-3xl bg-zinc-950/85 border border-white/10 backdrop-blur-xl shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <PlusCircle className="w-5 h-5 text-[#02D7E5]" />
            <h2 className="text-base font-bold text-white tracking-tight">
              Cargar o Editar Tiempo Manualmente (Test o Simulacro)
            </h2>
          </div>

          {registroEventoActual ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[11px] font-bold">
              <Pencil className="w-3 h-3" />
              Editando registro existente en este evento
            </span>
          ) : (
            <span className="text-[11px] text-zinc-400">
              Si no estaba inscrito en el evento, se inscribirá automáticamente.
            </span>
          )}
        </div>

        {eventosDisponibles.length === 0 ? (
          <div className="p-6 rounded-2xl bg-zinc-900/60 border border-white/5 flex items-center gap-3 text-xs text-zinc-400">
            <AlertCircle className="w-5 h-5 text-amber-400 shrink-0" />
            <span>
              No hay eventos disponibles todavía. Crea un Test o Simulacro en{' '}
              <Link
                href="/admin/eventos"
                className="text-[#02D7E5] font-bold underline"
              >
                Gestión de Eventos
              </Link>
              .
            </span>
          </div>
        ) : (
          <form
            ref={formRef}
            onSubmit={handleGuardarTiempoManual}
            className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end"
          >
            <div className="md:col-span-4 space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                Evento (Test o Simulacro) *
              </label>
              <select
                value={selectedEventoId}
                onChange={(e) => handleSelectEvento(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-bold text-white focus:outline-none focus:border-[#02D7E5]"
              >
                {eventosDisponibles.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    [{ev.tipo}] {ev.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3 space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                Modalidad Oficial *
              </label>
              <select
                value={modalidad}
                onChange={(e) =>
                  setModalidad(e.target.value as ModalidadEvento)
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-bold text-white focus:outline-none focus:border-[#02D7E5]"
              >
                {modalidadesPermitidas.map((m) => (
                  <option key={m.code} value={m.code}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2 space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                Tiempo (HH:MM:SS.mmm) *
              </label>
              <input
                type="text"
                required
                maxLength={12}
                placeholder="00:42:15.250"
                value={tiempoTexto}
                onChange={(e) =>
                  setTiempoTexto(formatInputMaskHHMMSSmmm(e.target.value))
                }
                className="w-full px-3 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-mono font-bold text-white text-center placeholder-zinc-500 focus:outline-none focus:border-[#02D7E5]"
              />
            </div>

            <div className="md:col-span-1 space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                Dorsal
              </label>
              <input
                type="text"
                maxLength={10}
                placeholder="Ej. 042"
                value={dorsal}
                onChange={(e) => setDorsal(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-mono font-bold text-white text-center placeholder-zinc-500 focus:outline-none focus:border-[#02D7E5]"
              />
            </div>

            <div className="md:col-span-2">
              <button
                type="submit"
                disabled={isSaving}
                className="w-full py-2.5 px-4 rounded-xl bg-[#02D7E5] hover:bg-[#02D7E5]/90 text-black font-extrabold text-xs shadow-lg shadow-[#02D7E5]/20 flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Guardando...</span>
                  </>
                ) : (
                  <span>Guardar Tiempo</span>
                )}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Historial Unificado de N Tests y N Simulacros */}
      <section className="rounded-3xl bg-zinc-950/80 border border-white/10 backdrop-blur-xl overflow-hidden shadow-2xl">
        <div className="p-5 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Calendar className="w-5 h-5 text-[#02D7E5]" />
            <h2 className="text-base font-bold text-white tracking-tight">
              Historial Unificado (N Tests y N Simulacros)
            </h2>
          </div>
          <span className="text-xs font-bold text-zinc-400">
            {historial.length} registro(s)
          </span>
        </div>

        {historial.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Timer className="w-8 h-8 text-zinc-600 mx-auto" />
            <p className="text-sm font-bold text-zinc-300">
              Este atleta aún no tiene participaciones ni marcas registradas
            </p>
            <p className="text-xs text-zinc-500">
              Utiliza el formulario superior para cargarle su primera marca en
              cualquier Test o Simulacro.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 bg-zinc-900/40 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                  <th className="py-3.5 px-5">Tipo</th>
                  <th className="py-3.5 px-4">Evento</th>
                  <th className="py-3.5 px-4 text-center">Modalidad</th>
                  <th className="py-3.5 px-4 text-center">Estado</th>
                  <th className="py-3.5 px-4 text-center">
                    Tiempo Oficial (HH:MM:SS.mmm)
                  </th>
                  <th className="py-3.5 px-5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-xs">
                {historial.map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-white/[0.02] transition-colors"
                  >
                    <td className="py-4 px-5">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-lg text-[10px] font-extrabold uppercase tracking-wider border ${
                          item.tipo === 'TEST'
                            ? 'bg-amber-400/15 text-amber-300 border-amber-400/30'
                            : 'bg-[#02D7E5]/15 text-[#02D7E5] border-[#02D7E5]/30'
                        }`}
                      >
                        {item.tipo}
                      </span>
                    </td>

                    <td className="py-4 px-4">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          {item.dorsal && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#02D7E5]/15 text-[#02D7E5]">
                              #{item.dorsal}
                            </span>
                          )}
                          <span className="font-bold text-white">
                            {item.nombre}
                          </span>
                          {item.esPR && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-400 text-black font-black text-[9px] uppercase">
                              PR
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-zinc-500">
                          {item.fecha
                            ? formatFechaEvento12h(item.fecha)
                            : 'Fecha no registrada'}
                          {item.partnerNombres
                            ? ` • Dupla con ${item.partnerNombres}`
                            : ''}
                        </p>
                      </div>
                    </td>

                    <td className="py-4 px-4 text-center">
                      <span className="inline-flex px-2.5 py-0.5 rounded-lg bg-zinc-900 border border-white/10 text-[11px] font-bold text-zinc-200">
                        {MODALIDADES_LABELS[item.modalidad] ||
                          item.modalidadLabel}
                      </span>
                    </td>

                    <td className="py-4 px-4 text-center">
                      {item.estado === 'CLASIFICADO' ? (
                        <span className="inline-flex px-2.5 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-bold text-[10px] uppercase">
                          Clasificado
                        </span>
                      ) : item.estado === 'INSCRITO' ? (
                        <span className="inline-flex px-2.5 py-0.5 rounded-lg bg-zinc-800 border border-zinc-700 text-zinc-300 font-bold text-[10px] uppercase">
                          Inscrito
                        </span>
                      ) : (
                        <span className="inline-flex px-2.5 py-0.5 rounded-lg bg-red-500/15 border border-red-500/30 text-red-300 font-bold text-[10px] uppercase">
                          DNF
                        </span>
                      )}
                    </td>

                    <td className="py-4 px-4 text-center">
                      {item.eventoId ? (
                        <InlineTiempoCell
                          eventoId={item.eventoId}
                          usuarioId={atleta.id}
                          atletaNombre={atleta.nombres}
                          modalidad={item.modalidad}
                          tiempoMs={item.tiempoMs}
                          dorsal={item.dorsal}
                          heatAsignado={item.heatAsignado}
                          partnerNombres={item.partnerNombres}
                          esPodio={item.esPR}
                          emptyLabel="Sin tiempo"
                          emptyVariant="pendiente"
                          onSaved={() => router.refresh()}
                        />
                      ) : (
                        <span className="font-mono font-bold text-zinc-200">
                          {item.tiempoFormato}
                        </span>
                      )}
                    </td>

                    <td className="py-4 px-5 text-right">
                      <div className="inline-flex items-center gap-2">
                        {item.eventoId && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleCargarEnFormulario(item)}
                              title="Cargar en el editor superior"
                              className="px-2.5 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-white/10 text-zinc-300 hover:text-white text-[11px] font-bold transition-colors cursor-pointer"
                            >
                              Editar
                            </button>
                            <Link
                              href={`/admin/eventos/${item.eventoId}`}
                              title="Abrir workspace del evento"
                              className="p-1.5 rounded-xl bg-zinc-900 hover:bg-[#02D7E5]/20 border border-white/10 text-zinc-400 hover:text-[#02D7E5] transition-colors"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </Link>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
