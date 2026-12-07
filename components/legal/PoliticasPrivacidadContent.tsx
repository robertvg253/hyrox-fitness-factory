import React from 'react'

export const POLITICA_PRIVACIDAD_VERSION = 'v1.0 — Diciembre 2026'

export const SECCIONES_PRIVACIDAD = [
  {
    numero: '01',
    titulo: 'Identidad y Finalidad del Registro',
    contenido:
      'Hyrox Fitness Factory recopila tus datos de identificación, contacto y talla de equipamiento con el único objetivo de gestionar tu cuenta oficial de atleta, procesar tus inscripciones a Tests y Simulacros, asignarte dorsales y tandas de salida (heats) y emitir tu historial cronometrado.',
  },
  {
    numero: '02',
    titulo: 'Visibilidad Pública en Leaderboards y Perfiles Deportivos',
    contenido:
      'Al aceptar esta política, autorizas expresamente que tu nombre completo, categoría o modalidad (Individual o Dupla), número de dorsal, tiempos oficiales en formato HH:MM:SS.mmm, posición en el ranking e historial de participaciones en eventos publicados sean visibles dentro de los leaderboards públicos y perfiles deportivos consultables por otros atletas registrados.',
  },
  {
    numero: '03',
    titulo: 'Protección Estricta de Datos Personales Privados',
    contenido:
      'Tu número de cédula o documento de identidad, correo electrónico, número de teléfono WhatsApp y fecha de nacimiento son datos estrictamente privados. Nunca serán expuestos en tablas públicas ni en perfiles visibles para otros competidores; su acceso queda restringido exclusivamente al equipo técnico y de dirección de carrera.',
  },
  {
    numero: '04',
    titulo: 'Verificación y Notificaciones Operativas',
    contenido:
      'Tu número de WhatsApp y correo electrónico se utilizan únicamente para verificar tu identidad mediante códigos de un solo uso (OTP), confirmar tus inscripciones, comunicarte cambios de horario o asignación de heat y facilitar la vinculación de equipos en modalidad Dupla.',
  },
  {
    numero: '05',
    titulo: 'Derechos de Rectificación y Baja de Datos',
    contenido:
      'En cualquier momento podrás solicitar la actualización de tus datos personales, la corrección de marcas oficiales verificadas por dirección de carrera o la baja de tu cuenta escribiendo al equipo administrativo de Fitness Factory.',
  },
] as const

interface PoliticasPrivacidadContentProps {
  variant?: 'light' | 'dark'
}

export default function PoliticasPrivacidadContent({
  variant = 'light',
}: PoliticasPrivacidadContentProps) {
  const isLight = variant === 'light'

  return (
    <div className="divide-y divide-current/15">
      {SECCIONES_PRIVACIDAD.map((sec) => (
        <article
          key={sec.numero}
          className={`py-6 first:pt-0 last:pb-0 ${
            isLight ? 'border-black/10' : 'border-white/10'
          }`}
        >
          <div className="flex items-baseline gap-3 mb-2">
            <span
              className={`font-display text-lg font-extrabold tracking-wide ${
                isLight ? 'text-[#02A8B3]' : 'text-[#02D7E5]'
              }`}
            >
              ({sec.numero})
            </span>
            <h2
              className={`font-display text-2xl font-bold uppercase tracking-tight leading-none ${
                isLight ? 'text-[#080808]' : 'text-white'
              }`}
            >
              {sec.titulo}
            </h2>
          </div>
          <p
            className={`text-sm leading-relaxed pl-9 ${
              isLight ? 'text-neutral-700' : 'text-neutral-300'
            }`}
          >
            {sec.contenido}
          </p>
        </article>
      ))}
    </div>
  )
}
