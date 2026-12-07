import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft, ShieldCheck } from 'lucide-react'
import PoliticasPrivacidadContent from '@/components/legal/PoliticasPrivacidadContent'
import FitnessFactoryLogo from '@/components/brand/FitnessFactoryLogo'
import EditorialFooter from '@/components/brand/EditorialFooter'

export const metadata: Metadata = {
  title: 'Políticas de Privacidad | Hyrox Fitness Factory',
  description:
    'Políticas de privacidad y tratamiento de datos deportivos en leaderboards y perfiles oficiales de Hyrox Fitness Factory.',
}

export default function PrivacidadPage() {
  return (
    <main className="min-h-[100dvh] bg-[#080808] text-white flex flex-col">
      {/* BLOQUE 1: HERO EDITORIAL EN NEGRO PURO CON FOTOGRAFÍA DEPORTIVA */}
      <section className="relative w-full bg-[#080808] border-b border-white/15 overflow-hidden">
        <div
          className="absolute inset-0 bg-cover bg-center opacity-25 pointer-events-none"
          style={{ backgroundImage: `url('/images/admin-bg.png')` }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#080808]/60 via-[#080808]/80 to-[#080808] pointer-events-none" />

        <div className="relative z-10 max-w-2xl mx-auto px-5 sm:px-8 pt-6 pb-12 space-y-8">
          <div className="flex items-center justify-between gap-4">
            <Link
              href="/registro"
              className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-white hover:text-[#02D7E5] transition-colors"
            >
              <ArrowLeft className="w-4 h-4 text-[#02D7E5]" />
              <span>Volver al Registro</span>
            </Link>

            <FitnessFactoryLogo tone="onDark" size="sm" priority />
          </div>

          <div className="space-y-4">
            <span className="inline-block text-xs font-bold uppercase tracking-[0.2em] text-neutral-400">
              (Hyrox Fitness Factory)
            </span>
            <h1 className="font-display text-5xl sm:text-7xl font-black uppercase leading-[0.92] tracking-tight text-white">
              POLÍTICAS DE{' '}
              <span className="text-[#02D7E5] block sm:inline">PRIVACIDAD</span>
            </h1>
            <p className="text-sm sm:text-base text-neutral-300 max-w-xl leading-relaxed">
              Transparencia sobre cómo protegemos tus datos personales y cómo se
              publican tus marcas oficiales en rankings y perfiles deportivos.
            </p>
          </div>
        </div>
      </section>

      {/* BLOQUE 2: CUERPO DE LECTURA EN BLANCO PURO (ALTO CONTRASTE) */}
      <section className="flex-1 w-full bg-white text-[#080808]">
        <div className="max-w-2xl mx-auto px-5 sm:px-8 py-12 sm:py-16">
          <div className="flex items-center gap-3 pb-6 mb-8 border-b-2 border-[#080808]">
            <ShieldCheck className="w-5 h-5 text-[#080808] shrink-0" />
            <p className="text-xs font-bold uppercase tracking-wider text-neutral-600">
              Documento base vigente para inscripción y participación oficial.
            </p>
          </div>

          <PoliticasPrivacidadContent variant="light" />
        </div>
      </section>

      {/* BLOQUE 3: FRANJA FINAL EN ACENTO DE MARCA */}
      <section className="w-full bg-[#02D7E5] text-[#080808]">
        <div className="max-w-2xl mx-auto px-5 sm:px-8 py-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="text-[11px] font-extrabold uppercase tracking-widest text-[#080808]/75 block">
              (Siguiente Paso)
            </span>
            <h2 className="font-display text-3xl font-black uppercase leading-[0.95] tracking-tight text-[#080808]">
              ¿LISTO PARA ENTRAR A LA PISTA?
            </h2>
          </div>

          <Link
            href="/registro"
            className="inline-flex items-center justify-center px-6 h-12 bg-[#080808] hover:bg-neutral-900 text-white text-xs font-extrabold uppercase tracking-widest transition-colors shrink-0"
          >
            Ir al Registro Oficial
          </Link>
        </div>
      </section>

      <div className="max-w-2xl mx-auto w-full">
        <EditorialFooter showPrivacyLink={false} />
      </div>
    </main>
  )
}
