'use client'

import { useState, useMemo } from 'react'
import Link from 'next/link'
import { Search, X, ArrowRight, Users, Trophy } from 'lucide-react'
import type { AtletaPublicoListado } from '@/src/lib/atletas-publico'

interface Props {
  atletas: AtletaPublicoListado[]
  currentUserId: string
}

export default function BuscadorAtletasClient({
  atletas,
  currentUserId,
}: Props) {
  const [busqueda, setBusqueda] = useState('')

  const atletasFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    if (!q) return atletas
    return atletas.filter((a) => a.nombres.toLowerCase().includes(q))
  }, [atletas, busqueda])

  return (
    <section className="bg-white text-[#080808] px-5 py-7 space-y-5 flex-1">
      {/* Buscador Instantáneo (text-base 16px anti-zoom iOS) */}
      <div className="space-y-2">
        <label
          htmlFor="buscador-global-atletas"
          className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-neutral-500 block"
        >
          (Buscar por Nombre)
        </label>

        <div className="relative">
          <Search className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="buscador-global-atletas"
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Escribe el nombre de un atleta..."
            autoComplete="off"
            className="w-full h-12 pl-10 pr-10 bg-white border-2 border-[#080808] text-base font-bold text-[#080808] placeholder:text-neutral-400 focus:outline-none focus:border-[#02D7E5] transition-colors"
          />
          {busqueda && (
            <button
              type="button"
              onClick={() => setBusqueda('')}
              aria-label="Limpiar búsqueda"
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-neutral-500 hover:text-[#080808] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center justify-between text-[11px] font-bold text-neutral-500 pt-1">
          <span>
            Mostrando{' '}
            <strong className="text-[#080808] font-extrabold">
              {atletasFiltrados.length}
            </strong>{' '}
            {atletasFiltrados.length === 1 ? 'atleta' : 'atletas'}
          </span>
          <span className="uppercase tracking-wider text-[10px]">
            Solo marcas oficiales publicadas
          </span>
        </div>
      </div>

      {/* Listado Editorial */}
      {atletasFiltrados.length === 0 ? (
        <div className="py-12 text-center space-y-2 border-t-2 border-[#080808]">
          <Users className="w-8 h-8 text-neutral-400 mx-auto" />
          <h2 className="font-display text-2xl font-black uppercase text-[#080808]">
            Sin resultados
          </h2>
          <p className="text-xs text-neutral-500 max-w-xs mx-auto">
            No encontramos ningún atleta registrado que coincida con &quot;
            {busqueda.trim()}&quot;.
          </p>
        </div>
      ) : (
        <div className="divide-y-2 divide-black/15 border-t-2 border-[#080808]">
          {atletasFiltrados.map((atleta) => {
            const esYo = atleta.id === currentUserId

            return (
              <Link
                key={atleta.id}
                href={`/dashboard/atletas/${atleta.id}`}
                className="py-4 flex items-center justify-between gap-3 group hover:bg-neutral-50 transition-colors -mx-2 px-2"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-display text-2xl font-black uppercase leading-none text-[#080808] group-hover:text-[#02A8B3] transition-colors truncate">
                      {atleta.nombres}
                    </span>
                    {esYo && (
                      <span className="px-1.5 py-0.5 bg-[#02D7E5] text-[#080808] text-[9px] font-black uppercase tracking-wider shrink-0">
                        Tú
                      </span>
                    )}
                  </div>

                  <p className="text-xs font-bold text-neutral-600 flex items-center gap-1.5">
                    <Trophy className="w-3.5 h-3.5 text-[#02A8B3] shrink-0" />
                    <span>
                      {atleta.eventosCompletados}{' '}
                      {atleta.eventosCompletados === 1
                        ? 'evento oficial completado'
                        : 'eventos oficiales completados'}
                    </span>
                  </p>
                </div>

                <div className="w-9 h-9 bg-[#080808] group-hover:bg-[#02D7E5] text-[#02D7E5] group-hover:text-[#080808] flex items-center justify-center shrink-0 transition-colors">
                  <ArrowRight className="w-4 h-4" />
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </section>
  )
}
