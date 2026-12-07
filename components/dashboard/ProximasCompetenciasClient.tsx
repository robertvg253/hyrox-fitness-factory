'use client'

import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react'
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
  X,
} from 'lucide-react'
import {
  Evento,
  InscripcionEvento,
  ModalidadDupla,
  ModalidadEvento,
  MODALIDADES_EVENTO,
  MODALIDADES_LABELS,
  SEXO_ATLETA_LABELS,
  SexoAtleta,
} from '@/src/types'
import {
  modalidadPermitidaParaSexo,
  obtenerSexoCompaneroRequerido,
} from '@/src/lib/sexo-rules'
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
  companerosPorEvento?: Record<string, AtletaCandidatoDupla[]>
  sexoAtleta: SexoAtleta | null
  reinvitarEventoId?: string | null
  reinvitarModalidad?: string | null
}

function normalizarTexto(raw: string): string {
  return (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

interface TarjetaCompetenciaEditorialProps {
  evento: Evento
  inscripcionInicial?: InscripcionEvento
  invitacionEnviada?: InvitacionDuplaDetalle
  sexoAtleta: SexoAtleta | null
  onAbrirSheetDupla: (evento: Evento, modalidad: ModalidadDupla) => void
}

function TarjetaCompetenciaEditorial({
  evento,
  inscripcionInicial,
  invitacionEnviada,
  sexoAtleta,
  onAbrirSheetDupla,
}: TarjetaCompetenciaEditorialProps) {
  const router = useRouter()

  const modalidadesDelEvento = MODALIDADES_EVENTO.filter((m) =>
    Array.isArray(evento.modalidades_activas) &&
    evento.modalidades_activas.length > 0
      ? evento.modalidades_activas.includes(m.code)
      : true
  )

  // Filtrado estricto de modalidades según sexo competitivo del atleta ('M' o 'F')
  const modalidadesDisponibles = sexoAtleta
    ? modalidadesDelEvento.filter((m) =>
        modalidadPermitidaParaSexo(sexoAtleta, m.code)
      )
    : []

  const [inscripcionActual, setInscripcionActual] = useState<
    InscripcionEvento | undefined
  >(inscripcionInicial)

  // Sincronizar inmediatamente cuando el servidor refresca (ej. tras aceptar invitación de dupla)
  useEffect(() => {
    setInscripcionActual(inscripcionInicial)
  }, [inscripcionInicial])
  const [modalidadSeleccionada, setModalidadSeleccionada] =
    useState<ModalidadEvento>(
      inscripcionInicial?.modalidad ||
        modalidadesDisponibles.find((m) => m.tipo === 'individual')?.code ||
        modalidadesDisponibles[0]?.code ||
        (sexoAtleta === 'F' ? 'INDIVIDUAL_F' : 'INDIVIDUAL_M')
    )

  useEffect(() => {
    if (
      !inscripcionActual &&
      modalidadesDisponibles.length > 0 &&
      !modalidadesDisponibles.some((m) => m.code === modalidadSeleccionada)
    ) {
      setModalidadSeleccionada(
        modalidadesDisponibles.find((m) => m.tipo === 'individual')?.code ||
          modalidadesDisponibles[0].code
      )
    }
  }, [sexoAtleta, inscripcionActual, modalidadesDisponibles, modalidadSeleccionada])

  const [isSubmitting, setIsSubmitting] = useState(false)
  const submitLockRef = useRef<boolean>(false)

  const yaInscrito = Boolean(
    inscripcionActual && inscripcionActual.estado !== 'CANCELADA'
  )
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
        if (res.alreadyRegistered && res.data) {
          setInscripcionActual(res.data)
          router.refresh()
        }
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
      ) : !sexoAtleta ? (
        /* ESTADO C0: ATLETA HISTÓRICO SIN SEXO DEFINIDO AÚN */
        <div className="p-4 bg-neutral-100 border-l-4 border-[#080808] space-y-1.5">
          <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#080808] block">
            (Categoría Competitiva Pendiente)
          </span>
          <p className="text-xs font-semibold text-neutral-700 leading-relaxed">
            Selecciona arriba si compites en categoría{' '}
            <strong className="text-[#080808]">Hombre</strong> o{' '}
            <strong className="text-[#080808]">Mujer</strong> para habilitar tus
            modalidades oficiales en este evento.
          </p>
        </div>
      ) : (
        /* ESTADO C: SELECCIÓN DE MODALIDAD (FILTRADA ESTRICTAMENTE POR SEXO) */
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
  companerosPorEvento,
  sexoAtleta,
  reinvitarEventoId = null,
  reinvitarModalidad = null,
}: ProximasCompetenciasClientProps) {
  const router = useRouter()

  // Estado del Bottom Sheet en 2 etapas (Etapa 1: 68% sin teclado -> Etapa 2: 94% al enfocar buscador)
  const [isSheetOpen, setIsSheetOpen] = useState(false)
  const [sheetDupla, setSheetDupla] = useState<{
    evento: Evento
    modalidad: ModalidadDupla
  } | null>(null)

  const [busquedaCompanero, setBusquedaCompanero] = useState('')
  const [isSearchFocused, setIsSearchFocused] = useState(false)
  const [candidatosRemotos, setCandidatosRemotos] = useState<
    AtletaCandidatoDupla[]
  >([])
  const [loadingCandidatos, setLoadingCandidatos] = useState(false)
  const [companeroSeleccionado, setCompaneroSeleccionado] =
    useState<AtletaCandidatoDupla | null>(null)
  const [isSendingInvite, setIsSendingInvite] = useState(false)
  const sendLockRef = useRef(false)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const blurTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const autoReinvitarHandledRef = useRef<string | null>(null)

  const abrirSheetDupla = useCallback(
    (evento: Evento, modalidad: ModalidadDupla) => {
      if (blurTimerRef.current) clearTimeout(blurTimerRef.current)
      setBusquedaCompanero('')
      setIsSearchFocused(false)
      setCompaneroSeleccionado(null)
      setCandidatosRemotos([])
      setSheetDupla({ evento, modalidad })
      setIsSheetOpen(true)
    },
    []
  )

  const cerrarSheetDupla = useCallback(() => {
    if (isSendingInvite) return
    if (blurTimerRef.current) clearTimeout(blurTimerRef.current)
    searchInputRef.current?.blur()
    setIsSearchFocused(false)
    setIsSheetOpen(false)
  }, [isSendingInvite])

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

  // Auto-abrir el Bottom Sheet de selección de compañero al llegar desde /dashboard?reinvitarEvento=<evento_id>
  useEffect(() => {
    if (
      !reinvitarEventoId ||
      !sexoAtleta ||
      autoReinvitarHandledRef.current === reinvitarEventoId
    ) {
      return
    }

    const ev = eventosAbiertos.find((x) => x.id === reinvitarEventoId)
    if (!ev) return

    const ins = misInscripcionesMap[ev.id]
    const yaInscritoEv = Boolean(ins && ins.estado !== 'CANCELADA')
    const tienePendienteEv =
      misInvitacionesEnviadasPorEvento[ev.id]?.estado === 'PENDIENTE'
    if (yaInscritoEv || tienePendienteEv) {
      autoReinvitarHandledRef.current = reinvitarEventoId
      return
    }

    const modsActivas =
      Array.isArray(ev.modalidades_activas) && ev.modalidades_activas.length > 0
        ? ev.modalidades_activas
        : MODALIDADES_EVENTO.map((m) => m.code)

    const modalidadesDuplaPermitidas = MODALIDADES_EVENTO.filter(
      (m) =>
        m.tipo === 'dupla' &&
        modsActivas.includes(m.code) &&
        modalidadPermitidaParaSexo(sexoAtleta, m.code)
    ).map((m) => m.code as ModalidadDupla)

    if (modalidadesDuplaPermitidas.length === 0) return

    const modalidadObjetivo: ModalidadDupla =
      reinvitarModalidad &&
      modalidadesDuplaPermitidas.includes(reinvitarModalidad as ModalidadDupla)
        ? (reinvitarModalidad as ModalidadDupla)
        : modalidadesDuplaPermitidas[0]

    autoReinvitarHandledRef.current = reinvitarEventoId

    const timer = setTimeout(() => {
      const targetEl = document.getElementById(`evento-card-${ev.id}`)
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }
      abrirSheetDupla(ev, modalidadObjetivo)
    }, 120)

    return () => clearTimeout(timer)
  }, [
    reinvitarEventoId,
    reinvitarModalidad,
    sexoAtleta,
    eventosAbiertos,
    misInscripcionesMap,
    misInvitacionesEnviadasPorEvento,
    abrirSheetDupla,
  ])

  // Fallback remoto solo si no llegaron precargados companerosPorEvento desde el Server Component
  const tienePrecargaLocal = Boolean(
    sheetDupla && companerosPorEvento && companerosPorEvento[sheetDupla.evento.id]
  )

  useEffect(() => {
    if (!isSheetOpen || !sheetDupla || tienePrecargaLocal) return

    let active = true
    const timerId = setTimeout(async () => {
      setLoadingCandidatos(true)
      const res = await buscarAtletasParaDuplaAction(
        sheetDupla.evento.id,
        busquedaCompanero,
        sheetDupla.modalidad
      )
      if (active) {
        setCandidatosRemotos(res.success ? res.atletas : [])
        setLoadingCandidatos(false)
      }
    }, 180)

    return () => {
      active = false
      clearTimeout(timerId)
    }
  }, [isSheetOpen, sheetDupla, busquedaCompanero, tienePrecargaLocal])

  const sexoCompaneroRequerido = sheetDupla
    ? obtenerSexoCompaneroRequerido(sexoAtleta, sheetDupla.modalidad)
    : null

  // Filtrado instantáneo por sexo requerido + búsqueda insensible a mayúsculas y tildes por nombre o correo
  const candidatosVisibles = useMemo(() => {
    if (!sheetDupla || !sexoCompaneroRequerido) return []
    const baseList = tienePrecargaLocal
      ? companerosPorEvento![sheetDupla.evento.id] || []
      : candidatosRemotos

    const compatibles = baseList.filter(
      (atleta) => atleta.sexo === sexoCompaneroRequerido
    )

    const q = normalizarTexto(busquedaCompanero)
    if (!q) return compatibles

    return compatibles.filter((atleta) => {
      const nombreNorm = normalizarTexto(atleta.nombres)
      const emailNorm = normalizarTexto(atleta.email)
      return nombreNorm.includes(q) || emailNorm.includes(q)
    })
  }, [
    sheetDupla,
    sexoCompaneroRequerido,
    tienePrecargaLocal,
    companerosPorEvento,
    candidatosRemotos,
    busquedaCompanero,
  ])

  const handleSeleccionarCandidato = (atleta: AtletaCandidatoDupla) => {
    if (blurTimerRef.current) clearTimeout(blurTimerRef.current)
    searchInputRef.current?.blur()
    setIsSearchFocused(false)
    setCompaneroSeleccionado(atleta)
  }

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
        setIsSearchFocused(false)
        setIsSheetOpen(false)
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
                sexoAtleta={sexoAtleta}
                onAbrirSheetDupla={abrirSheetDupla}
              />
            ))}
          </div>
        )}
      </section>

      {/* =====================================================================
          BOTTOM SHEET PROGRESIVO EN 2 ETAPAS (68% SIN TECLADO -> 94% AL BUSCAR)
      ===================================================================== */}
      <BottomSheetEditorial
        isOpen={isSheetOpen}
        onClose={cerrarSheetDupla}
        disabledClose={isSendingInvite}
        initialHeightRatio={0.68}
        expandedHeightRatio={0.94}
        expanded={isSearchFocused && !companeroSeleccionado}
        bodyScrollable={false}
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
              onClick={cerrarSheetDupla}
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
        <div className="flex flex-col flex-1 min-h-0">
          {/* Banner informativo colapsable al enfocar el buscador para maximizar espacio sobre el teclado */}
          <div
            className={`transition-all duration-200 overflow-hidden shrink-0 ${
              isSearchFocused && !companeroSeleccionado
                ? 'max-h-0 opacity-0 mb-0'
                : 'max-h-24 opacity-100 mb-3.5'
            }`}
          >
            <p className="text-xs text-neutral-600 leading-relaxed border-l-2 border-[#02D7E5] pl-3">
              Al enviar la invitación aún no quedas inscrito. Ambos quedarán
              inscritos en este evento únicamente cuando tu compañero acepte.
            </p>
          </div>

          {companeroSeleccionado ? (
            <div className="p-4 bg-[#080808] text-white flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0 space-y-1">
                <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#02D7E5] block">
                  (Compañero Seleccionado)
                </span>
                <p className="font-display text-2xl font-bold uppercase leading-none text-white truncate">
                  {companeroSeleccionado.nombres}
                </p>
                {companeroSeleccionado.email && (
                  <p className="text-xs text-zinc-400 truncate">
                    {companeroSeleccionado.email}
                  </p>
                )}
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
            <div className="flex flex-col flex-1 min-h-0 gap-3">
              {/* Input de búsqueda fijo en la parte superior (SIN autoFocus, 16px anti-zoom iOS) */}
              <div className="relative shrink-0">
                <Search className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  inputMode="search"
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  value={busquedaCompanero}
                  onChange={(e) => setBusquedaCompanero(e.target.value)}
                  onFocus={() => {
                    if (blurTimerRef.current) clearTimeout(blurTimerRef.current)
                    setIsSearchFocused(true)
                  }}
                  onBlur={() => {
                    blurTimerRef.current = setTimeout(() => {
                      setIsSearchFocused(false)
                    }, 160)
                  }}
                  placeholder="Buscar por nombre o correo..."
                  className="w-full h-12 pl-10 pr-10 bg-neutral-100 border-b-2 border-[#080808] text-base font-semibold text-[#080808] placeholder:text-neutral-400 focus:outline-none focus:bg-white focus:border-[#02D7E5]"
                />
                {busquedaCompanero && (
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setBusquedaCompanero('')}
                    aria-label="Limpiar búsqueda"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-500 hover:text-[#080808] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Lista de sugerencias scrollable justo debajo del input */}
              <div className="flex-1 min-h-[160px] overflow-y-auto overscroll-contain divide-y divide-black/10 border-t border-b border-black/15">
                {loadingCandidatos && !tienePrecargaLocal ? (
                  <div className="py-8 flex items-center justify-center gap-2 text-xs text-neutral-500 font-bold">
                    <Loader2 className="w-4 h-4 animate-spin text-[#080808]" />
                    <span>Buscando atletas disponibles...</span>
                  </div>
                ) : candidatosVisibles.length === 0 ? (
                  <div className="py-8 px-3 text-xs text-neutral-500 text-center leading-relaxed">
                    No se encontraron atletas disponibles en categoría{' '}
                    <strong className="text-[#080808]">
                      {sexoCompaneroRequerido
                        ? SEXO_ATLETA_LABELS[sexoCompaneroRequerido]
                        : 'compatible'}
                    </strong>
                    . Tu compañero debe tener cuenta registrada, categoría
                    definida y no estar inscrito todavía en este evento.
                  </div>
                ) : (
                  candidatosVisibles.map((atleta) => (
                    <button
                      key={atleta.id}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleSeleccionarCandidato(atleta)}
                      className="w-full py-3 px-2 text-left flex items-center justify-between gap-2.5 hover:bg-neutral-100 active:bg-neutral-200 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0 flex-1">
                        <span className="text-base font-bold text-[#080808] block truncate leading-tight">
                          {atleta.nombres}
                        </span>
                        {atleta.email && (
                          <span className="text-xs text-zinc-500 block truncate mt-0.5">
                            {atleta.email}
                          </span>
                        )}
                      </div>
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
