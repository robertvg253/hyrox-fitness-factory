import nodemailer from 'nodemailer'
import { ModalidadDupla, ModalidadEvento } from '@/src/types'
import {
  buildBienvenidaAtletaEmail,
  buildInvitacionDuplaEmail,
  buildRespuestaDuplaEmail,
} from './email-templates'

function getAppBaseUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.VERCEL_URL ||
    'http://localhost:3000'
  const withProto = raw.startsWith('http') ? raw : `https://${raw}`
  return withProto.replace(/\/+$/, '')
}

function createSmtpTransporter() {
  const host = process.env.SMTP_HOST?.trim() || 'smtp.gmail.com'
  const port = Number(process.env.SMTP_PORT || 587)
  const user = process.env.SMTP_USER?.trim()
  const pass = process.env.SMTP_PASS?.trim()

  if (!user || !pass) {
    return null
  }

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465 ? true : false, // Puerto 587 usa STARTTLS (secure: false)
    auth: {
      user,
      pass,
    },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 10000,
  })
}

function getFromHeader(): string {
  const fromName = process.env.SMTP_FROM_NAME?.trim() || 'Fitness Factory'
  const fromEmail =
    process.env.SMTP_FROM_EMAIL?.trim() ||
    process.env.SMTP_USER?.trim() ||
    'info@fitnessfactoryve.com'
  return `"${fromName}" <${fromEmail}>`
}

async function sendEmailSafe(params: {
  to: string
  subject: string
  html: string
  text: string
  tag:
    | 'BIENVENIDA_ATLETA'
    | 'INVITACION_DUPLA'
    | 'DUPLA_ACEPTADA'
    | 'DUPLA_RECHAZADA'
}): Promise<{ sent: boolean; skipped?: boolean; error?: string }> {
  const destinatario = (params.to || '').trim()
  if (!destinatario || !destinatario.includes('@')) {
    console.warn(
      `[notifications:${params.tag}] Destinatario inválido o vacío; envío omitido.`
    )
    return { sent: false, skipped: true }
  }

  const transporter = createSmtpTransporter()
  if (!transporter) {
    console.warn(
      `[notifications:${params.tag}] SMTP_USER / SMTP_PASS no configurados; envío omitido.`
    )
    return { sent: false, skipped: true }
  }

  try {
    await transporter.sendMail({
      from: getFromHeader(),
      to: destinatario,
      subject: params.subject,
      html: params.html,
      text: params.text,
    })
    return { sent: true }
  } catch (err: any) {
    console.error(
      `[notifications:${params.tag}] Error enviando correo vía SMTP:`,
      err?.message || err
    )
    return { sent: false, error: err?.message || 'Error SMTP' }
  }
}

/**
 * 1. BIENVENIDA_ATLETA:
 *    - Si evento_inscrito es null: bienvenida general con CTA a /dashboard.
 *    - Si evento_inscrito existe: bienvenida + confirmación de inscripción con CTA a /dashboard/competicion.
 */
export async function enviarCorreoBienvenidaAtleta(params: {
  atleta: { id: string; nombre: string; email: string }
  evento_inscrito: {
    id: string
    nombre: string
    fecha: string | null
    modalidad: ModalidadEvento
  } | null
}) {
  try {
    const baseUrl = getAppBaseUrl()
    const { subject, html, text } = buildBienvenidaAtletaEmail({
      atletaNombre: params.atleta.nombre,
      dashboardUrl: `${baseUrl}/dashboard`,
      competicionUrl: `${baseUrl}/dashboard/competicion`,
      eventoInscrito: params.evento_inscrito,
    })

    return await sendEmailSafe({
      to: params.atleta.email,
      subject,
      html,
      text,
      tag: 'BIENVENIDA_ATLETA',
    })
  } catch (err: any) {
    console.error(
      '[enviarCorreoBienvenidaAtleta] Excepción controlada:',
      err?.message || err
    )
    return { sent: false, error: err?.message || 'Error inesperado' }
  }
}

/**
 * 2. INVITACION_DUPLA:
 *    - Asunto: "[Nombre Remitente] te invitó a ser su dupla en [Nombre Evento]"
 *    - Botón directo a ${NEXT_PUBLIC_APP_URL}/dashboard/competicion?invitacion=${invitacionId}
 */
export async function enviarCorreoInvitacionDupla(params: {
  invitacion_id: string
  remitente: { nombre: string }
  destinatario: { nombre: string; email: string }
  evento: { id: string; nombre: string; fecha: string | null }
  modalidad: ModalidadDupla
}) {
  try {
    const baseUrl = getAppBaseUrl()
    const urlAccion = `${baseUrl}/dashboard/competicion?invitacion=${encodeURIComponent(
      params.invitacion_id
    )}`

    const { subject, html, text } = buildInvitacionDuplaEmail({
      remitenteNombre: params.remitente.nombre,
      destinatarioNombre: params.destinatario.nombre,
      eventoNombre: params.evento.nombre,
      eventoFecha: params.evento.fecha,
      modalidad: params.modalidad,
      urlAccion,
    })

    return await sendEmailSafe({
      to: params.destinatario.email,
      subject,
      html,
      text,
      tag: 'INVITACION_DUPLA',
    })
  } catch (err: any) {
    console.error(
      '[enviarCorreoInvitacionDupla] Excepción controlada:',
      err?.message || err
    )
    return { sent: false, error: err?.message || 'Error inesperado' }
  }
}

/**
 * 3. DUPLA_ACEPTADA / DUPLA_RECHAZADA:
 *    Notifica a quien envió la invitación (remitente) cuando su compañero acepta o rechaza.
 */
export async function enviarCorreoRespuestaDupla(params: {
  decision: 'ACEPTADA' | 'RECHAZADA'
  remitente: { nombre: string; email: string }
  destinatario: { nombre: string }
  evento: { id: string; nombre: string; fecha: string | null }
  modalidad: ModalidadDupla
}) {
  try {
    const baseUrl = getAppBaseUrl()
    const competicionUrl =
      params.decision === 'RECHAZADA'
        ? `${baseUrl}/dashboard/competicion?reinvitarEvento=${encodeURIComponent(
            params.evento.id
          )}&modalidad=${encodeURIComponent(params.modalidad)}#evento-card-${
            params.evento.id
          }`
        : `${baseUrl}/dashboard/competicion`

    const { subject, html, text } = buildRespuestaDuplaEmail({
      decision: params.decision,
      remitenteNombre: params.remitente.nombre,
      destinatarioNombre: params.destinatario.nombre,
      eventoNombre: params.evento.nombre,
      eventoFecha: params.evento.fecha,
      modalidad: params.modalidad,
      competicionUrl,
    })

    return await sendEmailSafe({
      to: params.remitente.email,
      subject,
      html,
      text,
      tag: params.decision === 'ACEPTADA' ? 'DUPLA_ACEPTADA' : 'DUPLA_RECHAZADA',
    })
  } catch (err: any) {
    console.error(
      '[enviarCorreoRespuestaDupla] Excepción controlada:',
      err?.message || err
    )
    return { sent: false, error: err?.message || 'Error inesperado' }
  }
}
