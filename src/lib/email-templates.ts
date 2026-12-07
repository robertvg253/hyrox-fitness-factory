import { ModalidadDupla, ModalidadEvento, MODALIDADES_LABELS } from '@/src/types'
import { formatFechaEvento12h } from '@/src/utils/time'

const LOGO_FF_BLACK_URL =
  'https://hbegtmhjsywbqbbgpqrg.supabase.co/storage/v1/object/public/app_assets/logo-ff-png.png'

function escapeHtml(raw: string | null | undefined): string {
  return (raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

interface BaseEmailLayoutParams {
  preheader: string
  microTag: string
  headlineLine1: string
  headlineLine2Cyan: string
  bannerText: string
  bodyHtml: string
  ctaLabel: string
  ctaUrl: string
  secondaryNote?: string
}

/**
 * Layout base HTML blindado contra inversión de Modo Oscuro en Gmail iOS y Apple Mail:
 * - Meta tags light-only (color-scheme / supported-color-schemes)
 * - Técnica background-image: linear-gradient(...) en TODOS los contenedores con color
 *   para impedir que Gmail iOS invierta fondos o haga desaparecer el logo negro.
 */
export function renderBaseEmailLayout(params: BaseEmailLayoutParams): string {
  const outerDarkBg =
    'background-color:#141416;background-image:linear-gradient(#141416,#141416);'
  const cardLightGridBg =
    'background-color:#dcdcdf;background-image:linear-gradient(to right, rgba(255,255,255,0.45) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.45) 1px, transparent 1px), linear-gradient(#dcdcdf, #dcdcdf);background-size:36px 36px, 36px 36px, 100% 100%;border:2px solid #27272a;border-radius:16px;overflow:hidden;'
  const headerLightBg =
    'background-color:#dcdcdf;background-image:linear-gradient(#dcdcdf,#dcdcdf);border-bottom:3px solid #02D7E5;'
  const badgeDarkBg =
    'background-color:#09090b;background-image:linear-gradient(#09090b,#09090b);color:#02D7E5;'
  const bannerCyanBg =
    'background-color:#02D7E5;background-image:linear-gradient(#02D7E5,#02D7E5);color:#09090b;border:2px solid #09090b;'
  const ctaDarkBg =
    'background-color:#09090b;background-image:linear-gradient(#09090b,#09090b);color:#02D7E5;border:2px solid #09090b;'
  const footerDarkBg =
    'background-color:#09090b;background-image:linear-gradient(#09090b,#09090b);color:#e4e4e7;'

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="X-UA-Compatible" content="IE=edge" />
  <meta name="color-scheme" content="light only" />
  <meta name="supported-color-schemes" content="light only" />
  <title>${escapeHtml(params.headlineLine1)} ${escapeHtml(params.headlineLine2Cyan)}</title>
  <style>
    :root {
      color-scheme: light only;
      supported-color-schemes: light only;
    }
  </style>
</head>
<body style="margin:0;padding:0;${outerDarkBg}font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;">
  <!-- Preheader oculto -->
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">
    ${escapeHtml(params.preheader)}
  </div>

  <!-- Contenedor externo oscuro blindado con linear-gradient -->
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="${outerDarkBg}width:100%;margin:0;padding:28px 12px;">
    <tr>
      <td align="center" valign="top">
        <!-- Tarjeta principal 600px en gris claro #dcdcdf con cuadrícula técnica -->
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;${cardLightGridBg}border-collapse:separate;">

          <!-- ENCABEZADO LIMPIO SOBRE GRIS CLARO (#dcdcdf) CON BORDE CIAN 3px -->
          <tr>
            <td style="${headerLightBg}padding:24px 30px 18px 30px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td align="left" valign="middle">
                    <img
                      src="${LOGO_FF_BLACK_URL}"
                      alt="Fitness Factory"
                      width="110"
                      style="display:block;width:110px;max-width:110px;height:auto;border:0;outline:none;text-decoration:none;"
                    />
                  </td>
                  <td align="right" valign="middle">
                    <span style="display:inline-block;${badgeDarkBg}font-size:11px;font-weight:900;letter-spacing:2px;text-transform:uppercase;padding:7px 12px;border:1px solid #09090b;">
                      HYROX FACTORY
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- TITULAR ESTILO FLYER EN DOS LÍNEAS -->
          <tr>
            <td style="padding:24px 30px 20px 30px;color:#09090b;">
              <p style="margin:0 0 10px 0;font-size:11px;font-weight:800;letter-spacing:3.2px;text-transform:uppercase;color:#09090b;">
                ${escapeHtml(params.microTag)}
              </p>

              <h1 style="margin:0;font-family:'Arial Narrow','Impact','Helvetica Neue',Arial,sans-serif;font-size:46px;line-height:0.94;font-weight:900;letter-spacing:-0.5px;text-transform:uppercase;color:#09090b;">
                ${escapeHtml(params.headlineLine1)}<br />
                <span style="color:#02D7E5;text-shadow:1px 1px 0 #09090b,-1px -1px 0 #09090b,1px -1px 0 #09090b,-1px 1px 0 #09090b,0 2px 0 #09090b;">
                  ${escapeHtml(params.headlineLine2Cyan)}
                </span>
              </h1>
            </td>
          </tr>

          <!-- CINTA DESTACADA (BANNER SÓLIDO CIAN BLINDADO) -->
          <tr>
            <td style="padding:0 30px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="${bannerCyanBg}">
                <tr>
                  <td style="padding:12px 16px;">
                    <p style="margin:0;font-size:13px;line-height:1.35;font-weight:900;letter-spacing:1.5px;text-transform:uppercase;color:#09090b;">
                      ${escapeHtml(params.bannerText)}
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- CUERPO DE DETALLES Y BOTÓN CTA -->
          <tr>
            <td style="padding:26px 30px 32px 30px;color:#18181b;font-size:15px;line-height:1.6;">
              ${params.bodyHtml}

              <!-- CTA PRINCIPAL SÓLIDO NEGRO CON TEXTO CIAN BLINDADO -->
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0 0 0;">
                <tr>
                  <td align="left" style="${ctaDarkBg}">
                    <a
                      href="${escapeHtml(params.ctaUrl)}"
                      target="_blank"
                      rel="noopener noreferrer"
                      style="display:inline-block;${ctaDarkBg}font-size:13px;font-weight:900;letter-spacing:1.8px;text-transform:uppercase;text-decoration:none;padding:15px 28px;border:0;"
                    >
                      ${escapeHtml(params.ctaLabel)} &rarr;
                    </a>
                  </td>
                </tr>
              </table>

              ${
                params.secondaryNote
                  ? `<p style="margin:22px 0 0 0;padding-top:16px;border-top:1px solid rgba(9,9,11,0.18);font-size:12px;line-height:1.5;color:#18181b;">
                      ${escapeHtml(params.secondaryNote)}
                    </p>`
                  : ''
              }
            </td>
          </tr>

          <!-- FOOTER OSCURO (#09090b) BLINDADO CON LINEAR-GRADIENT -->
          <tr>
            <td style="${footerDarkBg}padding:22px 30px;border-top:3px solid #02D7E5;">
              <p style="margin:0 0 6px 0;font-size:11px;font-weight:800;letter-spacing:1.4px;text-transform:uppercase;color:#02D7E5;">
                &copy; 2026 Hyrox &mdash; Fitness Factory
              </p>
              <p style="margin:0;font-size:11px;line-height:1.5;color:#e4e4e7;">
                Correo oficial generado automáticamente por la plataforma de competiciones Hyrox Fitness Factory. Tus datos de contacto son privados; solo tu nombre, categoría y tiempos oficiales aparecen en rankings publicados.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

/**
 * Plantilla 1: Correo de Bienvenida al Atleta (con o sin inscripción simultánea a un evento)
 */
export function buildBienvenidaAtletaEmail(params: {
  atletaNombre: string
  dashboardUrl: string
  competicionUrl: string
  eventoInscrito: {
    id: string
    nombre: string
    fecha: string | null
    modalidad: ModalidadEvento
  } | null
}): { subject: string; html: string; text: string } {
  const primerNombre =
    params.atletaNombre.trim().split(/\s+/)[0] || 'Atleta'

  if (params.eventoInscrito) {
    const fechaLegible = formatFechaEvento12h(
      params.eventoInscrito.fecha,
      'Fecha por confirmar'
    )
    const modalidadLabel =
      MODALIDADES_LABELS[params.eventoInscrito.modalidad] ||
      params.eventoInscrito.modalidad

    const subject = `¡Bienvenido a Hyrox Fitness Factory! Inscripción confirmada en ${params.eventoInscrito.nombre}`

    const bodyHtml = `
      <p style="margin:0 0 14px 0;font-size:16px;font-weight:800;color:#09090b;">
        Hola, ${escapeHtml(primerNombre)}:
      </p>
      <p style="margin:0 0 18px 0;color:#18181b;">
        Tu cuenta oficial de atleta ha sido activada y tu inscripción quedó confirmada para la próxima competencia.
      </p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:2px solid #09090b;border-bottom:1px solid rgba(9,9,11,0.22);margin:0 0 8px 0;">
        <tr>
          <td style="padding:10px 0;font-size:11px;font-weight:800;letter-spacing:1.5px;text-transform:uppercase;color:#18181b;width:36%;">
            Evento
          </td>
          <td style="padding:10px 0;font-size:14px;font-weight:800;color:#09090b;">
            ${escapeHtml(params.eventoInscrito.nombre)}
          </td>
        </tr>
        <tr>
          <td style="padding:10px 0;border-top:1px solid rgba(9,9,11,0.14);font-size:11px;font-weight:800;letter-spacing:1.5px;text-transform:uppercase;color:#18181b;">
            Fecha y Hora
          </td>
          <td style="padding:10px 0;border-top:1px solid rgba(9,9,11,0.14);font-size:14px;font-weight:700;color:#09090b;">
            ${escapeHtml(fechaLegible)}
          </td>
        </tr>
        <tr>
          <td style="padding:10px 0;border-top:1px solid rgba(9,9,11,0.14);font-size:11px;font-weight:800;letter-spacing:1.5px;text-transform:uppercase;color:#18181b;">
            Modalidad
          </td>
          <td style="padding:10px 0;border-top:1px solid rgba(9,9,11,0.14);font-size:14px;font-weight:800;color:#09090b;">
            ${escapeHtml(modalidadLabel)}
          </td>
        </tr>
      </table>
      <p style="margin:14px 0 0 0;font-size:13px;color:#18181b;">
        Desde tu centro de competición podrás revisar tu dorsal, asignación de heat y horarios de salida apenas sean publicados.
      </p>
    `

    const html = renderBaseEmailLayout({
      preheader: `Inscripción confirmada en ${params.eventoInscrito.nombre} (${modalidadLabel}).`,
      microTag: 'CUENTA ACTIVA + INSCRIPCIÓN CONFIRMADA',
      headlineLine1: 'LISTO PARA',
      headlineLine2Cyan: 'LA PISTA',
      bannerText: `${params.eventoInscrito.nombre} • ${fechaLegible}`,
      bodyHtml,
      ctaLabel: 'Ir a Mi Competición',
      ctaUrl: params.competicionUrl,
      secondaryNote: `Si el botón no abre directamente, copia y pega este enlace en tu navegador: ${params.competicionUrl}`,
    })

    const text = `Hola ${primerNombre},\n\nTu cuenta oficial en Hyrox Fitness Factory está activa y tu inscripción fue confirmada.\n\nEvento: ${params.eventoInscrito.nombre}\nFecha: ${fechaLegible}\nModalidad: ${modalidadLabel}\n\nAccede a tu centro de competición: ${params.competicionUrl}\n\n© 2026 Hyrox — Fitness Factory`

    return { subject, html, text }
  }

  // Bienvenida general (sin evento inscrito todavía)
  const subject =
    '¡Bienvenido a Hyrox Fitness Factory! Tu perfil de atleta está activo'

  const bodyHtml = `
    <p style="margin:0 0 14px 0;font-size:16px;font-weight:800;color:#09090b;">
      Hola, ${escapeHtml(primerNombre)}:
    </p>
    <p style="margin:0 0 14px 0;color:#18181b;">
      Tu cuenta oficial en la plataforma de competiciones <strong style="color:#09090b;">Hyrox Fitness Factory</strong> ya está activa y verificada.
    </p>
    <p style="margin:0;color:#18181b;">
      Desde tu panel de atleta podrás inscribirte en próximos Tests y Simulacros, invitar a tu compañero de dupla, consultar tus tandas de salida y hacer seguimiento de tus marcas oficiales en precisión de milisegundos (HH:MM:SS.mmm).
    </p>
  `

  const html = renderBaseEmailLayout({
    preheader:
      'Tu cuenta oficial de atleta en Hyrox Fitness Factory está lista.',
    microTag: 'BIENVENIDO A',
    headlineLine1: 'HYROX',
    headlineLine2Cyan: 'FACTORY',
    bannerText: 'PERFIL OFICIAL DE ATLETA ACTIVO • TEMPORADA 2026',
    bodyHtml,
    ctaLabel: 'Entrar a Mi Panel',
    ctaUrl: params.dashboardUrl,
    secondaryNote: `Si el botón no abre directamente, copia y pega este enlace en tu navegador: ${params.dashboardUrl}`,
  })

  const text = `Hola ${primerNombre},\n\nTu cuenta oficial en Hyrox Fitness Factory está activa y verificada.\n\nIngresa a tu panel de atleta para inscribirte en próximas competencias y consultar tus tiempos: ${params.dashboardUrl}\n\n© 2026 Hyrox — Fitness Factory`

  return { subject, html, text }
}

/**
 * Plantilla 2: Correo de Invitación Interna de Dupla
 */
export function buildInvitacionDuplaEmail(params: {
  remitenteNombre: string
  destinatarioNombre: string
  eventoNombre: string
  eventoFecha: string | null
  modalidad: ModalidadDupla
  urlAccion: string
}): { subject: string; html: string; text: string } {
  const primerNombreDest =
    params.destinatarioNombre.trim().split(/\s+/)[0] || 'Atleta'
  const fechaLegible = formatFechaEvento12h(
    params.eventoFecha,
    'Fecha por confirmar'
  )
  const modalidadLabel =
    MODALIDADES_LABELS[params.modalidad] || params.modalidad

  const subject = `${params.remitenteNombre} te invitó a ser su dupla en ${params.eventoNombre}`

  const bodyHtml = `
    <p style="margin:0 0 14px 0;font-size:16px;font-weight:800;color:#09090b;">
      Hola, ${escapeHtml(primerNombreDest)}:
    </p>
    <p style="margin:0 0 18px 0;color:#18181b;">
      <strong style="color:#09090b;">${escapeHtml(params.remitenteNombre)}</strong> te ha enviado una invitación oficial para competir juntos como dupla en la próxima competencia de Hyrox Fitness Factory.
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:2px solid #09090b;border-bottom:1px solid rgba(9,9,11,0.22);margin:0 0 8px 0;">
      <tr>
        <td style="padding:10px 0;font-size:11px;font-weight:800;letter-spacing:1.5px;text-transform:uppercase;color:#18181b;width:36%;">
          Te invita
        </td>
        <td style="padding:10px 0;font-size:14px;font-weight:800;color:#09090b;">
          ${escapeHtml(params.remitenteNombre)}
        </td>
      </tr>
      <tr>
        <td style="padding:10px 0;border-top:1px solid rgba(9,9,11,0.14);font-size:11px;font-weight:800;letter-spacing:1.5px;text-transform:uppercase;color:#18181b;">
          Evento
        </td>
        <td style="padding:10px 0;border-top:1px solid rgba(9,9,11,0.14);font-size:14px;font-weight:800;color:#09090b;">
          ${escapeHtml(params.eventoNombre)}
        </td>
      </tr>
      <tr>
        <td style="padding:10px 0;border-top:1px solid rgba(9,9,11,0.14);font-size:11px;font-weight:800;letter-spacing:1.5px;text-transform:uppercase;color:#18181b;">
          Fecha y Hora
        </td>
        <td style="padding:10px 0;border-top:1px solid rgba(9,9,11,0.14);font-size:14px;font-weight:700;color:#09090b;">
          ${escapeHtml(fechaLegible)}
        </td>
      </tr>
      <tr>
        <td style="padding:10px 0;border-top:1px solid rgba(9,9,11,0.14);font-size:11px;font-weight:800;letter-spacing:1.5px;text-transform:uppercase;color:#18181b;">
          Modalidad
        </td>
        <td style="padding:10px 0;border-top:1px solid rgba(9,9,11,0.14);font-size:14px;font-weight:800;color:#09090b;">
          ${escapeHtml(modalidadLabel)} (${escapeHtml(params.modalidad)})
        </td>
      </tr>
    </table>
    <p style="margin:14px 0 0 0;font-size:13px;color:#18181b;">
      <strong style="color:#09090b;">Importante:</strong> ninguno de los dos queda inscrito todavía. Al aceptar esta invitación desde tu panel, ambos quedarán inscritos automáticamente bajo el mismo equipo.
    </p>
  `

  const html = renderBaseEmailLayout({
    preheader: `${params.remitenteNombre} te invitó a competir juntos en ${params.eventoNombre} (${modalidadLabel}).`,
    microTag: 'INVITACIÓN DE DUPLA',
    headlineLine1: 'FORMA TU',
    headlineLine2Cyan: 'EQUIPO',
    bannerText: `${modalidadLabel} • ${params.eventoNombre}`,
    bodyHtml,
    ctaLabel: 'Aceptar o Rechazar Invitación',
    ctaUrl: params.urlAccion,
    secondaryNote: `Si el botón no abre directamente, copia y pega este enlace en tu navegador: ${params.urlAccion}`,
  })

  const text = `Hola ${primerNombreDest},\n\n${params.remitenteNombre} te invitó a ser su dupla en ${params.eventoNombre}.\n\nFecha: ${fechaLegible}\nModalidad: ${modalidadLabel} (${params.modalidad})\n\nAcepta o rechaza esta invitación directamente aquí: ${params.urlAccion}\n\n© 2026 Hyrox — Fitness Factory`

  return { subject, html, text }
}
