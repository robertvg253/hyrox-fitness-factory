import { createClient } from '@/src/utils/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ArrowRight, Trophy, Clock, Flame, Users, Calendar, Check, Search } from 'lucide-react'
import { obtenerDatosPortalAtleta } from '@/src/lib/atleta-data'
import { formatFechaEvento12h, formatHora12h } from '@/src/utils/time'
import { MODALIDADES_LABELS } from '@/src/types'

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

  const { proximaAsignacion } = datos
  const recibidasPendientes = datos.invitacionesRecibidas.filter(
    (inv) => inv.estado === 'PENDIENTE'
  )
  const primeraInvitacionPendiente = recibidasPendientes[0] || null

  const ultimasMarcas = datos.historialCompleto
    .filter((h) => h.tiempoMs && h.tiempoMs > 0)
    .slice(0, 6)

  return (
    <main className="flex flex-col">
      {/* =====================================================================
          BLOQUE 1: HERO EDITORIAL COMPACTO EN NEGRO PURO + FOTO A SANGRE COMPLETA
      ===================================================================== */}
      <section className="relative bg-[#080808] text-white overflow-hidden border-b border-white/15">
        <div
          className="absolute inset-0 bg-cover bg-center opacity-30 pointer-events-none"
          style={{ backgroundImage: `url('/images/admin-bg.png')` }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#080808]/60 via-[#080808]/80 to-[#080808] pointer-events-none" />

        <div className="relative z-10 px-5 pt-6 pb-8 space-y-7">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#02D7E5]">
                (Tu Rendimiento)
              </span>

              {proximaAsignacion?.dorsal && (
                <span className="px-2 py-0.5 bg-[#02D7E5] text-[#080808] font-mono text-xs font-black">
                  #{proximaAsignacion.dorsal}
                </span>
              )}
            </div>

            <h1 className="font-display text-5xl sm:text-6xl font-black uppercase leading-[0.92] tracking-tight text-white">
              HOLA, <span className="text-[#02D7E5]">{primerNombre}</span>
            </h1>

            {proximaAsignacion &&
              (proximaAsignacion.heatAsignado ||
                proximaAsignacion.salidaAsignada) && (
                <div className="flex flex-wrap items-center gap-3 pt-1 text-xs font-bold text-neutral-300">
                  {proximaAsignacion.heatAsignado && (
                    <span className="inline-flex items-center gap-1.5 text-white">
                      <Flame className="w-3.5 h-3.5 text-[#02D7E5]" />
                      <span>{proximaAsignacion.heatAsignado}</span>
                    </span>
                  )}
                  {proximaAsignacion.salidaAsignada && (
                    <span className="inline-flex items-center gap-1 text-[#02D7E5]">
                      <Clock className="w-3.5 h-3.5" />
                      <span>
                        {formatHora12h(proximaAsignacion.salidaAsignada)}
                      </span>
                    </span>
                  )}
                </div>
              )}
          </div>

          {/* Métricas Gigantes Directas sobre Fondo Negro */}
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

            {/* Acceso directo al Buscador Global de Atletas (Comunidad) */}
            <div className="pt-4 border-t border-white/15">
              <Link
                href="/dashboard/atletas"
                className="w-full px-4 py-3 bg-white/5 hover:bg-white/10 border border-white/15 hover:border-[#02D7E5]/60 flex items-center justify-between gap-3 transition-colors group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 bg-[#02D7E5] text-[#080808] flex items-center justify-center shrink-0">
                    <Search className="w-4 h-4 stroke-[2.5]" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#02D7E5] block">
                      (Comunidad Oficial)
                    </span>
                    <p className="font-display text-xl font-black uppercase leading-none text-white truncate">
                      Buscar Atletas y Marcas
                    </p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-[#02D7E5] group-hover:translate-x-0.5 transition-transform shrink-0" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          BLOQUE 2: BANNER COMPACTO SOLO SI HAY INVITACIÓN RECIBIDA PENDIENTE
          (Al tocarlo lleva directo a /dashboard/competicion?invitacion=<id>)
      ===================================================================== */}
      {primeraInvitacionPendiente && (
        <Link
          href={`/dashboard/competicion?invitacion=${encodeURIComponent(
            primeraInvitacionPendiente.id
          )}`}
          className="block bg-[#02D7E5] hover:bg-[#02D7E5]/90 text-[#080808] px-5 py-4 border-b-2 border-[#080808] transition-colors"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[#080808] shrink-0" />
                <span className="text-[10px] font-black uppercase tracking-[0.18em] text-[#080808]">
                  (
                  {recibidasPendientes.length === 1
                    ? 'Invitación de Dupla Pendiente'
                    : `${recibidasPendientes.length} Invitaciones de Dupla Pendientes`}
                  )
                </span>
              </div>
              <p className="font-display text-2xl font-black uppercase leading-none text-[#080808] truncate">
                {primeraInvitacionPendiente.eventoNombre}
              </p>
              <p className="text-xs font-bold text-[#080808]/85 truncate">
                {primeraInvitacionPendiente.remitenteNombre} te invitó • Toca
                para responder
              </p>
            </div>

            <div className="w-10 h-10 bg-[#080808] text-[#02D7E5] flex items-center justify-center shrink-0">
              <ArrowRight className="w-5 h-5" />
            </div>
          </div>
        </Link>
      )}

      {/* =====================================================================
          BLOQUE 3: PRÓXIMAS COMPETENCIAS (SOLO FUTURAS — RESUMEN QUE LLEVA A /competicion)
          La inscripción e invitación de duplas ocurre exclusivamente en /dashboard/competicion
      ===================================================================== */}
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
            {datos.eventosAbiertosFuturos.length}
          </span>
        </div>

        {datos.eventosAbiertosFuturos.length === 0 ? (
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
            {datos.eventosAbiertosFuturos.map((ev) => {
              const ins = datos.misInscripcionesMap[ev.id]
              const invPendiente =
                datos.invitacionesEnviadasPorEvento[ev.id]?.estado ===
                'PENDIENTE'

              return (
                <article key={ev.id} className="py-5 first:pt-2 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 bg-[#080808] text-[#02D7E5] text-[10px] font-extrabold uppercase tracking-widest">
                      {ev.tipo === 'TEST' ? 'Test Oficial' : 'Simulacro Oficial'}
                    </span>

                    {ins ? (
                      <span className="px-2.5 py-0.5 bg-[#02D7E5] text-[#080808] text-[10px] font-extrabold uppercase tracking-widest inline-flex items-center gap-1">
                        <Check className="w-3 h-3 stroke-[3]" />
                        <span>Inscrito</span>
                      </span>
                    ) : invPendiente ? (
                      <span className="px-2.5 py-0.5 bg-neutral-200 text-[#080808] text-[10px] font-extrabold uppercase tracking-widest">
                        Dupla Pendiente
                      </span>
                    ) : (
                      <span className="text-[10px] font-extrabold uppercase tracking-widest text-neutral-500">
                        (Abierta)
                      </span>
                    )}
                  </div>

                  <div className="space-y-1">
                    <h3 className="font-display text-3xl font-black uppercase leading-[0.95] text-[#080808]">
                      {ev.nombre}
                    </h3>
                    <p className="text-xs font-bold text-neutral-700 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-[#02A8B3] shrink-0" />
                      <span>{formatFechaEvento12h(ev.fecha_evento)}</span>
                    </p>
                  </div>

                  {ins ? (
                    <div className="flex items-center justify-between pt-1 text-xs">
                      <span className="font-bold text-neutral-700">
                        {MODALIDADES_LABELS[ins.modalidad] || ins.modalidad}
                        {ins.partner_nombres
                          ? ` • con ${ins.partner_nombres}`
                          : ''}
                      </span>
                      <Link
                        href="/dashboard/competicion"
                        className="font-extrabold uppercase tracking-wider text-[#080808] underline decoration-[#02D7E5] decoration-2 underline-offset-4"
                      >
                        Ver detalle
                      </Link>
                    </div>
                  ) : (
                    <Link
                      href={`/dashboard/competicion#evento-card-${ev.id}`}
                      className="w-full h-12 bg-[#080808] hover:bg-neutral-900 text-white font-display text-lg font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors"
                    >
                      <span>Inscribirme en este Evento</span>
                      <ArrowRight className="w-4 h-4 text-[#02D7E5]" />
                    </Link>
                  )}
                </article>
              )
            })}
          </div>
        )}
      </section>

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
