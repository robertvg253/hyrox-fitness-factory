export type EstadoOrden = 
  | 'PENDIENTE'
  | 'ENVIADO'
  | 'APROBADO'
  | 'RECHAZADO'
  | 'EXPIRADO'
  | 'ERROR'
  | 'POR_CONCILIAR'
  | 'CANCELADO';

export type EstadoSuscripcion = 
  | 'ACTIVO'
  | 'INACTIVO'
  | 'CANCELADO';

export interface Suscripcion {
  id: string;
  usuario_id: string;
  plan_id: string;
  estado: EstadoSuscripcion;
  fecha_inicio?: string;
  fecha_corte?: string;
  sesiones_restantes?: number | null;
}

export interface Plan {
  id: string;
  nombre: string;
  precio_usd: number;
  sedes?: string[]; // UUIDs o nombres
  estado?: 'ACTIVO' | 'INACTIVO' | 'ARCHIVADO';
  tipo?: 'TIEMPO' | 'SESIONES';
  sesiones_total?: number | null;
}

export type MetodoPago = 
  | 'EFECTIVO'
  | 'ZELLE'
  | 'PAGO_MOVIL'
  | 'PUNTO_DE_VENTA'
  | 'TRANSFERENCIA'
  | 'COBRO_MOVIL'
  | 'MIXTO';

export interface MetadataOrden {
  origin?: string;
  timestamp?: string;
  r4_raw?: any;
  r4_error?: any;
  bank?: string;
  exchange_rate?: string | number;
  webhook_processed_at?: string;
  // Campos de conciliación y pago manual
  responsable_id?: string;
  responsable_nombre?: string;
  metodo_pago?: MetodoPago;
  referencia?: string;
  pagos_desglosados?: {
    metodo: MetodoPago;
    monto: number;
    titular?: string;
    banco?: string;
    referencia?: string;
  }[];
  fecha_corte_anterior?: string | Date;
  [key: string]: any; // Firma index para permitir flexilibidad (ej: metadata actual en Supabase)
}

// ============================================================================
// TIPOS HYROX: CATEGORÍAS, SIMULACIONES, EQUIPOS Y PREINSCRIPCIONES
// ============================================================================

export type TipoCategoria = 'individual' | 'dupla';

export interface Categoria {
  id: string;
  nombre: string;
  tipo: TipoCategoria;
  genero?: 'masculino' | 'femenino' | 'mixto' | string | null;
}

export interface SimulacionCategoria {
  simulacion_id: string;
  categoria_id: string;
  categorias?: Categoria;
}

export interface ParticipanteSimulacion {
  id: string;
  simulacion_id: string;
  evento_id?: string | null;
  usuario_id: string;
  dorsal?: string | null;
  heat_asignado?: string | null;
  salida_asignada?: string | null;
  promedio_previo_segundos?: number | null;
  promedio_previo_ms?: number | null;
  tiempo_resultado_segundos?: number | null;
  tiempo_ms?: number | null;
  modalidad?: ModalidadEvento | string | null;
  asistio?: boolean | null;
  categoria_id?: string | null;
  partner_nombres?: string | null;
}

export interface Preinscripcion {
  id: string;
  email: string;
  nombres: string;
  categoria_id?: string | null;
  partner_email?: string | null;
  partner_nombres?: string | null;
  reclamado: boolean;
  creado_en?: string;
  telefono?: string | null;
  genero?: string | null;
  simulacion_id?: string | null;
  heat_asignado?: string | null;
  salida_asignada?: string | null;
}

export interface Simulacion {
  id: string;
  nombre: string;
  estado: 'PENDIENTE' | 'EN_CURSO' | 'FINALIZADA';
  tabla_liberada?: boolean;
  heats_liberados?: boolean;
  fecha_creacion?: string;
}

export interface TiempoHistorico {
  id?: string;
  usuario_id: string;
  evento_id?: string | null;
  numero_test: number;
  tiempo_segundos: number;
  tiempo_ms?: number | null;
  modalidad?: ModalidadEvento | string | null;
  creado_en?: string;
}

export interface TiempoPreinscrito {
  id?: string;
  email: string;
  numero_test: number;
  tiempo_segundos: number;
  creado_en?: string;
}

// ============================================================================
// SPRINT 2: ARQUITECTURA MULTI-EVENTO (N TESTS Y N SIMULACROS) + MILISEGUNDOS
// ============================================================================

export type TipoEvento = 'TEST' | 'SIMULACRO';

export type EstadoEvento =
  | 'BORRADOR'
  | 'INSCRIPCIONES_ABIERTAS'
  | 'INSCRIPCIONES_CERRADAS'
  | 'FINALIZADO'
  | 'ARCHIVADO';

export type ModalidadEvento =
  | 'INDIVIDUAL_M'
  | 'INDIVIDUAL_F'
  | 'DUPLA_M'
  | 'DUPLA_F'
  | 'DUPLA_MIXTA';

export interface ConfiguracionHeat {
  id: string;
  numero: number;
  nombre: string;
  modalidad: ModalidadEvento;
  capacidad_maxima: number;
  hora_salida?: string | null;
}

export interface ModalidadMetadata {
  code: ModalidadEvento;
  label: string;
  shortLabel: string;
  tipo: 'individual' | 'dupla';
}

export const MODALIDADES_EVENTO: ModalidadMetadata[] = [
  {
    code: 'INDIVIDUAL_M',
    label: 'Individual Masculino',
    shortLabel: 'Individual M',
    tipo: 'individual',
  },
  {
    code: 'INDIVIDUAL_F',
    label: 'Individual Femenino',
    shortLabel: 'Individual F',
    tipo: 'individual',
  },
  {
    code: 'DUPLA_M',
    label: 'Dupla Masculina',
    shortLabel: 'Dupla M',
    tipo: 'dupla',
  },
  {
    code: 'DUPLA_F',
    label: 'Dupla Femenina',
    shortLabel: 'Dupla F',
    tipo: 'dupla',
  },
  {
    code: 'DUPLA_MIXTA',
    label: 'Dupla Mixta',
    shortLabel: 'Dupla Mixta',
    tipo: 'dupla',
  },
];

export const MODALIDADES_LABELS: Record<ModalidadEvento, string> = {
  INDIVIDUAL_M: 'Individual Masculino',
  INDIVIDUAL_F: 'Individual Femenino',
  DUPLA_M: 'Dupla Masculina',
  DUPLA_F: 'Dupla Femenina',
  DUPLA_MIXTA: 'Dupla Mixta',
};

export interface Evento {
  id: string;
  nombre: string;
  tipo: TipoEvento;
  estado: EstadoEvento;
  fecha_evento: string | null;
  modalidades_activas: ModalidadEvento[];
  configuracion_heats?: ConfiguracionHeat[];
  descripcion?: string | null;
  ubicacion?: string | null;
  tabla_liberada?: boolean;
  heats_liberados?: boolean;
  created_at?: string;
  updated_at?: string;
}

export type EstadoInscripcionEvento = 'PENDIENTE' | 'CONFIRMADA' | 'CANCELADA';

export interface InscripcionEvento {
  id: string;
  evento_id: string;
  usuario_id: string;
  modalidad: ModalidadEvento;
  estado: EstadoInscripcionEvento;
  partner_nombres?: string | null;
  partner_usuario_id?: string | null;
  equipo_id?: string | null;
  dorsal?: string | null;
  heat_asignado?: string | null;
  salida_asignada?: string | null;
  created_at?: string;
  updated_at?: string;
  eventos?: Evento | null;
}

export type ModalidadDupla = 'DUPLA_M' | 'DUPLA_F' | 'DUPLA_MIXTA';

export type EstadoInvitacionDupla =
  | 'PENDIENTE'
  | 'ACEPTADA'
  | 'RECHAZADA'
  | 'CANCELADA';

export interface InvitacionDupla {
  id: string;
  evento_id: string;
  modalidad: ModalidadDupla;
  remitente_id: string;
  destinatario_id: string;
  estado: EstadoInvitacionDupla;
  equipo_id?: string | null;
  created_at: string;
}

export type SexoAtleta = 'M' | 'F';

export const SEXO_ATLETA_LABELS: Record<SexoAtleta, string> = {
  M: 'Hombre',
  F: 'Mujer',
};

export interface UsuarioConsentimiento {
  acepto_terminos: boolean;
  acepto_privacidad_at?: string | null;
}

export type EstadoParticipacionResultado = 'CLASIFICADO' | 'DNF' | 'DNS' | 'PENDIENTE';

export interface ResultadoEvento {
  id: string;
  evento_id: string;
  usuario_id: string;
  inscripcion_id?: string | null;
  modalidad: ModalidadEvento;
  dorsal?: string | null;
  heat_asignado?: string | null;
  salida_asignada?: string | null;
  partner_nombres?: string | null;
  tiempo_ms: number | null;
  promedio_previo_ms?: number | null;
  estado_participacion: EstadoParticipacionResultado;
  created_at?: string;
  updated_at?: string;
  eventos?: Evento | null;
}
