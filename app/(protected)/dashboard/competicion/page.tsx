import { createClient } from '@/src/utils/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { Trophy, Flame, Clock, ArrowRight } from 'lucide-react'
import ProximasCompetenciasClient from '@/components/dashboard/ProximasCompetenciasClient'
import BandejaInvitacionesDupla from '@/components/dashboard/BandejaInvitacionesDupla'
import { obtenerDatosPortalAtleta } from '@/src/lib/atleta-data'
import { formatMsToTime, formatHora12h } from '@/src/utils/time'

export const dynamic = 'force-dynamic'
export const revalidate = 0

interface CompeticionPageProps {
  searchParams?: Promise<{ invitacion?: string }>
}

export default async function CompeticionPage({
  searchParams,
}: CompeticionPageProps) {
  const resolvedSearch = searchParams ? await searchParams : {}
  const highlightedInvitacionId = resolvedSearch?.invitacion || null

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const datos = await obtenerDatosPortalAtleta(user.id)
  const { asignacionActiva } = datos

  return (
    <main className="flex flex-col">
      {/* =====================================================================
          BLOQUE 1: HERO EDITORIAL NEGRO PURO — ESTADO DE PISTA Y COMPETICIÓN
      ===================================================================== */}
      <section className="relative bg-[#080808] text-white overflow-hidden border-b border-white/15">
        <div
          className="absolute inset-0 bg-cover bg-center opacity-30 pointer-events-none"
          style={{ backgroundImage: `url('/images/admin-bg.png')` }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#080808]/60 via-[#080808]/80 to-[#080808] pointer-events-none" />

        <div className="relative z-10 px-5 pt-6 pb-8 space-y-6">
          <div className="space-y-2">
            <span className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#02D7E5] block">
              (Calendario Multi-Evento)
            </span>
            <h1 className="font-display text-5xl font-black uppercase leading-[0.92] tracking-tight text-white">
              CENTRO DE <span className="text-[#02D7E5]">COMPETICIÓN</span>
            </h1>
            <p className="text-xs text-neutral-300 leading-relaxed max-w-sm">
              Inscríbete en próximos eventos, gestiona tus duplas y consulta los
              rankings oficiales en milisegundos.
            </p>
          </div>

          {/* Asignación de Pista Activa (directa sobre negro, sin caja anidada) */}
          <div className="pt-4 border-t border-white/15 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-neutral-400">
                (Asignación de Pista)
              </span>
              {asignacionActiva.modalidadLabel && (
                <span className="px-2 py-0.5 bg-white/10 text-[#02D7E5] text-[10px] font-extrabold uppercase tracking-wider">
                  {asignacionActiva.modalidadLabel}
                </span>
              )}
            </div>

            <div className="flex items-end justify-between gap-4">
              <div className="space-y-1">
                {asignacionActiva.heatAsignado ? (
                  <div className="flex items-center gap-2">
                    <Flame className="w-6 h-6 text-[#02D7E5] shrink-0" />
                    <h2 className="font-display text-3xl font-black uppercase leading-none text-white">
                      {asignacionActiva.heatAsignado}
                    </h2>
                  </div>
                ) : (
                  <h2 className="font-display text-2xl font-bold uppercase leading-none text-neutral-400">
                    Tanda pendiente de asignación
                  </h2>
                )}

                {asignacionActiva.salidaAsignada && (
                  <p className="text-xs font-bold text-[#02D7E5] flex items-center gap-1.5 pt-0.5">
                    <Clock className="w-3.5 h-3.5" />
                    <span>
                      Hora de salida:{' '}
                      {formatHora12h(asignacionActiva.salidaAsignada)}
                    </span>
                  </p>
                )}

                {asignacionActiva.partnerNombres && (
                  <p className="text-xs text-neutral-300">
                    Compañero:{' '}
                    <strong className="text-white">
                      {asignacionActiva.partnerNombres}
                    </strong>
                  </p>
                )}
              </div>

              {asignacionActiva.dorsal && (
                <div className="text-right shrink-0">
                  <span className="text-[10px] font-extrabold uppercase tracking-widest text-neutral-400 block">
                    Dorsal
                  </span>
                  <span className="font-mono text-2xl font-black text-[#02D7E5]">
                    #{asignacionActiva.dorsal}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          BLOQUE 2: BANDEJA COMPLETA DE INVITACIONES DE DUPLA
          (Destaca automáticamente ?invitacion=...)
      ===================================================================== */}
      <BandejaInvitacionesDupla
        recibidas={datos.invitacionesRecibidas}
        enviadas={datos.invitacionesEnviadas}
        highlightedInvitacionId={highlightedInvitacionId}
      />

      {/* =====================================================================
          BLOQUE 3: PRÓXIMAS CONVOCATORIAS ABIERTAS Y FUTURAS
      ===================================================================== */}
      <ProximasCompetenciasClient
        eventosAbiertos={datos.eventosAbiertosFuturos}
        misInscripcionesMap={datos.misInscripcionesMap}
        misInvitacionesEnviadasPorEvento={datos.invitacionesEnviadasPorEvento}
      />

      {/* =====================================================================
          BLOQUE 4: LEADERBOARDS OFICIALES EN ACENTO #02D7E5
      ===================================================================== */}
      {datos.eventoConRankingReciente && (
        <section className="bg-[#02D7E5] text-[#080808] px-5 py-7 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#080808]/80">
              (Rankings & Histórico)
            </span>
            <Trophy className="w-5 h-5 text-[#080808]" />
          </div>

          <h2 className="font-display text-4xl font-black uppercase leading-[0.92] tracking-tight text-[#080808]">
            LEADERBOARDS OFICIALES
          </h2>

          {asignacionActiva.ultimoTiempoMs && (
            <div className="py-2.5 border-y border-black/20 flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#080808]/80">
                Tu última marca oficial
              </span>
              <span className="font-mono text-base font-black text-[#080808]">
                {formatMsToTime(asignacionActiva.ultimoTiempoMs)}
              </span>
            </div>
          )}

          <Link
            href={`/dashboard/leaderboard/${datos.eventoConRankingReciente.id}`}
            className="w-full h-13 bg-[#080808] hover:bg-neutral-900 text-white font-display text-xl font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors"
          >
            <span>Ver Posiciones y Resultados</span>
            <ArrowRight className="w-5 h-5 text-[#02D7E5]" />
          </Link>
        </section>
      )}
    </main>
  )
}
