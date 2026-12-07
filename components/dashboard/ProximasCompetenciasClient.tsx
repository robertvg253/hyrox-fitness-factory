'use client'

import React, { useState, useRef, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import toast from 'react-hot-toast'
import {
  Calendar,
  Check,
  Users,
  User,
  Loader2,
  Search,
  ArrowRight,
  Clock,
  Send,
} from 'lucide-react'
import {
  Evento,
  InscripcionEvento,
  ModalidadDupla,
  ModalidadEvento,
  MODALIDADES_EVENTO,
  MODALIDADES_LABELS,
} from '@/src/types'
import {
  inscribirseEnEventoAction,
  buscarAtletasParaDuplaAction,
  enviarInvitacionDuplaAction,
  AtletaCandidatoDupla,
} from '@/app/(protected)/dashboard/actions'
import { formatFechaEvento12h } from '@/src/utils/time'
import { InvitacionDuplaDetalle } from './BandejaInvitacionesDupla'
import BottomSheetEditorial from './BottomSheetEditorial'

interface ProximasCompetenciasClientProps {
  eventosAbiertos: Evento[]
  misInscripcionesMap: Record<string, InscripcionEvento>
  misInvitacionesEnviadasPorEvento?: Record<string, InvitacionDuplaDetalle>
}

interface TarjetaCompetenciaEditorialProps {
  evento: Evento
  inscripcionInicial?: InscripcionEvento
  invitacionEnviada?: InvitacionDuplaDetalle
  onAbrirSheetDupla: (evento: Evento, modalidad: ModalidadDupla) => void
}

function TarjetaCompetenciaEditorial({
  evento,
  inscripcionInicial,
  invitacionEnviada,
  onAbrirSheetDupla,
}: TarjetaCompetenciaEditorialProps) {
  const router = useRouter()

  const modalidadesDisponibles = MODALIDADES_EVENTO.filter((m) =>
    Array.isArray(evento.modalidades_activas) &&
    evento.modalidades_activas.length > 0
      ? evento.modalidades_activas.includes(m.code)
      : true
  )

  const [inscripcionActual, setInscripcionActual] = useState<
    InscripcionEvento | undefined
  >(inscripcionInicial)
  const [modalidadSeleccionada, setModalidadSeleccionada] =
    useState<ModalidadEvento>(
      inscripcionInicial?.modalidad ||
        modalidadesDisponibles.find((m) => m.tipo === 'individual')?.code ||
        modalidadesDisponibles[0]?.code ||
        'INDIVIDUAL_M'
    )

  const [isSubmitting, setIsSubmitting] = useState(false)
  const submitLockRef = useRef<boolean>(false)

  const yaInscrito = Boolean(inscripcionActual)
  const esDupla = modalidadSeleccionada.startsWith('DUPLA_')
  const tieneInvitacionPendiente = invitacionEnviada?.estado === 'PENDIENTE'

  const handleSeleccionarModalidad = (code: ModalidadEvento) => {
    setModalidadSeleccionada(code)
    if (code.startsWith('DUPLA_') && !yaInscrito && !tieneInvitacionPendiente) {
      // Al tocar una categoría de Dupla, abrir automáticamente el Bottom Sheet de selección de compañero
      onAbrirSheetDupla(evento, code as ModalidadDupla)
    }
  }

  const handleSubmitEvento = async (e: React.FormEvent) => {
    e.preventDefault()
    if (yaInscrito || isSubmitting || submitLockRef.current) return

    if (esDupla) {
      onAbrirSheetDupla(evento, modalidadSeleccionada as ModalidadDupla)
      return
    }

    submitLockRef.current = true
    setIsSubmitting(true)

    try {
      const res = await inscribirseEnEventoAction({
        eventoId: evento.id,
        modalidad: modalidadSeleccionada,
      })

      if (res.success) {
        setInscripcionActual(
          res.data || {
            id: 'local-' + evento.id,
            evento_id: evento.id,
            usuario_id: '',
            modalidad: modalidadSeleccionada,
            estado: 'CONFIRMADA',
          }
        )

        toast.success(
          res.alreadyRegistered
            ? 'Ya te encontrabas inscrito en este evento.'
            : `¡Inscripción confirmada en ${evento.nombre}!`
        )
        router.refresh()
      } else {
        toast.error(res.error || 'No se pudo completar la inscripción.')
      }
    } catch {
      toast.error('Error de conexión al procesar tu inscripción.')
    } finally {
      setIsSubmitting(false)
      submitLockRef.current = false
    }
  }

  return (
    <article
      id={`evento-card-${evento.id}`}
      className="py-6 first:pt-2 space-y-5"
    >
      {/* Cabecera de Evento */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="px-2.5 py-0.5 bg-[#080808] text-[#02D7E5] text-[10px] font-extrabold uppercase tracking-widest">
            {evento.tipo === 'TEST' ? 'Test Oficial' : 'Simulacro Oficial'}
          </span>

          {yaInscrito ? (
            <span className="px-2.5 py-0.5 bg-[#02D7E5] text-[#080808] text-[10px] font-extrabold uppercase tracking-widest inline-flex items-center gap-1">
              <Check className="w-3 h-3 stroke-[3]" />
              <span>Inscrito</span>
            </span>
          ) : tieneInvitacionPendiente ? (
            <span className="px-2.5 py-0.5 bg-neutral-200 text-[#080808] text-[10px] font-extrabold uppercase tracking-widest">
              Invitación Pendiente
            </span>
          ) : (
            <span className="text-[10px] font-extrabold uppercase tracking-widest text-neutral-500">
              (Abierta)
            </span>
          )}
        </div>

        <h3 className="font-display text-3xl font-black uppercase leading-[0.95] tracking-tight text-[#080808]">
          {evento.nombre}
        </h3>

        {evento.descripcion && (
          <p className="text-xs text-neutral-600 leading-relaxed">
            {evento.descripcion}
          </p>
        )}

        <p className="text-xs font-bold text-neutral-800 flex items-center gap-1.5">
          <Calendar className="w-3.5 h-3.5 text-[#02A8B3] shrink-0" />
          <span>{formatFechaEvento12h(evento.fecha_evento)}</span>
        </p>
      </div>

      {/* ESTADO A: YA INSCRITO */}
      {yaInscrito && inscripcionActual ? (
        <div className="p-4 bg-[#080808] text-white space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#02D7E5]">
              (Inscripción Confirmada)
            </span>
            {inscripcionActual.dorsal && (
              <span className="font-mono text-xs font-extrabold text-[#02D7E5]">
                DORSAL #{inscripcionActual.dorsal}
              </span>
            )}
          </div>

          <p className="font-display text-2xl font-bold uppercase leading-none text-white">
            {MODALIDADES_LABELS[inscripcionActual.modalidad] ||
              inscripcionActual.modalidad}
          </p>

          {inscripcionActual.partner_nombres && (
            <p className="text-xs text-neutral-300">
              Compañero de dupla:{' '}
              <strong className="text-[#02D7E5]">
                {inscripcionActual.partner_nombres}
              </strong>
            </p>
          )}

          {inscripcionActual.heat_asignado && (
            <p className="text-xs font-bold text-neutral-300 pt-1">
              Tanda asignada: {inscripcionActual.heat_asignado}
            </p>
          )}
        </div>
      ) : tieneInvitacionPendiente && invitacionEnviada ? (
        /* ESTADO B: INVITACIÓN DE DUPLA PENDIENTE EN ESTE EVENTO */
        <div className="p-4 bg-neutral-100 border-l-4 border-[#080808] space-y-1.5">
          <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#080808] block">
            (Esperando Respuesta de Dupla)
          </span>
          <p className="text-xs font-bold text-[#080808]">
            Invitaste a {invitacionEnviada.destinatarioNombre} en{' '}
            {MODALIDADES_LABELS[invitacionEnviada.modalidad]}.
          </p>
          <p className="text-xs text-neutral-600">
            Aún no estás inscrito en este evento. Quedarán inscritos
            automáticamente cuando acepte tu invitación.
          </p>
        </div>
      ) : (
        /* ESTADO C: SELECCIÓN DE MODALIDAD (INDIVIDUAL DIRECTA O DUPLA -> BOTTOM SHEET) */
        <form onSubmit={handleSubmitEvento} className="space-y-4">
          <div className="space-y-2">
            <span className="text-[11px] font-extrabold uppercase tracking-widest text-neutral-500 block">
              Elige tu Modalidad
            </span>
            <div className="grid grid-cols-1 gap-2">
              {modalidadesDisponibles.map((mod) => {
                const isSelected = modalidadSeleccionada === mod.code
                return (
                  <button
                    key={mod.code}
                    type="button"
                    onClick={() => handleSeleccionarModalidad(mod.code)}
                    disabled={isSubmitting}
                    className={`h-12 px-4 border-2 text-left flex items-center justify-between transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#080808] text-white border-[#080808]'
                        : 'bg-white text-[#080808] border-black/15 hover:border-[#080808]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      {mod.tipo === 'dupla' ? (
                        <Users
                          className={`w-4 h-4 ${
                            isSelected ? 'text-[#02D7E5]' : 'text-neutral-500'
                          }`}
                        />
                      ) : (
                        <User
                          className={`w-4 h-4 ${
                            isSelected ? 'text-[#02D7E5]' : 'text-neutral-500'
                          }`}
                        />
                      )}
                      <span className="text-sm font-bold">{mod.label}</span>
                    </div>

                    <span
                      className={`text-[10px] font-extrabold uppercase tracking-widest ${
                        isSelected ? 'text-[#02D7E5]' : 'text-neutral-400'
                      }`}
                    >
                      {mod.tipo === 'dupla' ? 'Elegir Dupla' : 'Directa'}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting || modalidadesDisponibles.length === 0}
            className={`w-full h-14 font-display text-xl font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-35 ${
              esDupla
                ? 'bg-[#080808] hover:bg-neutral-900 text-white'
                : 'bg-[#02D7E5] hover:bg-[#02D7E5]/90 text-[#080808]'
            }`}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Procesando...</span>
              </>
            ) : esDupla ? (
              <>
                <Users className="w-4 h-4 text-[#02D7E5]" />
                <span>Seleccionar Compañero de Dupla</span>
              </>
            ) : (
              <>
                <span>Inscribirme Ahora</span>
                <ArrowRight className="w-5 h-5 text-[#080808]" />
              </>
            )}
          </button>
        </form>
      )}
    </article>
  )
}

export default function ProximasCompetenciasClient({
  eventosAbiertos,
  misInscripcionesMap,
  misInvitacionesEnviadasPorEvento = {},
}: ProximasCompetenciasClientProps) {
  const router = useRouter()

  // Estado del Bottom Sheet de Selección / Invitación de Compañero (~65%-75% altura)
  const [sheetDupla, setSheetDupla] = useState<{
    evento: Evento
    modalidad: ModalidadDupla
  } | null>(null)

  const [busquedaCompanero, setBusquedaCompanero] = useState('')
  const [candidatos, setCandidatos] = useState<AtletaCandidatoDupla[]>([])
  const [loadingCandidatos, setLoadingCandidatos] = useState(false)
  const [companeroSeleccionado, setCompaneroSeleccionado] =
    useState<AtletaCandidatoDupla | null>(null)
  const [isSendingInvite, setIsSendingInvite] = useState(false)
  const sendLockRef = useRef(false)

  const abrirSheetDupla = useCallback(
    (evento: Evento, modalidad: ModalidadDupla) => {
      setBusquedaCompanero('')
      setCompaneroSeleccionado(null)
      setCandidatos([])
      setSheetDupla({ evento, modalidad })
    },
    []
  )

  // Escuchar el evento "Invitar a otro compañero" desde BandejaInvitacionesDupla
  useEffect(() => {
    const handler = (e: Event) => {
      const custom = e as CustomEvent<{
        eventoId: string
        modalidad: ModalidadDupla
      }>
      const ev = eventosAbiertos.find((x) => x.id === custom.detail?.eventoId)
      if (ev && custom.detail?.modalidad) {
        abrirSheetDupla(ev, custom.detail.modalidad)
      }
    }
    window.addEventListener('hyrox:abrir-sheet-dupla', handler)
    return () => window.removeEventListener('hyrox:abrir-sheet-dupla', handler)
  }, [eventosAbiertos, abrirSheetDupla])

  // Cargar candidatos disponibles cuando el Bottom Sheet está abierto
  useEffect(() => {
    if (!sheetDupla) return

    let active = true
    const timerId = setTimeout(async () => {
      setLoadingCandidatos(true)
      const res = await buscarAtletasParaDuplaAction(
        sheetDupla.evento.id,
        busquedaCompanero
      )
      if (active) {
        setCandidatos(res.success ? res.atletas : [])
        setLoadingCandidatos(false)
      }
    }, 200)

    return () => {
      active = false
      clearTimeout(timerId)
    }
  }, [sheetDupla, busquedaCompanero])

  const handleConfirmarEnvioInvitacion = async () => {
    if (!sheetDupla || !companeroSeleccionado || sendLockRef.current || isSendingInvite) {
      return
    }

    sendLockRef.current = true
    setIsSendingInvite(true)

    try {
      const res = await enviarInvitacionDuplaAction({
        eventoId: sheetDupla.evento.id,
        modalidad: sheetDupla.modalidad,
        destinatarioId: companeroSeleccionado.id,
      })

      if (res.success) {
        toast.success(
          `Invitación enviada a ${companeroSeleccionado.nombres} para ${sheetDupla.evento.nombre}. Quedarán inscritos cuando acepte.`,
          { duration: 4000 }
        )
        setSheetDupla(null)
        router.refresh()
      } else {
        toast.error(res.error || 'No se pudo enviar la invitación.')
      }
    } catch {
      toast.error('Error de conexión enviando la invitación.')
    } finally {
      setIsSendingInvite(false)
      sendLockRef.current = false
    }
  }

  return (
    <>
      <section className="bg-white text-[#080808] px-5 py-7 space-y-5">
        <div className="flex items-end justify-between gap-2 pb-3 border-b-2 border-[#080808]">
          <div className="space-y-1">
            <span className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-neutral-500 block">
              (Próximas Competencias)
            </span>
            <h2 className="font-display text-4xl font-black uppercase leading-[0.92] tracking-tight text-[#080808]">
              CONVOCATORIAS <span className="text-[#02A8B3]">ABIERTAS</span>
            </h2>
          </div>

          <span className="px-2.5 py-1 bg-[#080808] text-[#02D7E5] text-xs font-extrabold shrink-0">
            {eventosAbiertos.length}
          </span>
        </div>

        {eventosAbiertos.length === 0 ? (
          <div className="py-8 space-y-2 text-center">
            <Clock className="w-7 h-7 text-neutral-400 mx-auto" />
            <h3 className="font-display text-2xl font-bold uppercase text-[#080808]">
              Sin convocatorias abiertas hoy
            </h3>
            <p className="text-xs text-neutral-500 leading-relaxed max-w-xs mx-auto">
              Cuando dirección de carrera habilite un próximo Test o Simulacro,
              aparecerá aquí automáticamente.
            </p>
          </div>
        ) : (
          <div className="divide-y-2 divide-black/15">
            {eventosAbiertos.map((ev) => (
              <TarjetaCompetenciaEditorial
                key={ev.id}
                evento={ev}
                inscripcionInicial={misInscripcionesMap[ev.id]}
                invitacionEnviada={misInvitacionesEnviadasPorEvento[ev.id]}
                onAbrirSheetDupla={abrirSheetDupla}
              />
            ))}
          </div>
        )}
      </section>

      {/* =====================================================================
          BOTTOM SHEET DE SELECCIÓN / INVITACIÓN DE COMPAÑERO (~70% ALTURA)
      ===================================================================== */}
      <BottomSheetEditorial
        isOpen={Boolean(sheetDupla)}
        onClose={() => !isSendingInvite && setSheetDupla(null)}
        disabledClose={isSendingInvite}
        heightClass="h-[70dvh] max-h-[75dvh]"
        eyebrow={
          sheetDupla
            ? `(${MODALIDADES_LABELS[sheetDupla.modalidad]})`
            : '(Modalidad Dupla)'
        }
        title="INVITAR COMPAÑERO"
        subtitle={
          sheetDupla
            ? `Evento: ${sheetDupla.evento.nombre} • ${formatFechaEvento12h(
                sheetDupla.evento.fecha_evento
              )}`
            : undefined
        }
        footer={
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSheetDupla(null)}
              disabled={isSendingInvite}
              className="px-5 h-12 border border-white/25 text-white hover:border-white text-xs font-extrabold uppercase tracking-wider cursor-pointer disabled:opacity-40"
            >
              Cancelar
            </button>

            <button
              type="button"
              onClick={handleConfirmarEnvioInvitacion}
              disabled={!companeroSeleccionado || isSendingInvite}
              className="flex-1 h-12 bg-[#02D7E5] hover:bg-[#02D7E5]/90 text-[#080808] text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer disabled:opacity-35"
            >
              {isSendingInvite ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-[#080808]" />
                  <span>Enviando...</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4 text-[#080808]" />
                  <span>Enviar Invitación</span>
                </>
              )}
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <p className="text-xs text-neutral-600 leading-relaxed border-l-2 border-[#02D7E5] pl-3">
            Al enviar la invitación aún no quedas inscrito. Ambos quedarán
            inscritos en este evento únicamente cuando tu compañero acepte.
          </p>

          {companeroSeleccionado ? (
            <div className="p-4 bg-[#080808] text-white flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#02D7E5] block">
                  (Compañero Seleccionado)
                </span>
                <p className="font-display text-2xl font-bold uppercase leading-none text-white truncate pt-1">
                  {companeroSeleccionado.nombres}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCompaneroSeleccionado(null)}
                className="text-xs font-extrabold uppercase tracking-wider text-[#02D7E5] underline underline-offset-4 shrink-0 cursor-pointer"
              >
                Cambiar
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={busquedaCompanero}
                  onChange={(e) => setBusquedaCompanero(e.target.value)}
                  placeholder="Busca a tu compañero por nombre..."
                  autoFocus
                  className="w-full h-13 pl-10 pr-4 bg-neutral-100 border-b-2 border-[#080808] text-base font-semibold text-[#080808] placeholder-neutral-400 focus:outline-none focus:bg-white focus:border-[#02D7E5]"
                />
              </div>

              <div className="divide-y divide-black/10 border-t border-b border-black/15">
                {loadingCandidatos ? (
                  <div className="py-8 flex items-center justify-center gap-2 text-xs text-neutral-500 font-bold">
                    <Loader2 className="w-4 h-4 animate-spin text-[#080808]" />
                    <span>Buscando atletas disponibles...</span>
                  </div>
                ) : candidatos.length === 0 ? (
                  <div className="py-8 px-3 text-xs text-neutral-500 text-center leading-relaxed">
                    No se encontraron atletas disponibles. Tu compañero debe
                    tener cuenta registrada y no estar inscrito todavía en este
                    evento.
                  </div>
                ) : (
                  candidatos.map((atleta) => (
                    <button
                      key={atleta.id}
                      type="button"
                      onClick={() => setCompaneroSeleccionado(atleta)}
                      className="w-full py-3.5 px-2 text-left flex items-center justify-between gap-2 hover:bg-neutral-100 transition-colors cursor-pointer"
                    >
                      <span className="text-base font-bold text-[#080808] truncate">
                        {atleta.nombres}
                      </span>
                      <span className="px-2.5 py-1 bg-[#080808] text-[#02D7E5] text-[10px] font-extrabold uppercase tracking-widest shrink-0">
                        Elegir
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </BottomSheetEditorial>
    </>
  )
}
