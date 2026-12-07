import { createClient } from '@/src/utils/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, ArrowRight, Trophy, Clock, User } from 'lucide-react'
import { obtenerPerfilPublicoAtleta } from '@/src/lib/atletas-publico'
import { formatFechaEvento12h } from '@/src/utils/time'

export const dynamic = 'force-dynamic'
export const revalidate = 0

interface PageProps {
  params: Promise<{ id: string }>
}

export default async function PerfilPublicoAtletaPage({ params }: PageProps) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { id } = await params
  const perfil = await obtenerPerfilPublicoAtleta(id)

  if (!perfil) {
    return (
      <main className="flex flex-col flex-1 bg-white text-[#080808]">
        <section className="bg-[#080808] text-white px-5 py-7 border-b border-white/15 space-y-4">
          <Link
            href="/dashboard/atletas"
            className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-neutral-300 hover:text-[#02D7E5] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#02D7E5]" />
            <span>Volver al Buscador</span>
          </Link>

          <h1 className="font-display text-4xl font-black uppercase leading-[0.92] text-white">
            ATLETA NO <span className="text-[#02D7E5]">ENCONTRADO</span>
          </h1>
        </section>

        <section className="px-5 py-12 text-center space-y-4 flex-1">
          <User className="w-10 h-10 text-neutral-400 mx-auto" />
          <p className="text-sm font-bold text-[#080808]">
            No encontramos un perfil deportivo público con este identificador.
          </p>
          <Link
            href="/dashboard/atletas"
            className="inline-flex items-center justify-center gap-2 px-6 h-12 bg-[#080808] text-white font-display text-lg font-extrabold uppercase tracking-wider"
          >
            <span>Explorar Atletas</span>
            <ArrowRight className="w-4 h-4 text-[#02D7E5]" />
          </Link>
        </section>
      </main>
    )
  }

  const esMiPerfil = perfil.id === user.id

  return (
    <main className="flex flex-col flex-1">
      {/* BLOQUE 1: HERO EDITORIAL DE PERFIL PÚBLICO EN NEGRO PURO */}
      <section className="relative bg-[#080808] text-white overflow-hidden border-b border-white/15">
        <div
          className="absolute inset-0 bg-cover bg-center opacity-25 pointer-events-none"
          style={{ backgroundImage: `url('/images/admin-bg.png')` }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#080808]/60 via-[#080808]/85 to-[#080808] pointer-events-none" />

        <div className="relative z-10 px-5 pt-5 pb-8 space-y-6">
          <Link
            href="/dashboard/atletas"
            className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-neutral-300 hover:text-[#02D7E5] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#02D7E5]" />
            <span>Buscador de Atletas</span>
          </Link>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#02D7E5]">
                (Perfil Deportivo Oficial)
              </span>
              {esMiPerfil && (
                <span className="px-2 py-0.5 bg-[#02D7E5] text-[#080808] text-[10px] font-black uppercase tracking-widest">
                  Tu Perfil
                </span>
              )}
            </div>

            <h1 className="font-display text-5xl font-black uppercase leading-[0.92] tracking-tight text-white break-words">
              {perfil.nombres}
            </h1>
          </div>

          {/* Métricas Públicas Exclusivamente de Tablas Liberadas */}
          <div className="space-y-5 pt-4 border-t border-white/15">
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-neutral-400 block mb-1">
                (Mejor Marca Oficial • PR)
              </span>
              <p className="font-display text-5xl sm:text-[54px] font-black leading-[0.9] tracking-tight text-[#02D7E5] font-mono">
                {perfil.prFormateado}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-6 pt-4 border-t border-white/15">
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-neutral-400 block mb-1">
                  (Promedio Oficial)
                </span>
                <p className="font-mono text-xl font-extrabold text-white tracking-tight">
                  {perfil.promedioFormateado}
                </p>
              </div>

              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-neutral-400 block mb-1">
                  (Publicados)
                </span>
                <p className="font-display text-4xl font-black leading-none text-white">
                  {perfil.eventosCompletados}{' '}
                  <span className="text-xs font-sans font-bold uppercase tracking-wider text-neutral-400">
                    {perfil.eventosCompletados === 1 ? 'Evento' : 'Eventos'}
                  </span>
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* BLOQUE 2: HISTORIAL DE MARCAS EXCLUSIVAMENTE DE TABLAS LIBERADAS */}
      <section className="bg-white text-[#080808] px-5 py-7 space-y-5 flex-1">
        <div className="flex items-end justify-between gap-2 pb-3 border-b-2 border-[#080808]">
          <div className="space-y-1">
            <span className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-neutral-500 block">
              (Tablas Oficiales Publicadas)
            </span>
            <h2 className="font-display text-3xl sm:text-4xl font-black uppercase leading-[0.92] tracking-tight text-[#080808]">
              HISTORIAL DE <span className="text-[#02A8B3]">MARCAS</span>
            </h2>
          </div>

          <span className="px-2.5 py-1 bg-[#080808] text-[#02D7E5] text-xs font-extrabold shrink-0">
            {perfil.marcas.length}
          </span>
        </div>

        {perfil.marcas.length === 0 ? (
          <div className="py-10 text-center space-y-2.5">
            <Clock className="w-8 h-8 text-neutral-400 mx-auto" />
            <h3 className="font-display text-2xl font-black uppercase text-[#080808]">
              Sin marcas publicadas aún
            </h3>
            <p className="text-xs text-neutral-500 leading-relaxed max-w-xs mx-auto">
              Este atleta aún no registra tiempos en eventos con tabla oficial
              liberada. Sus marcas aparecerán aquí en cuanto dirección de
              carrera publique resultados.
            </p>
          </div>
        ) : (
          <div className="divide-y-2 divide-black/15">
            {perfil.marcas.map((marca) => (
              <Link
                key={marca.id}
                href={`/dashboard/leaderboard/${marca.eventoId}`}
                className="py-4 first:pt-1 flex items-center justify-between gap-3 group hover:bg-neutral-50 transition-colors -mx-2 px-2"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2 py-0.5 bg-[#080808] text-[#02D7E5] text-[9px] font-extrabold uppercase tracking-widest">
                      {marca.eventoTipo}
                    </span>
                    {marca.esPR && (
                      <span className="px-1.5 py-0.5 bg-[#02D7E5] text-[#080808] text-[9px] font-black uppercase tracking-wider">
                        PR
                      </span>
                    )}
                  </div>

                  <p className="font-display text-2xl font-black uppercase leading-none text-[#080808] group-hover:text-[#02A8B3] transition-colors truncate">
                    {marca.eventoNombre}
                  </p>

                  <p className="text-[11px] font-bold text-neutral-600">
                    {marca.modalidadLabel}
                    {marca.partnerNombres
                      ? ` • con ${marca.partnerNombres}`
                      : ''}
                    {marca.fecha ? ` • ${formatFechaEvento12h(marca.fecha)}` : ''}
                  </p>
                </div>

                <div className="text-right shrink-0 space-y-1">
                  <span
                    className={`font-mono text-sm font-black block ${
                      marca.esPR ? 'text-[#02A8B3]' : 'text-[#080808]'
                    }`}
                  >
                    {marca.tiempoFormato}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-neutral-500 group-hover:text-[#080808]">
                    <Trophy className="w-3 h-3 text-[#02A8B3]" />
                    <span>Ranking</span>
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </main>
  )
}
