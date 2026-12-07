import { createClient } from '@/src/utils/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, ExternalLink } from 'lucide-react'
import LogoutButton from './LogoutButton'
import SelectorSexoAtletaBanner from '@/components/dashboard/SelectorSexoAtletaBanner'
import { obtenerDatosPortalAtleta } from '@/src/lib/atleta-data'
import { SEXO_ATLETA_LABELS } from '@/src/types'
import { formatFechaEvento12h } from '@/src/utils/time'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export default async function PerfilAtletaPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const datos = await obtenerDatosPortalAtleta(user.id)
  const nombres = datos.usuario?.nombres || 'Atleta Hyrox'
  const cedula = datos.usuario?.cedula || 'N/A'
  const email = datos.usuario?.email || user.email || 'N/A'
  const telefono = datos.usuario?.telefono || 'No registrado'
  const tallaFranela = datos.usuario?.talla_franela || 'N/A'
  const sexoAtleta = datos.usuario?.sexo || null
  const sexoLabel = sexoAtleta ? SEXO_ATLETA_LABELS[sexoAtleta] : 'Sin definir'

  return (
    <main className="flex flex-col">
      {/* =====================================================================
          BLOQUE 1: HERO EDITORIAL EN NEGRO PURO — FICHA PERSONAL LIMPIA
      ===================================================================== */}
      <section className="relative bg-[#080808] text-white overflow-hidden border-b border-white/15">
        <div
          className="absolute inset-0 bg-cover bg-center opacity-25 pointer-events-none"
          style={{ backgroundImage: `url('/images/admin-bg.png')` }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#080808]/65 via-[#080808]/85 to-[#080808] pointer-events-none" />

        <div className="relative z-10 px-5 pt-5 pb-8 space-y-6">
          <div className="flex items-center justify-between gap-2">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-widest text-neutral-300 hover:text-[#02D7E5]"
            >
              <ArrowLeft className="w-4 h-4 text-[#02D7E5]" />
              <span>Inicio</span>
            </Link>

            <span className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#02D7E5]">
              (Ficha Oficial)
            </span>
          </div>

          <div className="space-y-1.5">
            <h1 className="font-display text-5xl font-black uppercase leading-[0.92] tracking-tight text-white">
              {nombres}
            </h1>
            <p className="text-xs font-bold uppercase tracking-widest text-[#02D7E5]">
              Competidor Oficial • Hyrox Factory
            </p>
          </div>

          {/* Datos Personales en Grilla Editorial Limpia (sin cajas anidadas) */}
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 pt-5 border-t border-white/15">
            <div>
              <dt className="text-[10px] font-extrabold uppercase tracking-widest text-neutral-400">
                Documento
              </dt>
              <dd className="font-mono text-sm font-bold text-white mt-0.5">
                {cedula}
              </dd>
            </div>

            <div>
              <dt className="text-[10px] font-extrabold uppercase tracking-widest text-neutral-400">
                Talla Oficial
              </dt>
              <dd className="font-display text-2xl font-black uppercase leading-none text-[#02D7E5] mt-0.5">
                {tallaFranela}
              </dd>
            </div>

            <div className="col-span-2 pt-2 border-t border-white/10 flex items-center justify-between gap-2">
              <dt className="text-[10px] font-extrabold uppercase tracking-widest text-neutral-400">
                Categoría Competitiva
              </dt>
              <dd
                className={`text-xs font-extrabold uppercase tracking-widest px-2.5 py-0.5 ${
                  sexoAtleta
                    ? 'bg-[#02D7E5] text-[#080808]'
                    : 'bg-amber-400/20 text-amber-300 border border-amber-400/40'
                }`}
              >
                {sexoLabel}
              </dd>
            </div>

            <div className="col-span-2 pt-2 border-t border-white/10">
              <dt className="text-[10px] font-extrabold uppercase tracking-widest text-neutral-400">
                Correo Electrónico
              </dt>
              <dd className="text-sm font-semibold text-neutral-200 mt-0.5 truncate">
                {email}
              </dd>
            </div>

            <div className="col-span-2 pt-2 border-t border-white/10">
              <dt className="text-[10px] font-extrabold uppercase tracking-widest text-neutral-400">
                Teléfono
              </dt>
              <dd className="font-mono text-sm font-semibold text-neutral-200 mt-0.5">
                {telefono}
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {/* Si el atleta antiguo aún tiene sexo = null, permitir definirlo aquí mismo */}
      {!sexoAtleta && <SelectorSexoAtletaBanner context="perfil" />}

      {/* =====================================================================
          BLOQUE 2: RESUMEN DE MÉTRICAS EN ACENTO #02D7E5
      ===================================================================== */}
      <section className="bg-[#02D7E5] text-[#080808] px-5 py-5 grid grid-cols-3 gap-3">
        <div>
          <span className="text-[9px] font-extrabold uppercase tracking-widest text-[#080808]/75 block">
            PR Personal
          </span>
          <span className="font-mono text-xs sm:text-sm font-black text-[#080808]">
            {datos.prFormateado}
          </span>
        </div>

        <div className="border-l border-black/20 pl-3">
          <span className="text-[9px] font-extrabold uppercase tracking-widest text-[#080808]/75 block">
            Promedio
          </span>
          <span className="font-mono text-xs sm:text-sm font-black text-[#080808]">
            {datos.promedioFormateado}
          </span>
        </div>

        <div className="border-l border-black/20 pl-3">
          <span className="text-[9px] font-extrabold uppercase tracking-widest text-[#080808]/75 block">
            Completados
          </span>
          <span className="font-display text-2xl font-black leading-none text-[#080808]">
            {datos.eventosCompletados}
          </span>
        </div>
      </section>

      {/* =====================================================================
          BLOQUE 3: HISTORIAL DEPORTIVO COMPLETO EN BLANCO PURO
          (Lista Cronológica Unificada de N Tests + N Simulacros)
      ===================================================================== */}
      <section className="bg-white text-[#080808] px-5 py-7 space-y-5">
        <div className="flex items-end justify-between gap-2 pb-3 border-b-2 border-[#080808]">
          <div className="space-y-1">
            <span className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-neutral-500 block">
              (N Tests y N Simulacros)
            </span>
            <h2 className="font-display text-4xl font-black uppercase leading-[0.92] tracking-tight text-[#080808]">
              HISTORIAL <span className="text-[#02A8B3]">DEPORTIVO</span>
            </h2>
          </div>

          <span className="px-2.5 py-1 bg-[#080808] text-[#02D7E5] text-xs font-extrabold">
            {datos.historialCompleto.length}
          </span>
        </div>

        {datos.historialCompleto.length === 0 ? (
          <div className="py-8 space-y-2 text-center">
            <h3 className="font-display text-2xl font-bold uppercase text-[#080808]">
              Tu historial inicia aquí
            </h3>
            <p className="text-xs text-neutral-500 leading-relaxed max-w-xs mx-auto">
              Aún no registras participaciones en Tests ni Simulacros.
              Inscríbete en la próxima convocatoria desde tu panel.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-black/15">
            {datos.historialCompleto.map((item) => (
              <article
                key={item.id}
                className="py-4 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="px-2 py-0.5 bg-[#080808] text-[#02D7E5] text-[9px] font-extrabold uppercase tracking-widest">
                      {item.tipo}
                    </span>
                    <span
                      className={`px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-widest ${
                        item.estado === 'CLASIFICADO'
                          ? 'bg-[#02D7E5] text-[#080808]'
                          : item.estado === 'INSCRITO'
                          ? 'bg-neutral-200 text-[#080808]'
                          : 'bg-red-100 text-red-700'
                      }`}
                    >
                      {item.estado}
                    </span>
                    {item.esPR && (
                      <span className="px-1.5 py-0.5 bg-[#080808] text-white text-[9px] font-black uppercase">
                        PR
                      </span>
                    )}
                  </div>

                  <h3 className="font-display text-2xl font-bold uppercase leading-none text-[#080808] truncate">
                    {item.nombre}
                  </h3>

                  <p className="text-xs font-semibold text-neutral-500">
                    {item.modalidadLabel}
                    {item.fecha ? ` • ${formatFechaEvento12h(item.fecha)}` : ''}
                  </p>
                </div>

                <div className="text-right shrink-0">
                  <span
                    className={`font-mono text-sm font-black block ${
                      item.tiempoMs ? 'text-[#080808]' : 'text-neutral-400'
                    }`}
                  >
                    {item.tiempoFormato}
                  </span>
                  <span className="text-[9px] font-bold uppercase tracking-widest text-neutral-400">
                    HH:MM:SS.mmm
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* =====================================================================
          BLOQUE 4: POLÍTICAS Y CIERRE DE SESIÓN EN NEGRO PURO
      ===================================================================== */}
      <section className="bg-[#080808] text-white px-5 py-7 space-y-5 border-t border-white/15">
        <div className="flex items-center justify-between text-xs">
          <span className="text-neutral-400 font-semibold">
            Privacidad y reglamento
          </span>
          <Link
            href="/privacidad"
            className="inline-flex items-center gap-1 font-extrabold uppercase tracking-wider text-[#02D7E5] hover:underline"
          >
            <span>Ver políticas</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </div>

        <LogoutButton />
      </section>
    </main>
  )
}
