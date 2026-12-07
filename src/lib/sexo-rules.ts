import { ModalidadDupla, ModalidadEvento, SexoAtleta } from '@/src/types'

/**
 * Normaliza cualquier entrada al tipo estricto SexoAtleta ('M' | 'F') o null.
 */
export function normalizarSexo(raw: unknown): SexoAtleta | null {
  if (typeof raw !== 'string') return null
  const clean = raw.trim().toUpperCase()
  if (clean === 'M' || clean === 'HOMBRE' || clean === 'MASCULINO') return 'M'
  if (clean === 'F' || clean === 'MUJER' || clean === 'FEMENINO') return 'F'
  return null
}

/**
 * Determina si una modalidad oficial es válida para el sexo competitivo del atleta:
 * - 'M' (Hombre): INDIVIDUAL_M, DUPLA_M, DUPLA_MIXTA (jamás *_F)
 * - 'F' (Mujer):  INDIVIDUAL_F, DUPLA_F, DUPLA_MIXTA (jamás *_M)
 */
export function modalidadPermitidaParaSexo(
  sexo: SexoAtleta | null | undefined,
  modalidad: ModalidadEvento
): boolean {
  if (!sexo) return false
  if (sexo === 'M') {
    return (
      modalidad === 'INDIVIDUAL_M' ||
      modalidad === 'DUPLA_M' ||
      modalidad === 'DUPLA_MIXTA'
    )
  }
  return (
    modalidad === 'INDIVIDUAL_F' ||
    modalidad === 'DUPLA_F' ||
    modalidad === 'DUPLA_MIXTA'
  )
}

/**
 * Filtra una lista de modalidades activas de un evento según el sexo del atleta.
 */
export function filtrarModalidadesPorSexo(
  modalidades: ModalidadEvento[],
  sexo: SexoAtleta | null | undefined
): ModalidadEvento[] {
  if (!sexo) return []
  return modalidades.filter((m) => modalidadPermitidaParaSexo(sexo, m))
}

/**
 * Retorna el sexo requerido del compañero para una modalidad de dupla:
 * - DUPLA_M     -> requiere remitente 'M' y compañero 'M'
 * - DUPLA_F     -> requiere remitente 'F' y compañero 'F'
 * - DUPLA_MIXTA -> si remitente es 'M' requiere 'F'; si es 'F' requiere 'M'
 */
export function obtenerSexoCompaneroRequerido(
  sexoRemitente: SexoAtleta | null | undefined,
  modalidad: ModalidadDupla
): SexoAtleta | null {
  if (!sexoRemitente) return null
  if (modalidad === 'DUPLA_M') {
    return sexoRemitente === 'M' ? 'M' : null
  }
  if (modalidad === 'DUPLA_F') {
    return sexoRemitente === 'F' ? 'F' : null
  }
  // DUPLA_MIXTA
  return sexoRemitente === 'M' ? 'F' : 'M'
}

/**
 * Validación cruzada estricta para modalidades individuales y de dupla.
 */
export function validarModalidadIndividualSexo(
  sexo: SexoAtleta | null | undefined,
  modalidad: ModalidadEvento
): { valid: boolean; error?: string } {
  if (!sexo) {
    return {
      valid: false,
      error:
        'Primero debes seleccionar tu categoría competitiva (Hombre o Mujer) para inscribirte.',
    }
  }
  if (!modalidadPermitidaParaSexo(sexo, modalidad)) {
    return {
      valid: false,
      error:
        sexo === 'M'
          ? 'Tu categoría competitiva es Hombre (M); no puedes inscribirte en modalidades Femeninas.'
          : 'Tu categoría competitiva es Mujer (F); no puedes inscribirte en modalidades Masculinas.',
    }
  }
  return { valid: true }
}

/**
 * Validación cruzada estricta para invitaciones y aceptación de Duplas:
 * - DUPLA_M:     M + M
 * - DUPLA_F:     F + F
 * - DUPLA_MIXTA: M + F o F + M
 */
export function validarCompatibilidadDupla(
  sexoRemitente: SexoAtleta | null | undefined,
  sexoDestinatario: SexoAtleta | null | undefined,
  modalidad: ModalidadDupla
): { valid: boolean; error?: string } {
  if (!sexoRemitente) {
    return {
      valid: false,
      error:
        'Debes definir tu categoría competitiva (Hombre o Mujer) antes de competir en dupla.',
    }
  }

  if (!modalidadPermitidaParaSexo(sexoRemitente, modalidad)) {
    return {
      valid: false,
      error:
        sexoRemitente === 'M'
          ? 'Tu categoría competitiva es Hombre (M); no puedes participar en Dupla Femenina.'
          : 'Tu categoría competitiva es Mujer (F); no puedes participar en Dupla Masculina.',
    }
  }

  if (!sexoDestinatario) {
    return {
      valid: false,
      error:
        'El compañero seleccionado aún no ha definido su categoría competitiva (Hombre o Mujer) en su perfil.',
    }
  }

  const sexoRequerido = obtenerSexoCompaneroRequerido(sexoRemitente, modalidad)
  if (!sexoRequerido || sexoDestinatario !== sexoRequerido) {
    if (modalidad === 'DUPLA_M') {
      return {
        valid: false,
        error: 'La modalidad Dupla Masculina requiere dos atletas en categoría Hombre.',
      }
    }
    if (modalidad === 'DUPLA_F') {
      return {
        valid: false,
        error: 'La modalidad Dupla Femenina requiere dos atletas en categoría Mujer.',
      }
    }
    return {
      valid: false,
      error:
        'La modalidad Dupla Mixta requiere estrictamente un atleta Hombre (M) y una atleta Mujer (F).',
    }
  }

  return { valid: true }
}
