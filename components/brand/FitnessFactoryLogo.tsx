import React from 'react'
import Image from 'next/image'

const LOGO_DARK_ON_LIGHT_URL =
  'https://hbegtmhjsywbqbbgpqrg.supabase.co/storage/v1/object/public/app_assets/logo-ff-png.png'

interface FitnessFactoryLogoProps {
  /** 'onDark' usa el logo claro oficial para fondos #080808; 'onLight' usa el logo negro oficial para fondos #FFFFFF */
  tone?: 'onDark' | 'onLight'
  size?: 'sm' | 'md' | 'lg'
  priority?: boolean
  className?: string
}

const SIZE_MAP = {
  sm: { width: 82, height: 28, heightClass: 'h-6' },
  md: { width: 108, height: 36, heightClass: 'h-7' },
  lg: { width: 132, height: 44, heightClass: 'h-9' },
} as const

/**
 * Logo oficial de Fitness Factory con contraste garantizado y proporciones seguras
 * (sin advertencias de aspect-ratio de Next.js <Image>).
 */
export default function FitnessFactoryLogo({
  tone = 'onDark',
  size = 'md',
  priority = false,
  className = '',
}: FitnessFactoryLogoProps) {
  const dims = SIZE_MAP[size]

  if (tone === 'onLight') {
    return (
      <img
        src={LOGO_DARK_ON_LIGHT_URL}
        alt="Fitness Factory"
        width={dims.width}
        height={dims.height}
        className={`${dims.heightClass} w-auto object-contain block select-none ${className}`.trim()}
      />
    )
  }

  return (
    <Image
      src="/images/LOGO TEXTURA01.png"
      alt="Fitness Factory"
      width={dims.width}
      height={dims.height}
      priority={priority}
      style={{ width: 'auto', height: 'auto' }}
      className={`${dims.heightClass} max-h-9 object-contain block select-none ${className}`.trim()}
    />
  )
}
