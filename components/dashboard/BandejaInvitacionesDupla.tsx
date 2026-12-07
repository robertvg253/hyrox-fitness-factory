'use client'

import React, { useState, useRef, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import toast from 'react-hot-toast'
import {
  Check,
  X,
  ArrowRight,
  Loader2,
  Users,
  Calendar,
  AlertTriangle,
} from 'lucide-react'
import {
  EstadoInvitacionDupla,
  ModalidadDupla,
  MODALIDADES_LABELS,
} from '@/src/types'
import {
  aceptarInvitacionDuplaAction,
  rechazarInvitacionDuplaAction,
  cancelarInvitacionDuplaAction,
} from '@/app/(protected)/dashboard/actions'
import { formatFechaEvento12h } from '@/src/utils/time'

export interface InvitacionDuplaDetalle {
  id: string
  eventoId: string
  eventoNombre: string
  eventoFecha: string | null
  modalidad: ModalidadDupla
  estado: EstadoInvitacionDupla
  remitenteId: string
  remitenteNombre: string
  destinatarioId: string
  destinatarioNombre: string
  createdAt: string
}

interface BandejaInvitacionesDuplaProps {
  recibidas: InvitacionDuplaDetalle[]
  enviadas: InvitacionDuplaDetalle[]
  highlightedInvitacionId?: string | null
  /** Modo compacto para /dashboard (prioriza alerta de recibidas pendientes) */
  compact?: boolean
}

export default function BandejaInvitacionesDupla({
  recibidas,
  enviadas,
  highlightedInvitacionId,
  compact = false,
}: BandejaInvitacionesDuplaProps) {
  const router = useRouter()

  const [confirmModal, setConfirmModal] = useState<{
    tipo: 'ACEPTAR' | 'RECHAZAR'
    invitacion: InvitacionDuplaDetalle
  } | null>(null)
  const [isProcessing, setIsProcessing] = useState(false)
  const lockRef = useRef(false)

  // Bloqueo de scroll cuando el panel lateral de confirmación está abierto
  useEffect(() => {
    if (!confirmModal) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [confirmModal])

  const recibidasPendientes = recibidas.filter((i) => i.estado === 'PENDIENTE')
  const enviadasVisibles = enviadas.filter((i) => i.estado !== 'CANCELADA')

  const handleConfirmarAccion = async () => {
    if (!confirmModal || lockRef.current || isProcessing) return
    lockRef.current = true
    setIsProcessing(true)

    const { tipo, invitacion } = confirmModal

    try {
      if (tipo === 'ACEPTAR') {
        const res = await aceptarInvitacionDuplaAction(invitacion.id)
        if (res.success) {
          toast.success(
            `¡Dupla confirmada con ${invitacion.remitenteNombre} en ${invitacion.eventoNombre}!`,
            { duration: 4000 }
          )
          setConfirmModal(null)
          router.refresh()
        } else {
          toast.error(res.error || 'No se pudo aceptar la invitación.')
        }
      } else {
        const res = await rechazarInvitacionDuplaAction(invitacion.id)
        if (res.success) {
          toast.success('Invitación rechazada.')
          setConfirmModal(null)
          router.refresh()
        } else {
          toast.error(res.error || 'No se pudo rechazar la invitación.')
        }
      }
    } catch {
      toast.error('Error de conexión.')
    } finally {
      setIsProcessing(false)
      lockRef.current = false
    }
  }

  const handleCancelarEnviada = async (invitacionId: string) => {
    if (lockRef.current || isProcessing) return
    lockRef.current = true
    setIsProcessing(true)
    try {
      const res = await cancelarInvitacionDuplaAction(invitacionId)
      if (res.success) {
        toast.success('Invitación cancelada. Ya puedes invitar a otro compañero.')
        router.refresh()
      } else {
        toast.error(res.error || 'No se pudo cancelar.')
      }
    } catch {
      toast.error('Error de red.')
    } finally {
      setIsProcessing(false)
      lockRef.current = false
    }
  }

  const handleIrAInvitarOtro = (eventoId: string) => {
    const targetEl = document.getElementById(`evento-card-${eventoId}`)
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' })
    } else {
      router.push(`/dashboard/competicion#evento-card-${eventoId}`)
    }
  }

  if (compact && recibidasPendientes.length === 0 && enviadasVisibles.length === 0) {
    return null
  }

  return (
    <>
      {/* =====================================================================
          MODO COMPACTO PARA /dashboard (BLOQUE ALERTA ACENTO #02D7E5)
      ===================================================================== */}
      {compact ? (
        <div className="space-y-0">
          {recibidasPendientes.length > 0 && (
            <section className="bg-[#02D7E5] text-[#080808] px-5 py-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#080808]/80">
                  (Invitaciones de Dupla • {recibidasPendientes.length})
                </span>
                <Users className="w-5 h-5 text-[#080808]" />
              </div>

              <h2 className="font-display text-3xl font-black uppercase leading-[0.92] tracking-tight text-[#080808]">
                TIENES UNA DUPLA ESPERANDO CONFIRMACIÓN
              </h2>

              <div className="divide-y divide-black/15 border-t border-black/15">
                {recibidasPendientes.map((inv) => (
                  <div key={inv.id} className="pt-4 first:pt-4 space-y-3">
                    <div className="space-y-0.5">
                      <p className="text-sm font-extrabold text-[#080808]">
                        {inv.remitenteNombre} te invitó a competir juntos
                      </p>
                      <p className="text-xs font-semibold text-[#080808]/80">
                        {inv.eventoNombre} • {MODALIDADES_LABELS[inv.modalidad]}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmModal({ tipo: 'ACEPTAR', invitacion: inv })
                        }
                        className="h-11 bg-[#080808] hover:bg-neutral-900 text-white text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Check className="w-4 h-4 text-[#02D7E5]" />
                        <span>Aceptar</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setConfirmModal({ tipo: 'RECHAZAR', invitacion: inv })
                        }
                        className="h-11 border-2 border-[#080808] bg-transparent hover:bg-[#080808]/10 text-[#080808] text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                        <span>Rechazar</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Aviso en /dashboard si una invitación enviada fue rechazada */}
          {enviadasVisibles
            .filter((i) => i.estado === 'RECHAZADA')
            .slice(0, 2)
            .map((inv) => (
              <section
                key={inv.id}
                className="bg-[#080808] text-white border-t border-white/15 px-5 py-5 space-y-3"
              >
                <span className="text-[10px] font-extrabold uppercase tracking-widest text-red-400 block">
                  (Invitación Rechazada • {inv.eventoNombre})
                </span>
                <p className="text-xs font-semibold text-neutral-200 leading-relaxed">
                  {inv.destinatarioNombre} rechazó tu invitación. Aún no estás
                  inscrito en este evento.
                </p>
                <button
                  type="button"
                  onClick={() => handleIrAInvitarOtro(inv.eventoId)}
                  className="inline-flex items-center gap-2 px-4 h-10 bg-[#02D7E5] text-[#080808] text-xs font-extrabold uppercase tracking-wider cursor-pointer"
                >
                  <span>Invitar a otro compañero</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </section>
            ))}
        </div>
      ) : (
        /* =====================================================================
            BANDEJA COMPLETA PARA /dashboard/competicion
        ===================================================================== */
        <section className="bg-white text-[#080808] px-5 py-7 border-b border-black/15 space-y-7">
          <div className="space-y-1">
            <span className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-neutral-500 block">
              (Gestión de Equipos)
            </span>
            <h2 className="font-display text-4xl font-black uppercase leading-[0.92] tracking-tight text-[#080808]">
              INVITACIONES DE{' '}
              <span className="text-[#02A8B3]">DUPLA</span>
            </h2>
          </div>

          {/* 1. RECIBIDAS (PENDIENTES) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between pb-2 border-b-2 border-[#080808]">
              <h3 className="text-xs font-extrabold uppercase tracking-widest text-[#080808]">
                Recibidas Pendientes
              </h3>
              <span className="px-2 py-0.5 bg-[#080808] text-[#02D7E5] text-[10px] font-extrabold">
                {recibidasPendientes.length}
              </span>
            </div>

            {recibidasPendientes.length === 0 ? (
              <p className="text-xs text-neutral-500 py-2">
                No tienes invitaciones de dupla pendientes por responder.
              </p>
            ) : (
              <div className="divide-y divide-black/15">
                {recibidasPendientes.map((inv) => {
                  const isHighlighted = highlightedInvitacionId === inv.id
                  return (
                    <div
                      key={inv.id}
                      id={`invitacion-${inv.id}`}
                      className={`py-4 space-y-3.5 transition-colors ${
                        isHighlighted
                          ? 'bg-[#02D7E5]/15 px-4 border-l-4 border-[#02D7E5]'
                          : ''
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#02A8B3]">
                            ({MODALIDADES_LABELS[inv.modalidad]})
                          </span>
                          {isHighlighted && (
                            <span className="px-2 py-0.5 bg-[#080808] text-[#02D7E5] text-[10px] font-extrabold uppercase tracking-wider">
                              Invitación Directa
                            </span>
                          )}
                        </div>
                        <p className="font-display text-2xl font-bold uppercase leading-none text-[#080808]">
                          {inv.remitenteNombre}
                        </p>
                        <p className="text-xs font-semibold text-neutral-600 flex items-center gap-1.5 pt-0.5">
                          <Calendar className="w-3.5 h-3.5 text-[#080808]" />
                          <span>
                            {inv.eventoNombre} •{' '}
                            {formatFechaEvento12h(inv.eventoFecha)}
                          </span>
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmModal({ tipo: 'ACEPTAR', invitacion: inv })
                          }
                          className="h-12 bg-[#080808] hover:bg-neutral-900 text-white text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Check className="w-4 h-4 text-[#02D7E5]" />
                          <span>Aceptar</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setConfirmModal({
                              tipo: 'RECHAZAR',
                              invitacion: inv,
                            })
                          }
                          className="h-12 border-2 border-[#080808] bg-white hover:bg-neutral-100 text-[#080808] text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                          <span>Rechazar</span>
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* 2. ENVIADAS */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between pb-2 border-b-2 border-black/20">
              <h3 className="text-xs font-extrabold uppercase tracking-widest text-[#080808]">
                Invitaciones Enviadas
              </h3>
              <span className="text-xs font-bold text-neutral-500">
                {enviadasVisibles.length}
              </span>
            </div>

            {enviadasVisibles.length === 0 ? (
              <p className="text-xs text-neutral-500 py-2">
                Aún no has enviado invitaciones de dupla. Selecciona una
                modalidad Dupla en las convocatorias abiertas abajo.
              </p>
            ) : (
              <div className="divide-y divide-black/15">
                {enviadasVisibles.map((inv) => {
                  const isRechazada = inv.estado === 'RECHAZADA'
                  const isPendiente = inv.estado === 'PENDIENTE'
                  const isAceptada = inv.estado === 'ACEPTADA'
                  const isHighlighted = highlightedInvitacionId === inv.id

                  return (
                    <div
                      key={inv.id}
                      id={`invitacion-${inv.id}`}
                      className={`py-4 space-y-2.5 ${
                        isHighlighted
                          ? 'bg-[#02D7E5]/15 px-4 border-l-4 border-[#02D7E5]'
                          : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-[10px] font-extrabold uppercase tracking-widest text-neutral-500 block">
                            {inv.eventoNombre} •{' '}
                            {MODALIDADES_LABELS[inv.modalidad]}
                          </span>
                          <p className="text-sm font-extrabold text-[#080808] truncate">
                            Para: {inv.destinatarioNombre}
                          </p>
                        </div>

                        <span
                          className={`px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider shrink-0 ${
                            isAceptada
                              ? 'bg-[#02D7E5] text-[#080808]'
                              : isRechazada
                              ? 'bg-red-600 text-white'
                              : 'bg-[#080808] text-white'
                          }`}
                        >
                          {inv.estado}
                        </span>
                      </div>

                      {isPendiente && (
                        <div className="flex items-center justify-between gap-2 pt-1">
                          <span className="text-xs text-neutral-500">
                            Esperando confirmación. Aún no estás inscrito.
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCancelarEnviada(inv.id)}
                            disabled={isProcessing}
                            className="text-xs font-extrabold uppercase tracking-wider text-red-600 underline underline-offset-4 cursor-pointer shrink-0"
                          >
                            Cancelar
                          </button>
                        </div>
                      )}

                      {isAceptada && (
                        <p className="text-xs font-semibold text-neutral-700">
                          ¡Equipo confirmado! Ambos quedaron inscritos
                          oficialmente.
                        </p>
                      )}

                      {isRechazada && (
                        <div className="space-y-2.5 pt-1">
                          <p className="text-xs font-bold text-red-700 leading-relaxed">
                            {inv.destinatarioNombre} rechazó tu invitación. Aún
                            no estás inscrito en este evento.
                          </p>
                          <button
                            type="button"
                            onClick={() => handleIrAInvitarOtro(inv.eventoId)}
                            className="inline-flex items-center gap-2 px-4 h-10 bg-[#080808] hover:bg-neutral-900 text-white text-xs font-extrabold uppercase tracking-wider cursor-pointer"
                          >
                            <span>Invitar a otro compañero</span>
                            <ArrowRight className="w-3.5 h-3.5 text-[#02D7E5]" />
                          </button>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* =====================================================================
          PANEL LATERAL DERECHO DE CONFIRMACIÓN (NUNCA POPUP CENTRADO)
      ===================================================================== */}
      {confirmModal && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/75"
          onClick={() => !isProcessing && setConfirmModal(null)}
          role="dialog"
          aria-modal="true"
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            className="h-full w-full max-w-md bg-white text-[#080808] flex flex-col border-l-4 border-[#02D7E5] animate-in slide-in-from-right duration-200"
          >
            <div className="bg-[#080808] text-white px-6 py-6 flex items-start justify-between gap-4">
              <div className="space-y-1">
                <span className="text-[11px] font-extrabold uppercase tracking-widest text-[#02D7E5] block">
                  (Confirmación Obligatoria)
                </span>
                <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-white">
                  {confirmModal.tipo === 'ACEPTAR'
                    ? 'ACEPTAR INVITACIÓN'
                    : 'RECHAZAR INVITACIÓN'}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => !isProcessing && setConfirmModal(null)}
                aria-label="Cerrar confirmación"
                className="w-10 h-10 bg-white/10 hover:bg-[#02D7E5] hover:text-[#080808] text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 px-6 py-8 space-y-6">
              {confirmModal.tipo === 'ACEPTAR' ? (
                <>
                  <p className="text-base font-bold text-[#080808] leading-relaxed">
                    ¿Estás seguro que quieres aceptar la invitación de{' '}
                    <span className="underline decoration-[#02D7E5] decoration-2 underline-offset-4">
                      {confirmModal.invitacion.remitenteNombre}
                    </span>{' '}
                    para competir juntos en{' '}
                    <span className="underline decoration-[#02D7E5] decoration-2 underline-offset-4">
                      {confirmModal.invitacion.eventoNombre}
                    </span>
                    ?
                  </p>

                  <div className="p-4 bg-neutral-100 border-l-4 border-[#080808] space-y-1.5 text-xs text-neutral-700">
                    <p className="font-extrabold uppercase tracking-wider text-[#080808]">
                      Modalidad:{' '}
                      {MODALIDADES_LABELS[confirmModal.invitacion.modalidad]}
                    </p>
                    <p>
                      Al confirmar, ambos quedarán inscritos oficialmente bajo
                      el mismo equipo en este evento.
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="w-6 h-6 text-red-600 shrink-0 mt-0.5" />
                    <p className="text-base font-bold text-[#080808] leading-relaxed">
                      ¿Estás seguro que quieres rechazar la invitación de{' '}
                      <span className="underline decoration-red-500 decoration-2 underline-offset-4">
                        {confirmModal.invitacion.remitenteNombre}
                      </span>
                      ?
                    </p>
                  </div>

                  <p className="text-xs text-neutral-600 leading-relaxed">
                    La invitación quedará marcada como rechazada y ninguno de
                    los dos quedará inscrito en{' '}
                    <strong className="text-[#080808]">
                      {confirmModal.invitacion.eventoNombre}
                    </strong>
                    .
                  </p>
                </>
              )}
            </div>

            <div className="px-6 py-4 bg-[#080808] flex items-center gap-3">
              <button
                type="button"
                onClick={() => setConfirmModal(null)}
                disabled={isProcessing}
                className="px-5 h-12 border border-white/25 text-white hover:border-white text-xs font-extrabold uppercase tracking-wider cursor-pointer disabled:opacity-40"
              >
                Cancelar
              </button>

              <button
                type="button"
                onClick={handleConfirmarAccion}
                disabled={isProcessing}
                className={`flex-1 h-12 text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 ${
                  confirmModal.tipo === 'ACEPTAR'
                    ? 'bg-[#02D7E5] hover:bg-[#02D7E5]/90 text-[#080808]'
                    : 'bg-red-600 hover:bg-red-500 text-white'
                }`}
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Procesando...</span>
                  </>
                ) : confirmModal.tipo === 'ACEPTAR' ? (
                  <>
                    <Check className="w-4 h-4 stroke-[3]" />
                    <span>Confirmar y Aceptar</span>
                  </>
                ) : (
                  <>
                    <X className="w-4 h-4 stroke-[3]" />
                    <span>Sí, Rechazar</span>
                  </>
                )}
              </button>
            </div>
          </aside>
        </div>
      )}
    </>
  )
}
