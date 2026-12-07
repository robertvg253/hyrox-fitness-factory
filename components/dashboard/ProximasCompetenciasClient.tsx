'use client'

import React, { useState, useRef, useEffect } from 'react'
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

interface ProximasCompetenciasClientProps {
  eventosAbiertos: Evento[]
  misInscripcionesMap: Record<string, InscripcionEvento>
  misInvitacionesEnviadasPorEvento?: Record<string, InvitacionDuplaDetalle>
}

interface TarjetaCompetenciaEditorialProps {
  evento: Evento
  inscripcionInicial?: InscripcionEvento
  invitacionEnviada?: InvitacionDuplaDetalle
}

function TarjetaCompetenciaEditorial({
  evento,
  inscripcionInicial,
  invitacionEnviada,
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
        modalidadesDisponibles[0]?.code ||
        'INDIVIDUAL_M'
    )

  // Selector de compañero registrado para modalidades Dupla (solo muestra nombres)
  const [busquedaCompanero, setBusquedaCompanero] = useState('')
  const [candidatos, setCandidatos] = useState<AtletaCandidatoDupla[]>([])
  const [loadingCandidatos, setLoadingCandidatos] = useState(false)
  const [companeroSeleccionado, setCompaneroSeleccionado] =
    useState<AtletaCandidatoDupla | null>(null)

  // Bloqueo estricto anti-doble-clic
  const [isSubmitting, setIsSubmitting] = useState(false)
  const submitLockRef = useRef<boolean>(false)

  const yaInscrito = Boolean(inscripcionActual)
  const esDupla = modalidadSeleccionada.startsWith('DUPLA_')
  const tieneInvitacionPendiente = invitacionEnviada?.estado === 'PENDIENTE'

  // Buscar atletas registrados disponibles cuando selecciona modalidad Dupla
  useEffect(() => {
    if (!esDupla || yaInscrito || tieneInvitacionPendiente) return

    let active = true
    const timerId = setTimeout(async () => {
      setLoadingCandidatos(true)
      const res = await buscarAtletasParaDuplaAction(
        evento.id,
        busquedaCompanero
      )
      if (active) {
        setCandidatos(res.success ? res.atletas : [])
        setLoadingCandidatos(false)
      }
    }, 220)

    return () => {
      active = false
      clearTimeout(timerId)
    }
  }, [esDupla, yaInscrito, tieneInvitacionPendiente, evento.id, busquedaCompanero])

  const handleInscribirmeIndividual = async (e: React.FormEvent) => {
    e.preventDefault()
    if (yaInscrito || isSubmitting || submitLockRef.current) return

    // Si eligió Dupla -> enviar invitación (NO inscribir todavía)
    if (esDupla) {
      if (!companeroSeleccionado) {
        toast.error('Selecciona un atleta registrado como compañero de dupla.')
        return
      }

      submitLockRef.current = true
      setIsSubmitting(true)
      try {
        const res = await enviarInvitacionDuplaAction({
          eventoId: evento.id,
          modalidad: modalidadSeleccionada as ModalidadDupla,
          destinatarioId: companeroSeleccionado.id,
        })

        if (res.success) {
          toast.success(
            `Invitación enviada a ${companeroSeleccionado.nombres}. Quedarán inscritos cuando acepte.`,
            { duration: 4000 }
          )
          setCompaneroSeleccionado(null)
          setBusquedaCompanero('')
          router.refresh()
        } else {
          toast.error(res.error || 'No se pudo enviar la invitación.')
        }
      } catch {
        toast.error('Error de conexión enviando la invitación.')
      } finally {
        setIsSubmitting(false)
        submitLockRef.current = false
      }
      return
    }

    // Modalidad Individual -> Inscripción directa idempotente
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
      {/* Cabecera de Evento con Tags Sólidos de Alto Contraste */}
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

      {/* ESTADO A: YA ESTÁ INSCRITO */}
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
        /* ESTADO B: TIENE INVITACIÓN DE DUPLA PENDIENTE */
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
        /* ESTADO C: FORMULARIO DE INSCRIPCIÓN INDIVIDUAL O INVITACIÓN DE DUPLA */
        <form onSubmit={handleInscribirmeIndividual} className="space-y-4">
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
                    onClick={() => {
                      setModalidadSeleccionada(mod.code)
                      setCompaneroSeleccionado(null)
                    }}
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
                      {mod.tipo === 'dupla' ? 'Invitar' : 'Directa'}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* BUSCADOR / SELECTOR DE ATLETA REGISTRADO PARA DUPLAS */}
          {esDupla && (
            <div className="space-y-3 pt-2 border-t border-black/15">
              <div className="space-y-1">
                <label className="text-xs font-extrabold uppercase tracking-widest text-[#080808] block">
                  Buscar Compañero Registrado
                </label>
                <p className="text-xs text-neutral-500 leading-relaxed">
                  Al enviar la invitación aún no quedas inscrito. Ambos
                  quedarán inscritos cuando tu compañero acepte.
                </p>
              </div>

              {companeroSeleccionado ? (
                <div className="p-3.5 bg-[#080808] text-white flex items-center justify-between gap-3">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-widest text-[#02D7E5] block">
                      (Compañero Seleccionado)
                    </span>
                    <p className="text-sm font-extrabold text-white">
                      {companeroSeleccionado.nombres}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCompaneroSeleccionado(null)}
                    className="text-xs font-extrabold uppercase tracking-wider text-[#02D7E5] underline underline-offset-4 cursor-pointer"
                  >
                    Cambiar
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="relative">
                    <Search className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={busquedaCompanero}
                      onChange={(e) => setBusquedaCompanero(e.target.value)}
                      placeholder="Escribe el nombre de tu compañero..."
                      className="w-full h-13 pl-10 pr-4 bg-neutral-100 border-b-2 border-[#080808] text-base font-semibold text-[#080808] placeholder-neutral-400 focus:outline-none focus:bg-white focus:border-[#02D7E5]"
                    />
                  </div>

                  <div className="max-h-44 overflow-y-auto divide-y divide-black/10 border border-black/15 bg-white">
                    {loadingCandidatos ? (
                      <div className="p-4 flex items-center justify-center gap-2 text-xs text-neutral-500 font-bold">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Buscando atletas disponibles...</span>
                      </div>
                    ) : candidatos.length === 0 ? (
                      <div className="p-4 text-xs text-neutral-500 text-center">
                        No se encontraron atletas disponibles con ese nombre.
                        Recuerda que tu compañero debe tener cuenta registrada y
                        no estar inscrito aún en este evento.
                      </div>
                    ) : (
                      candidatos.map((atleta) => (
                        <button
                          key={atleta.id}
                          type="button"
                          onClick={() => setCompaneroSeleccionado(atleta)}
                          className="w-full px-3.5 py-3 text-left flex items-center justify-between gap-2 hover:bg-neutral-100 transition-colors cursor-pointer"
                        >
                          <span className="text-sm font-bold text-[#080808] truncate">
                            {atleta.nombres}
                          </span>
                          <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#02A8B3] shrink-0">
                            Seleccionar
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* CTA SÓLIDO */}
          <button
            type="submit"
            disabled={
              isSubmitting ||
              modalidadesDisponibles.length === 0 ||
              (esDupla && !companeroSeleccionado)
            }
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
                <Send className="w-4 h-4 text-[#02D7E5]" />
                <span>Enviar Invitación de Dupla</span>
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
  return (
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
            />
          ))}
        </div>
      )}
    </section>
  )
}
