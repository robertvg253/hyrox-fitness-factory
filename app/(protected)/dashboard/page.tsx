import { createClient } from '@/src/utils/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ArrowRight, Trophy, Clock, Flame } from 'lucide-react'
import ProximasCompetenciasClient from '@/components/dashboard/ProximasCompetenciasClient'
import BandejaInvitacionesDupla from '@/components/dashboard/BandejaInvitacionesDupla'
import { obtenerDatosPortalAtleta } from '@/src/lib/atleta-data'
import { formatFechaEvento12h, formatHora12h } from '@/src/utils/time'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export default async function DashboardPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const datos = await obtenerDatosPortalAtleta(user.id)
  const primerNombre = datos.usuario?.nombres
    ? datos.usuario.nombres.trim().split(' ')[0]
    : 'ATLETA'

  const { asignacionActiva } = datos
  const ultimasMarcas = datos.historialCompleto
    .filter((h) => h.tiempoMs && h.tiempoMs > 0)
    .slice(0, 6)

  return (
    <main className="flex flex-col">
      {/* =====================================================================
          BLOQUE 1: HERO EDITORIAL COMPACTO EN NEGRO PURO + FOTO A SANGRE COMPLETA
          Métricas gigantes directas sobre fondo negro (sin cajas anidadas)
      ===================================================================== */}
      <section className="relative bg-[#080808] text-white overflow-hidden border-b border-white/15">
        <div
          className="absolute inset-0 bg-cover bg-center opacity-30 pointer-events-none"
          style={{ backgroundImage: `url('/images/admin-bg.png')` }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#080808]/60 via-[#080808]/80 to-[#080808] pointer-events-none" />

        <div className="relative z-10 px-5 pt-6 pb-8 space-y-7">
          {/* Saludo + Badge de Heat/Dorsal si aplica */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#02D7E5]">
                (Tu Rendimiento)
              </span>

              {asignacionActiva.dorsal && (
                <span className="px-2 py-0.5 bg-[#02D7E5] text-[#080808] font-mono text-xs font-black">
                  #{asignacionActiva.dorsal}
                </span>
              )}
            </div>

            <h1 className="font-display text-5xl sm:text-6xl font-black uppercase leading-[0.92] tracking-tight text-white">
              HOLA, <span className="text-[#02D7E5]">{primerNombre}</span>
            </h1>

            {(asignacionActiva.heatAsignado ||
              asignacionActiva.salidaAsignada) && (
              <div className="flex flex-wrap items-center gap-3 pt-1 text-xs font-bold text-neutral-300">
                {asignacionActiva.heatAsignado && (
                  <span className="inline-flex items-center gap-1.5 text-white">
                    <Flame className="w-3.5 h-3.5 text-[#02D7E5]" />
                    <span>{asignacionActiva.heatAsignado}</span>
                  </span>
                )}
                {asignacionActiva.salidaAsignada && (
                  <span className="inline-flex items-center gap-1 text-[#02D7E5]">
                    <Clock className="w-3.5 h-3.5" />
                    <span>{formatHora12h(asignacionActiva.salidaAsignada)}</span>
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Métricas Gigantes Directas sobre Fondo Negro (PR + Promedio + Eventos Completados) */}
          <div className="space-y-5 pt-4 border-t border-white/15">
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-neutral-400 block mb-1">
                (Mejor Marca Personal • PR)
              </span>
              <p className="font-display text-5xl sm:text-[56px] font-black leading-[0.9] tracking-tight text-[#02D7E5] font-mono">
                {datos.prFormateado}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-6 pt-4 border-t border-white/15">
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-neutral-400 block mb-1">
                  (Promedio)
                </span>
                <p className="font-mono text-xl font-extrabold text-white tracking-tight">
                  {datos.promedioFormateado}
                </p>
              </div>

              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-neutral-400 block mb-1">
                  (Completados)
                </span>
                <p className="font-display text-4xl font-black leading-none text-white">
                  {datos.eventosCompletados}{' '}
                  <span className="text-xs font-sans font-bold uppercase tracking-wider text-neutral-400">
                    {datos.eventosCompletados === 1 ? 'Evento' : 'Eventos'}
                  </span>
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          BLOQUE 2: ALERTA EN ACENTO #02D7E5 SI TIENE INVITACIONES PENDIENTES
      ===================================================================== */}
      <BandejaInvitacionesDupla
        recibidas={datos.invitacionesRecibidas}
        enviadas={datos.invitacionesEnviadas}
        compact
      />

      {/* =====================================================================
          BLOQUE 3: BLOQUE BLANCO PURO — PRÓXIMAS COMPETENCIAS (SOLO FUTURAS)
      ===================================================================== */}
      <ProximasCompetenciasClient
        eventosAbiertos={datos.eventosAbiertosFuturos}
        misInscripcionesMap={datos.misInscripcionesMap}
        misInvitacionesEnviadasPorEvento={datos.invitacionesEnviadasPorEvento}
      />

      {/* =====================================================================
          BLOQUE 4: ACCESO AL LEADERBOARD OFICIAL (SI HAY EVENTO LIBERADO)
      ===================================================================== */}
      {datos.eventoConRankingReciente && (
        <section className="bg-[#02D7E5] text-[#080808] px-5 py-7 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#080808]/80">
              (Ranking Oficial • HH:MM:SS.mmm)
            </span>
            <Trophy className="w-5 h-5 text-[#080808]" />
          </div>

          <h2 className="font-display text-4xl font-black uppercase leading-[0.92] tracking-tight text-[#080808]">
            TABLA DE POSICIONES DISPONIBLE
          </h2>

          <p className="text-xs font-semibold text-[#080808]/85 leading-relaxed">
            Consulta los resultados oficiales en milisegundos de{' '}
            <strong className="font-extrabold text-[#080808]">
              {datos.eventoConRankingReciente.nombre}
            </strong>{' '}
            y navega por todos los eventos publicados.
          </p>

          <Link
            href={`/dashboard/leaderboard/${datos.eventoConRankingReciente.id}`}
            className="w-full h-13 bg-[#080808] hover:bg-neutral-900 text-white font-display text-xl font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors"
          >
            <span>Abrir Leaderboard</span>
            <ArrowRight className="w-5 h-5 text-[#02D7E5]" />
          </Link>
        </section>
      )}

      {/* =====================================================================
          BLOQUE 5: HISTORIAL RECIENTE (TESTS + SIMULACROS) EN NEGRO PURO
      ===================================================================== */}
      <section className="bg-[#080808] text-white px-5 py-7 space-y-5">
        <div className="flex items-end justify-between gap-2 pb-3 border-b border-white/15">
          <div className="space-y-1">
            <span className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-neutral-400 block">
              (N Tests y Simulacros)
            </span>
            <h2 className="font-display text-3xl font-black uppercase leading-[0.92] text-white">
              ÚLTIMAS <span className="text-[#02D7E5]">MARCAS</span>
            </h2>
          </div>

          <Link
            href="/dashboard/perfil"
            className="text-xs font-extrabold uppercase tracking-wider text-[#02D7E5] underline underline-offset-4 shrink-0"
          >
            Ver todo
          </Link>
        </div>

        {ultimasMarcas.length === 0 ? (
          <div className="py-6 space-y-1.5">
            <p className="text-sm font-bold text-white">
              Aún no tienes marcas oficiales registradas.
            </p>
            <p className="text-xs text-neutral-400 leading-relaxed">
              Tus tiempos en Tests y Simulacros (HH:MM:SS.mmm) aparecerán aquí
              automáticamente al finalizar cada competencia.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/15">
            {ultimasMarcas.map((m) => (
              <div
                key={m.id}
                className="py-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#02D7E5]">
                      ({m.tipo})
                    </span>
                    {m.esPR && (
                      <span className="px-1.5 py-0.5 bg-[#02D7E5] text-[#080808] text-[9px] font-black uppercase">
                        PR
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-bold text-white truncate">
                    {m.nombre}
                  </p>
                  <p className="text-[11px] text-neutral-400">
                    {m.modalidadLabel}
                    {m.fecha ? ` • ${formatFechaEvento12h(m.fecha)}` : ''}
                  </p>
                </div>

                <span
                  className={`font-mono text-sm font-extrabold shrink-0 ${
                    m.esPR ? 'text-[#02D7E5]' : 'text-white'
                  }`}
                >
                  {m.tiempoFormato}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  )
}
