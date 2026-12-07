import { createClient } from '@/src/utils/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, Users } from 'lucide-react'
import { obtenerDirectorioPublicoAtletas } from '@/src/lib/atletas-publico'
import BuscadorAtletasClient from './BuscadorAtletasClient'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export default async function BuscadorAtletasPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const atletas = await obtenerDirectorioPublicoAtletas()

  return (
    <main className="flex flex-col flex-1">
      {/* BLOQUE 1: HERO EDITORIAL EN NEGRO PURO */}
      <section className="relative bg-[#080808] text-white overflow-hidden border-b border-white/15">
        <div
          className="absolute inset-0 bg-cover bg-center opacity-25 pointer-events-none"
          style={{ backgroundImage: `url('/images/admin-bg.png')` }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#080808]/60 via-[#080808]/85 to-[#080808] pointer-events-none" />

        <div className="relative z-10 px-5 pt-5 pb-7 space-y-5">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-neutral-300 hover:text-[#02D7E5] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#02D7E5]" />
            <span>Volver al Inicio</span>
          </Link>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#02D7E5]">
                (Comunidad Oficial)
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-white/10 text-white text-[10px] font-extrabold uppercase tracking-widest">
                <Users className="w-3 h-3 text-[#02D7E5]" />
                {atletas.length} Atletas
              </span>
            </div>

            <h1 className="font-display text-5xl font-black uppercase leading-[0.92] tracking-tight text-white">
              BUSCADOR DE <span className="text-[#02D7E5]">ATLETAS</span>
            </h1>
            <p className="text-xs text-neutral-300 leading-relaxed max-w-sm">
              Consulta el perfil deportivo y las marcas oficiales publicadas de
              la comunidad Hyrox Fitness Factory.
            </p>
          </div>
        </div>
      </section>

      {/* BLOQUE 2: BUSCADOR INSTANTÁNEO Y LISTADO EN BLANCO PURO */}
      <BuscadorAtletasClient atletas={atletas} currentUserId={user.id} />
    </main>
  )
}
