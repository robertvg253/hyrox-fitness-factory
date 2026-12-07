'use client'

import React, { useState, useRef, useEffect } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import toast from 'react-hot-toast'
import {
  Check,
  X,
  ArrowRight,
  Loader2,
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
import BottomSheetEditorial from './BottomSheetEditorial'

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
  origen?: 'dashboard' | 'competicion'
}

/**
 * Bandeja de Invitaciones de Dupla — Reutilizable en /dashboard y /dashboard/competicion.
 * Las confirmaciones de Aceptar, Rechazar y Cancelar utilizan Bottom Sheets mobile-first (~45%-50% de altura).
 */
export default function BandejaInvitacionesDupla({
  recibidas,
  enviadas,
  highlightedInvitacionId,
  origen,
}: BandejaInvitacionesDuplaProps) {
  const router = useRouter()
  const pathname = usePathname()
  const esDashboardInicio =
    origen === 'dashboard' || (!origen && pathname === '/dashboard')

  const [isConfirmOpen, setIsConfirmOpen] = useState(false)
  const [confirmSheet, setConfirmSheet] = useState<{
    tipo: 'ACEPTAR' | 'RECHAZAR' | 'CANCELAR'
    invitacion: InvitacionDuplaDetalle
  } | null>(null)
  const [isProcessing, setIsProcessing] = useState(false)
  const lockRef = useRef(false)
  const scrolledHighlightRef = useRef<string | null>(null)

  const abrirConfirmSheet = (
    tipo: 'ACEPTAR' | 'RECHAZAR' | 'CANCELAR',
    invitacion: InvitacionDuplaDetalle
  ) => {
    setConfirmSheet({ tipo, invitacion })
    setIsConfirmOpen(true)
  }

  const cerrarConfirmSheet = () => {
    if (!isProcessing) setIsConfirmOpen(false)
  }

  useEffect(() => {
    if (
      !highlightedInvitacionId ||
      scrolledHighlightRef.current === highlightedInvitacionId
    ) {
      return
    }
    const el = document.getElementById(`invitacion-${highlightedInvitacionId}`)
    if (el) {
      scrolledHighlightRef.current = highlightedInvitacionId
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [highlightedInvitacionId])

  const recibidasPendientes = recibidas.filter((i) => i.estado === 'PENDIENTE')
  const enviadasVisibles = enviadas.filter((i) => i.estado !== 'CANCELADA')

  const handleConfirmarAccion = async () => {
    if (!confirmSheet || lockRef.current || isProcessing) return
    lockRef.current = true
    setIsProcessing(true)

    const { tipo, invitacion } = confirmSheet

    try {
      if (tipo === 'ACEPTAR') {
        const res = await aceptarInvitacionDuplaAction(invitacion.id)
        if (res.success) {
          toast.success(
            `¡Dupla confirmada con ${invitacion.remitenteNombre} en ${invitacion.eventoNombre}!`,
            { duration: 4000 }
          )
          setIsConfirmOpen(false)
          router.refresh()
        } else {
          toast.error(res.error || 'No se pudo aceptar la invitación.')
        }
      } else if (tipo === 'RECHAZAR') {
        const res = await rechazarInvitacionDuplaAction(invitacion.id)
        if (res.success) {
          toast.success('Invitación rechazada.')
          setIsConfirmOpen(false)
          router.refresh()
        } else {
          toast.error(res.error || 'No se pudo rechazar la invitación.')
        }
      } else {
        const res = await cancelarInvitacionDuplaAction(invitacion.id)
        if (res.success) {
          toast.success(
            'Invitación cancelada. Ya puedes invitar a otro compañero en este evento.'
          )
          setIsConfirmOpen(false)
          router.refresh()
        } else {
          toast.error(res.error || 'No se pudo cancelar la invitación.')
        }
      }
    } catch {
      toast.error('Error de conexión.')
    } finally {
      setIsProcessing(false)
      lockRef.current = false
    }
  }

  const handleInvitarOtroEnEvento = (
    eventoId: string,
    modalidad: ModalidadDupla
  ) => {
    if (esDashboardInicio) {
      router.push(
        `/dashboard/competicion?reinvitarEvento=${encodeURIComponent(
          eventoId
        )}&modalidad=${encodeURIComponent(modalidad)}#evento-card-${eventoId}`
      )
      return
    }

    // En /dashboard/competicion: abrir directamente el Bottom Sheet de selección de compañero en ese evento
    if (typeof window !== 'undefined') {
      const targetEl = document.getElementById(`evento-card-${eventoId}`)
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }
      window.dispatchEvent(
        new CustomEvent('hyrox:abrir-sheet-dupla', {
          detail: { eventoId, modalidad },
        })
      )
    }
  }

  // Si no tiene ninguna invitación recibida ni enviada, omitir ruido innecesario
  if (recibidasPendientes.length === 0 && enviadasVisibles.length === 0) {
    return null
  }

  return (
    <>
      <section className="bg-white text-[#080808] px-5 py-7 border-b-2 border-black/15 space-y-7">
        <div className="space-y-1">
          <span className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-neutral-500 block">
            (Equipos por Evento)
          </span>
          <h2 className="font-display text-4xl font-black uppercase leading-[0.92] tracking-tight text-[#080808]">
            INVITACIONES DE <span className="text-[#02A8B3]">DUPLA</span>
          </h2>
        </div>

        {/* 1. RECIBIDAS PENDIENTES */}
        {recibidasPendientes.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between pb-2 border-b-2 border-[#080808]">
              <h3 className="text-xs font-extrabold uppercase tracking-widest text-[#080808]">
                Recibidas Pendientes
              </h3>
              <span className="px-2 py-0.5 bg-[#080808] text-[#02D7E5] text-[10px] font-extrabold">
                {recibidasPendientes.length}
              </span>
            </div>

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
                        onClick={() => abrirConfirmSheet('ACEPTAR', inv)}
                        className="h-12 bg-[#080808] hover:bg-neutral-900 text-white text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Check className="w-4 h-4 text-[#02D7E5]" />
                        <span>Aceptar</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => abrirConfirmSheet('RECHAZAR', inv)}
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
          </div>
        )}

        {/* 2. ENVIADAS */}
        {enviadasVisibles.length > 0 && (
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between pb-2 border-b-2 border-black/20">
              <h3 className="text-xs font-extrabold uppercase tracking-widest text-[#080808]">
                Invitaciones Enviadas
              </h3>
              <span className="text-xs font-bold text-neutral-500">
                {enviadasVisibles.length}
              </span>
            </div>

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
                          onClick={() => abrirConfirmSheet('CANCELAR', inv)}
                          disabled={isProcessing}
                          className="text-xs font-extrabold uppercase tracking-wider text-red-600 underline underline-offset-4 cursor-pointer shrink-0"
                        >
                          Cancelar
                        </button>
                      </div>
                    )}

                    {isAceptada && (
                      <p className="text-xs font-semibold text-neutral-700">
                        ¡Equipo confirmado! Ambos quedaron inscritos en este
                        evento.
                      </p>
                    )}

                    {isRechazada && (
                      <div className="space-y-2.5 pt-1">
                        <p className="text-xs font-bold text-red-700 leading-relaxed">
                          {inv.destinatarioNombre} rechazó tu invitación. Aún no
                          estás inscrito en este evento.
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            handleInvitarOtroEnEvento(
                              inv.eventoId,
                              inv.modalidad
                            )
                          }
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
          </div>
        )}
      </section>

      {/* =====================================================================
          BOTTOM SHEET DE CONFIRMACIÓN DE ACEPTAR / RECHAZAR (~45%-50% ALTURA)
      ===================================================================== */}
      <BottomSheetEditorial
        isOpen={isConfirmOpen}
        onClose={cerrarConfirmSheet}
        disabledClose={isProcessing}
        heightClass="min-h-[45dvh] max-h-[52dvh]"
        eyebrow="(Confirmación de Dupla)"
        title={
          confirmSheet?.tipo === 'ACEPTAR'
            ? 'ACEPTAR INVITACIÓN'
            : confirmSheet?.tipo === 'CANCELAR'
            ? 'CANCELAR INVITACIÓN'
            : 'RECHAZAR INVITACIÓN'
        }
        footer={
          confirmSheet && (
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={cerrarConfirmSheet}
                disabled={isProcessing}
                className="px-5 h-12 border border-white/25 text-white hover:border-white text-xs font-extrabold uppercase tracking-wider cursor-pointer disabled:opacity-40"
              >
                Volver
              </button>

              <button
                type="button"
                onClick={handleConfirmarAccion}
                disabled={isProcessing}
                className={`flex-1 h-12 text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 ${
                  confirmSheet.tipo === 'ACEPTAR'
                    ? 'bg-[#02D7E5] hover:bg-[#02D7E5]/90 text-[#080808]'
                    : 'bg-red-600 hover:bg-red-500 text-white'
                }`}
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Procesando...</span>
                  </>
                ) : confirmSheet.tipo === 'ACEPTAR' ? (
                  <>
                    <Check className="w-4 h-4 stroke-[3]" />
                    <span>Confirmar y Aceptar</span>
                  </>
                ) : confirmSheet.tipo === 'CANCELAR' ? (
                  <>
                    <X className="w-4 h-4 stroke-[3]" />
                    <span>Sí, Cancelar</span>
                  </>
                ) : (
                  <>
                    <X className="w-4 h-4 stroke-[3]" />
                    <span>Sí, Rechazar</span>
                  </>
                )}
              </button>
            </div>
          )
        }
      >
        {confirmSheet?.tipo === 'ACEPTAR' && (
          <div className="space-y-4">
            <p className="text-base font-bold text-[#080808] leading-relaxed">
              ¿Estás seguro que quieres aceptar la invitación de{' '}
              <span className="underline decoration-[#02D7E5] decoration-2 underline-offset-4">
                {confirmSheet.invitacion.remitenteNombre}
              </span>{' '}
              para{' '}
              <span className="underline decoration-[#02D7E5] decoration-2 underline-offset-4">
                {confirmSheet.invitacion.eventoNombre}
              </span>
              ?
            </p>

            <div className="p-3.5 bg-neutral-100 border-l-4 border-[#080808] space-y-1 text-xs text-neutral-700">
              <p className="font-extrabold uppercase tracking-wider text-[#080808]">
                {MODALIDADES_LABELS[confirmSheet.invitacion.modalidad]}
              </p>
              <p>
                Ambos quedarán inscritos oficialmente bajo el mismo equipo para
                este evento.
              </p>
            </div>
          </div>
        )}

        {confirmSheet?.tipo === 'RECHAZAR' && (
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-6 h-6 text-red-600 shrink-0 mt-0.5" />
              <p className="text-base font-bold text-[#080808] leading-relaxed">
                ¿Estás seguro que quieres rechazar la invitación de{' '}
                <span className="underline decoration-red-500 decoration-2 underline-offset-4">
                  {confirmSheet.invitacion.remitenteNombre}
                </span>
                ?
              </p>
            </div>

            <p className="text-xs text-neutral-600 leading-relaxed">
              La invitación para{' '}
              <strong className="text-[#080808]">
                {confirmSheet.invitacion.eventoNombre}
              </strong>{' '}
              quedará rechazada y ninguno de los dos quedará inscrito.
            </p>
          </div>
        )}

        {confirmSheet?.tipo === 'CANCELAR' && (
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-6 h-6 text-red-600 shrink-0 mt-0.5" />
              <p className="text-base font-bold text-[#080808] leading-relaxed">
                ¿Estás seguro que quieres cancelar la invitación enviada a{' '}
                <span className="underline decoration-red-500 decoration-2 underline-offset-4">
                  {confirmSheet.invitacion.destinatarioNombre}
                </span>
                ?
              </p>
            </div>

            <p className="text-xs text-neutral-600 leading-relaxed">
              Al cancelar podrás invitar a otro compañero o inscribirte de forma
              individual en{' '}
              <strong className="text-[#080808]">
                {confirmSheet.invitacion.eventoNombre}
              </strong>
              .
            </p>
          </div>
        )}
      </BottomSheetEditorial>
    </>
  )
}
