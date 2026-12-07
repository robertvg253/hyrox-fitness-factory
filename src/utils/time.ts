/**
 * Motor de Utilidades de Tiempo de Alta Precisión (HH:MM:SS.mmm)
 * ----------------------------------------------------------------------------
 * Conversión bidireccional exacta entre milisegundos (`tiempo_ms` integer)
 * y representación visual `HH:MM:SS.mmm` (Horas, Minutos, Segundos, Milisegundos)
 * con validadores estrictos de rango:
 *   - Horas: >= 0 (00-99)
 *   - Minutos: 00-59
 *   - Segundos: 00-59
 *   - Milisegundos: 000-999
 */

export interface TimeValidationResult {
  valid: boolean;
  error?: string;
  hours?: number;
  minutes?: number;
  seconds?: number;
  milliseconds?: number;
  tiempoMs?: number;
  formatted?: string;
}

const MS_PER_SECOND = 1000;
const MS_PER_MINUTE = 60 * MS_PER_SECOND; // 60,000
const MS_PER_HOUR = 60 * MS_PER_MINUTE;   // 3,600,000

/**
 * Convierte un entero `tiempo_ms` (milisegundos) al formato visual exacto `HH:MM:SS.mmm`.
 * Si el valor es inválido, nulo o <= 0, retorna `fallback` (por defecto `'--:--:--.---'`).
 */
export function formatMsToTime(
  tiempoMs: number | null | undefined,
  fallback: string = '--:--:--.---'
): string {
  if (
    tiempoMs === null ||
    tiempoMs === undefined ||
    typeof tiempoMs !== 'number' ||
    !Number.isFinite(tiempoMs) ||
    tiempoMs <= 0
  ) {
    return fallback;
  }

  const totalMs = Math.round(tiempoMs);
  const hours = Math.floor(totalMs / MS_PER_HOUR);
  const remainderAfterHours = totalMs % MS_PER_HOUR;

  const minutes = Math.floor(remainderAfterHours / MS_PER_MINUTE);
  const remainderAfterMinutes = remainderAfterHours % MS_PER_MINUTE;

  const seconds = Math.floor(remainderAfterMinutes / MS_PER_SECOND);
  const milliseconds = remainderAfterMinutes % MS_PER_SECOND;

  const hh = hours.toString().padStart(2, '0');
  const mm = minutes.toString().padStart(2, '0');
  const ss = seconds.toString().padStart(2, '0');
  const mmm = milliseconds.toString().padStart(3, '0');

  return `${hh}:${mm}:${ss}.${mmm}`;
}

/**
 * Alias descriptivo para conversión de `tiempo_ms` a `HH:MM:SS.mmm`.
 */
export const msToTimeFormat = formatMsToTime;

/**
 * Convierte segundos heredados (`tiempo_segundos`) a milisegundos (`tiempo_ms`).
 */
export function secondsToMs(seconds: number | null | undefined): number | null {
  if (
    seconds === null ||
    seconds === undefined ||
    typeof seconds !== 'number' ||
    !Number.isFinite(seconds) ||
    seconds <= 0
  ) {
    return null;
  }
  return Math.round(seconds * MS_PER_SECOND);
}

/**
 * Resuelve el tiempo en milisegundos priorizando `tiempo_ms` y usando
 * `tiempo_segundos * 1000` como respaldo retrocompatible.
 */
export function resolveTiempoMs(
  tiempoMs?: number | null,
  tiempoSegundos?: number | null
): number | null {
  if (typeof tiempoMs === 'number' && Number.isFinite(tiempoMs) && tiempoMs > 0) {
    return Math.round(tiempoMs);
  }
  return secondsToMs(tiempoSegundos);
}

/**
 * Valida estrictamente los componentes numéricos de un tiempo:
 * - hours: entero >= 0
 * - minutes: entero entre 0 y 59
 * - seconds: entero entre 0 y 59
 * - milliseconds: entero entre 0 y 999
 */
export function validateTimeParts(
  hours: number,
  minutes: number,
  seconds: number,
  milliseconds: number
): TimeValidationResult {
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    !Number.isInteger(seconds) ||
    !Number.isInteger(milliseconds)
  ) {
    return {
      valid: false,
      error: 'Todos los componentes del tiempo deben ser números enteros.',
    };
  }

  if (hours < 0 || hours > 99) {
    return {
      valid: false,
      error: 'Las horas deben estar entre 00 y 99.',
    };
  }

  if (minutes < 0 || minutes > 59) {
    return {
      valid: false,
      error: 'Los minutos deben estar entre 00 y 59.',
    };
  }

  if (seconds < 0 || seconds > 59) {
    return {
      valid: false,
      error: 'Los segundos deben estar entre 00 y 59.',
    };
  }

  if (milliseconds < 0 || milliseconds > 999) {
    return {
      valid: false,
      error: 'Los milisegundos deben estar entre 000 y 999.',
    };
  }

  const tiempoMs =
    hours * MS_PER_HOUR +
    minutes * MS_PER_MINUTE +
    seconds * MS_PER_SECOND +
    milliseconds;

  if (tiempoMs <= 0) {
    return {
      valid: false,
      error: 'El tiempo total debe ser mayor a 00:00:00.000.',
    };
  }

  return {
    valid: true,
    hours,
    minutes,
    seconds,
    milliseconds,
    tiempoMs,
    formatted: formatMsToTime(tiempoMs),
  };
}

/**
 * Validador estricto del formato visual canónico `HH:MM:SS.mmm`.
 * Exige explícitamente:
 * - HH: 2 dígitos (00-99)
 * - MM: 2 dígitos (00-59)
 * - SS: 2 dígitos (00-59)
 * - mmm: 3 dígitos (000-999)
 */
export function validateStrictHHMMSSmmm(input: string): TimeValidationResult {
  const clean = (input || '').trim();
  const strictRegex = /^(\d{2}):(\d{2}):(\d{2})\.(\d{3})$/;
  const match = clean.match(strictRegex);

  if (!match) {
    return {
      valid: false,
      error: 'Formato inválido. Usa exactamente HH:MM:SS.mmm (ej. 01:05:23.450).',
    };
  }

  const hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const seconds = parseInt(match[3], 10);
  const milliseconds = parseInt(match[4], 10);

  return validateTimeParts(hours, minutes, seconds, milliseconds);
}

/**
 * Parsea y valida una cadena de tiempo hacia `tiempo_ms` (integer).
 * Soporta formato canónico `HH:MM:SS.mmm` y también normaliza entradas humanas seguras:
 * - `HH:MM:SS.mmm` (ej. "01:02:15.340")
 * - `MM:SS.mmm`    (ej. "42:15.340" -> 00:42:15.340)
 * - `HH:MM:SS`     (ej. "01:02:15" -> 01:02:15.000)
 * - `MM:SS`        (ej. "42:15" -> 00:42:15.000)
 * Validando siempre con rigor estricto:
 *   minutos 00-59, segundos 00-59 y milisegundos 000-999.
 */
export function parseTimeToMs(input: string): TimeValidationResult {
  const clean = (input || '').trim();
  if (!clean) {
    return {
      valid: false,
      error: 'El tiempo no puede estar vacío.',
    };
  }

  // Separar parte de milisegundos si existe punto
  const dotParts = clean.split('.');
  if (dotParts.length > 2) {
    return {
      valid: false,
      error: 'Formato inválido. Solo se permite un separador de milisegundos (.).',
    };
  }

  const timePart = dotParts[0];
  const msPartRaw = dotParts[1];

  let milliseconds = 0;
  if (msPartRaw !== undefined) {
    if (!/^\d{1,3}$/.test(msPartRaw)) {
      return {
        valid: false,
        error: 'Los milisegundos deben tener entre 1 y 3 dígitos numéricos (000-999).',
      };
    }
    milliseconds = parseInt(msPartRaw.padEnd(3, '0'), 10);
  }

  const colonParts = timePart.split(':');
  if (colonParts.length !== 2 && colonParts.length !== 3) {
    return {
      valid: false,
      error: 'Formato inválido. Usa HH:MM:SS.mmm (ej. 00:42:15.250).',
    };
  }

  if (colonParts.some((p) => !/^\d{1,2}$/.test(p))) {
    return {
      valid: false,
      error: 'Horas, minutos y segundos deben ser valores numéricos de 1 o 2 dígitos.',
    };
  }

  let hours = 0;
  let minutes = 0;
  let seconds = 0;

  if (colonParts.length === 3) {
    hours = parseInt(colonParts[0], 10);
    minutes = parseInt(colonParts[1], 10);
    seconds = parseInt(colonParts[2], 10);
  } else {
    minutes = parseInt(colonParts[0], 10);
    seconds = parseInt(colonParts[1], 10);
  }

  return validateTimeParts(hours, minutes, seconds, milliseconds);
}

/**
 * Convierte directamente una cadena `HH:MM:SS.mmm` a `tiempo_ms` (number) o `null` si es inválida.
 */
export function timeFormatToMs(input: string): number | null {
  const result = parseTimeToMs(input);
  return result.valid && typeof result.tiempoMs === 'number' ? result.tiempoMs : null;
}

/**
 * Formatea una diferencia en milisegundos (`diffMs = resultadoMs - promedioMs`)
 * mostrando signo `+` o `-` en formato `±HH:MM:SS.mmm`.
 */
export function formatDiffMs(diffMs: number | null | undefined): string {
  if (diffMs === null || diffMs === undefined || !Number.isFinite(diffMs)) {
    return '—';
  }
  if (diffMs === 0) {
    return '00:00:00.000';
  }
  const sign = diffMs < 0 ? '-' : '+';
  const absFormatted = formatMsToTime(Math.abs(Math.round(diffMs)), '00:00:00.000');
  return `${sign}${absFormatted}`;
}

/**
 * Máscara interactiva para inputs de tiempo `HH:MM:SS.mmm`.
 * Acepta dígitos y coloca automáticamente `:` y `.` conforme el juez o admin escribe.
 * Hasta 9 dígitos -> `HH:MM:SS.mmm`.
 */
export function formatInputMaskHHMMSSmmm(raw: string): string {
  // Si el usuario ya está escribiendo con ':' o '.', preservar estructura limpia
  const cleaned = raw.replace(/[^\d:.]/g, '');
  if (cleaned.includes(':') || cleaned.includes('.')) {
    return cleaned.slice(0, 12);
  }

  const digits = raw.replace(/\D/g, '').slice(0, 9);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}:${digits.slice(2)}`;
  if (digits.length <= 6) {
    return `${digits.slice(0, 2)}:${digits.slice(2, 4)}:${digits.slice(4)}`;
  }
  return `${digits.slice(0, 2)}:${digits.slice(2, 4)}:${digits.slice(4, 6)}.${digits.slice(6, 9)}`;
}

// ============================================================================
// ESTANDARIZACIÓN GLOBAL DE HORA EN FORMATO 12 HORAS (AM / PM)
// ============================================================================

export interface Hora12hParts {
  hour: string;   // '01'..'12'
  minute: string; // '00'..'59'
  period: 'AM' | 'PM';
}

/**
 * Convierte cualquier cadena de hora (24h como "14:30", "08:00", o 12h como "2:30 pm")
 * al formato canónico estricto de 12 horas con AM / PM: `hh:mm AM` o `hh:mm PM` (ej. `08:00 AM`, `03:40 PM`).
 */
export function formatHora12h(
  raw: string | null | undefined,
  fallback: string = ''
): string {
  const clean = (raw || '').trim();
  if (!clean) return fallback;

  // Caso 1: Ya incluye AM o PM (ej. "8:05 am", "03:40 PM", "14:20 PM")
  const match12 = clean.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*([aApP]\.?[mM]\.?)$/);
  if (match12) {
    let h = parseInt(match12[1], 10);
    const m = Math.min(59, Math.max(0, parseInt(match12[2], 10) || 0));
    const rawPeriod = match12[3].toUpperCase().replace(/\./g, '');
    let period: 'AM' | 'PM' = rawPeriod === 'PM' ? 'PM' : 'AM';

    if (h === 0) {
      h = 12;
      period = 'AM';
    } else if (h > 12) {
      h = h - 12;
      period = 'PM';
    }
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')} ${period}`;
  }

  // Caso 2: Formato 24 horas HH:MM o HH:MM:SS (ej. "08:00", "15:40", "00:30")
  const match24 = clean.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (match24) {
    const h24 = Math.min(23, Math.max(0, parseInt(match24[1], 10) || 0));
    const m = Math.min(59, Math.max(0, parseInt(match24[2], 10) || 0));
    const period: 'AM' | 'PM' = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${h12.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')} ${period}`;
  }

  return clean;
}

/**
 * Descompone una hora (12h o 24h) en sus partes `{ hour: '01'..'12', minute: '00'..'59', period: 'AM' | 'PM' }`.
 */
export function parseHora12hParts(
  raw: string | null | undefined
): Hora12hParts {
  const formatted = formatHora12h(raw, '08:00 AM');
  const match = formatted.match(/^(\d{2}):(\d{2})\s+(AM|PM)$/);
  if (match) {
    return {
      hour: match[1],
      minute: match[2],
      period: match[3] as 'AM' | 'PM',
    };
  }
  return { hour: '08', minute: '00', period: 'AM' };
}

/**
 * Construye la cadena canónica `hh:mm AM/PM` a partir de sus partes.
 */
export function buildHora12h(parts: Hora12hParts): string {
  const hNum = Math.min(12, Math.max(1, parseInt(parts.hour, 10) || 8));
  const mNum = Math.min(59, Math.max(0, parseInt(parts.minute, 10) || 0));
  const period: 'AM' | 'PM' = parts.period === 'PM' ? 'PM' : 'AM';
  return `${hNum.toString().padStart(2, '0')}:${mNum.toString().padStart(2, '0')} ${period}`;
}

// ============================================================================
// ZONA HORARIA OFICIAL DE VENEZUELA (America/Caracas • UTC-4)
// ============================================================================

export const VENEZUELA_TIMEZONE = 'America/Caracas';
export const VENEZUELA_UTC_OFFSET = '-04:00';

export interface FechaHoraCaracasParts {
  /** Fecha en formato YYYY-MM-DD (o '' si no está definida) */
  fecha: string;
  /** Hora en formato 12h ('01'..'12') */
  hour: string;
  /** Minutos ('00'..'59') */
  minute: string;
  /** Periodo explícito AM / PM */
  period: 'AM' | 'PM';
}

export function getDefaultFechaHoraCaracas(): FechaHoraCaracasParts {
  return {
    fecha: '',
    hour: '08',
    minute: '00',
    period: 'AM',
  };
}

/**
 * Extrae fecha (YYYY-MM-DD), hora (01-12), minutos (00-59) y AM/PM desde un
 * timestamp ISO/timestamptz usando explícitamente la zona horaria de Venezuela
 * (`America/Caracas`, UTC-4), sin depender jamás de la zona del servidor UTC ni del navegador.
 */
export function extractFechaHoraCaracas(
  iso: string | null | undefined
): FechaHoraCaracasParts {
  if (!iso) return getDefaultFechaHoraCaracas();
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return getDefaultFechaHoraCaracas();

    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: VENEZUELA_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });

    const parts = formatter.formatToParts(d);
    const get = (type: Intl.DateTimeFormatPartTypes) =>
      parts.find((p) => p.type === type)?.value || '';

    const year = get('year');
    const month = get('month').padStart(2, '0');
    const day = get('day').padStart(2, '0');
    let hourNum = parseInt(get('hour'), 10);
    if (!Number.isFinite(hourNum) || hourNum < 1 || hourNum > 12) {
      hourNum = 12;
    }
    const minute = get('minute').padStart(2, '0');
    const rawPeriod = get('dayPeriod').toUpperCase();
    const period: 'AM' | 'PM' = rawPeriod.includes('PM') ? 'PM' : 'AM';

    return {
      fecha: `${year}-${month}-${day}`,
      hour: hourNum.toString().padStart(2, '0'),
      minute,
      period,
    };
  } catch {
    return getDefaultFechaHoraCaracas();
  }
}

/**
 * Convierte fecha (YYYY-MM-DD) + hora 12h (01-12) + minutos (00-59) + AM/PM
 * a formato 24h y construye el timestamp ISO 8601 con offset explícito de Venezuela (`-04:00`).
 * Reglas:
 *   - 12:xx AM -> 00:xx
 *   - 01:xx–11:xx AM -> 01:xx–11:xx
 *   - 12:xx PM -> 12:xx
 *   - 01:xx–11:xx PM -> 13:xx–23:xx
 * Ejemplo: 2026-12-20, 04:00 PM -> "2026-12-20T16:00:00-04:00"
 */
export function buildVenezuelaTimestamp(
  parts: FechaHoraCaracasParts | null | undefined
): string | null {
  if (!parts || !parts.fecha) return null;
  const fechaLimpia = parts.fecha.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaLimpia)) return null;

  const h12 = Math.min(12, Math.max(1, parseInt(parts.hour, 10) || 12));
  const min = Math.min(59, Math.max(0, parseInt(parts.minute, 10) || 0));
  const period: 'AM' | 'PM' = parts.period === 'PM' ? 'PM' : 'AM';

  let h24 = h12;
  if (period === 'AM') {
    h24 = h12 === 12 ? 0 : h12;
  } else {
    h24 = h12 === 12 ? 12 : h12 + 12;
  }

  const hh24 = h24.toString().padStart(2, '0');
  const mm = min.toString().padStart(2, '0');

  return `${fechaLimpia}T${hh24}:${mm}:00${VENEZUELA_UTC_OFFSET}`;
}

/**
 * Normaliza una fecha de evento recibida por servidor asegurando offset de Venezuela (`-04:00`)
 * cuando viene sin zona horaria explícita.
 */
export function normalizarFechaEventoVenezuela(
  input: string | null | undefined
): string | null {
  if (!input) return null;
  const clean = input.trim();
  if (!clean) return null;

  // Si ya trae offset explícito (+HH:MM, -HH:MM) o sufijo Z
  if (/([zZ]|[+-]\d{2}:\d{2})$/.test(clean)) {
    const parsed = new Date(clean);
    return isNaN(parsed.getTime()) ? null : clean;
  }

  // Si viene como YYYY-MM-DDTHH:mm o YYYY-MM-DDTHH:mm:ss sin offset -> asumir Venezuela (-04:00)
  const matchLocal = clean.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::(\d{2}))?$/);
  if (matchLocal) {
    const seg = matchLocal[3] || '00';
    return `${matchLocal[1]}T${matchLocal[2]}:${seg}${VENEZUELA_UTC_OFFSET}`;
  }

  // Si viene solo fecha YYYY-MM-DD -> 08:00 AM Venezuela
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    return `${clean}T08:00:00${VENEZUELA_UTC_OFFSET}`;
  }

  const fallbackDate = new Date(clean);
  return isNaN(fallbackDate.getTime()) ? null : fallbackDate.toISOString();
}

/**
 * Formatea una fecha ISO de evento mostrando fecha legible y hora en formato 12h (AM/PM)
 * estrictamente en la zona horaria oficial de Venezuela (`America/Caracas`, UTC-4),
 * de forma 100% determinística entre SSR y cliente.
 */
export function formatFechaEvento12h(
  iso: string | null | undefined,
  fallback: string = 'Fecha por definir'
): string {
  if (!iso) return fallback;
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return fallback;

    const meses = [
      'Ene',
      'Feb',
      'Mar',
      'Abr',
      'May',
      'Jun',
      'Jul',
      'Ago',
      'Sep',
      'Oct',
      'Nov',
      'Dic',
    ];

    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: VENEZUELA_TIMEZONE,
      year: 'numeric',
      month: 'numeric',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });

    const parts = formatter.formatToParts(d);
    const get = (type: Intl.DateTimeFormatPartTypes) =>
      parts.find((p) => p.type === type)?.value || '';

    const dia = get('day').padStart(2, '0');
    const mesIdx = Math.min(11, Math.max(0, (parseInt(get('month'), 10) || 1) - 1));
    const mes = meses[mesIdx];
    const anio = get('year');
    const h12 = (parseInt(get('hour'), 10) || 12).toString().padStart(2, '0');
    const min = get('minute').padStart(2, '0');
    const period: 'AM' | 'PM' = get('dayPeriod').toUpperCase().includes('PM')
      ? 'PM'
      : 'AM';

    return `${dia} ${mes} ${anio} • ${h12}:${min} ${period}`;
  } catch {
    return fallback;
  }
}

