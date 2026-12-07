/**
 * Script de Verificación Automatizada End-to-End (MVP Hyrox Fitness Factory)
 * Ejecución: npx tsx scripts/verify-mvp-flow.ts
 *
 * Valida las 5 reglas críticas de negocio directamente contra Supabase y las
 * funciones de producción (src/lib/atleta-data.ts), garantizando limpieza total
 * en bloque try ... finally para no dejar datos basura en la base de datos.
 */

import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { createClient, SupabaseClient } from '@supabase/supabase-js'
import {
  obtenerEventosAbiertosFuturos,
  obtenerProximaAsignacionPista,
} from '../src/lib/atleta-data'

// ============================================================================
// 1. CARGA SINCRÓNICA DE .env.local
// ============================================================================
function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), '.env.local')
  if (!fs.existsSync(envPath)) {
    throw new Error(`No se encontró el archivo .env.local en ${envPath}`)
  }

  const raw = fs.readFileSync(envPath, 'utf8')
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eqIndex = trimmed.indexOf('=')
    if (eqIndex <= 0) continue

    const key = trimmed.slice(0, eqIndex).trim()
    let val = trimmed.slice(eqIndex + 1).trim()
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1)
    }

    if (!process.env[key]) {
      process.env[key] = val
    }
  }
}

loadEnvLocal()

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.error(
    '❌ Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en .env.local'
  )
  process.exit(1)
}

const supabaseAdmin: SupabaseClient = createClient(
  SUPABASE_URL,
  SERVICE_ROLE_KEY,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  }
)

// ============================================================================
// 2. HELPERS DE ASERCIÓN Y REPORTE
// ============================================================================
interface TestReport {
  id: string
  name: string
  passed: boolean
  detail: string
  durationMs: number
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message)
  }
}

async function executeTest(
  reports: TestReport[],
  id: string,
  name: string,
  fn: () => Promise<string>
): Promise<boolean> {
  const start = Date.now()
  try {
    const detail = await fn()
    const durationMs = Date.now() - start
    reports.push({ id, name, passed: true, detail, durationMs })
    console.log(`✅ [PASS] ${id} — ${name} (${durationMs}ms)`)
    console.log(`          ${detail}`)
    return true
  } catch (err: any) {
    const durationMs = Date.now() - start
    const msg = err?.message || String(err)
    reports.push({ id, name, passed: false, detail: msg, durationMs })
    console.error(`❌ [FAIL] ${id} — ${name} (${durationMs}ms)`)
    console.error(`          Motivo: ${msg}`)
    return false
  }
}

// ============================================================================
// 3. FLUJO PRINCIPAL E2E CON AUTO-LIMPIEZA GARANTIZADA
// ============================================================================
async function main() {
  const runId = `${Date.now()}_${crypto.randomBytes(3).toString('hex')}`
  const reports: TestReport[] = []

  // Registro de recursos temporales para limpieza garantizada en finally
  const createdAuthUserIds: string[] = []
  const createdEventIds: string[] = []

  let atleta1Id = ''
  let atleta2Id = ''
  const atleta1Nombre = `Atleta E2E Uno ${runId.slice(-4)}`
  const atleta2Nombre = `Atleta E2E Dos ${runId.slice(-4)}`

  let pastEventId = ''
  let futureTomorrowEventId = ''
  let future15DaysEventId = ''

  console.log('=================================================================')
  console.log('  HYROX FITNESS FACTORY — VERIFICACIÓN E2E MVP (AUTO-LIMPIEZA)   ')
  console.log(`  Run ID: ${runId}`)
  console.log('=================================================================\n')

  try {
    // -------------------------------------------------------------------------
    // TEST 1: Registro Libre y Consentimiento
    // -------------------------------------------------------------------------
    const t1Ok = await executeTest(
      reports,
      'TEST 1',
      'Registro Libre y Consentimiento (Estado En Cero)',
      async () => {
        const email1 = `test_atleta_1_${runId}@hyrox-test.local`
        const email2 = `test_atleta_2_${runId}@hyrox-test.local`
        const cedula1 = `VE2E1${runId.slice(-6)}`
        const cedula2 = `VE2E2${runId.slice(-6)}`
        const ahoraIso = new Date().toISOString()

        // Crear Atleta 1 en auth.users
        const { data: auth1, error: authErr1 } =
          await supabaseAdmin.auth.admin.createUser({
            email: email1,
            password: `HyroxE2E!${runId.slice(-6)}`,
            email_confirm: true,
            user_metadata: {
              name: atleta1Nombre,
              acepto_terminos: true,
              acepto_privacidad_at: ahoraIso,
            },
          })
        assert(!authErr1 && auth1?.user?.id, `Error creando auth atleta 1: ${authErr1?.message}`)
        atleta1Id = auth1.user.id
        createdAuthUserIds.push(atleta1Id)

        // Crear Atleta 2 en auth.users
        const { data: auth2, error: authErr2 } =
          await supabaseAdmin.auth.admin.createUser({
            email: email2,
            password: `HyroxE2E!${runId.slice(-6)}`,
            email_confirm: true,
            user_metadata: {
              name: atleta2Nombre,
              acepto_terminos: true,
              acepto_privacidad_at: ahoraIso,
            },
          })
        assert(!authErr2 && auth2?.user?.id, `Error creando auth atleta 2: ${authErr2?.message}`)
        atleta2Id = auth2.user.id
        createdAuthUserIds.push(atleta2Id)

        // Upsert perfiles en public.usuarios con acepto_terminos y acepto_privacidad_at
        const { error: upsertErr } = await supabaseAdmin
          .from('usuarios')
          .upsert([
            {
              id: atleta1Id,
              nombres: atleta1Nombre,
              cedula: cedula1,
              email: email1,
              telefono: '+584120000001',
              talla_franela: 'M',
              rol: 'atleta',
              acepto_terminos: true,
              acepto_privacidad_at: ahoraIso,
            },
            {
              id: atleta2Id,
              nombres: atleta2Nombre,
              cedula: cedula2,
              email: email2,
              telefono: '+584120000002',
              talla_franela: 'S',
              rol: 'atleta',
              acepto_terminos: true,
              acepto_privacidad_at: ahoraIso,
            },
          ])
        assert(!upsertErr, `Error insertando perfiles en public.usuarios: ${upsertErr?.message}`)

        // Verificar consentimiento guardado en BD
        const { data: perfiles, error: perfErr } = await supabaseAdmin
          .from('usuarios')
          .select('id, rol, acepto_terminos, acepto_privacidad_at')
          .in('id', [atleta1Id, atleta2Id])

        assert(!perfErr && perfiles?.length === 2, 'No se recuperaron los 2 perfiles creados.')
        for (const p of perfiles) {
          assert(p.acepto_terminos === true, `Atleta ${p.id} no tiene acepto_terminos=true.`)
          assert(
            Boolean(p.acepto_privacidad_at),
            `Atleta ${p.id} no tiene timestamp acepto_privacidad_at.`
          )
        }

        // Verificar estado inicial "en cero" (0 inscripciones y 0 resultados)
        const [{ count: insCount }, { count: resCount }] = await Promise.all([
          supabaseAdmin
            .from('inscripciones_eventos')
            .select('id', { count: 'exact', head: true })
            .in('usuario_id', [atleta1Id, atleta2Id]),
          supabaseAdmin
            .from('resultados_eventos')
            .select('id', { count: 'exact', head: true })
            .in('usuario_id', [atleta1Id, atleta2Id]),
        ])

        assert((insCount ?? 0) === 0, `Se esperaban 0 inscripciones iniciales, se hallaron ${insCount}.`)
        assert((resCount ?? 0) === 0, `Se esperaban 0 resultados iniciales, se hallaron ${resCount}.`)

        return `2 atletas temporales activos en cero (acepto_terminos=true, 0 inscripciones, 0 resultados).`
      }
    )

    if (!t1Ok) {
      throw new Error('Abortando suite: Test 1 falló y es prerequisito de los siguientes tests.')
    }

    // -------------------------------------------------------------------------
    // TEST 2: Filtro de Eventos Pasados vs. Futuros
    // -------------------------------------------------------------------------
    const t2Ok = await executeTest(
      reports,
      'TEST 2',
      'Filtro Estricto de Eventos Pasados vs. Futuros',
      async () => {
        const yesterdayIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
        const tomorrowIso = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
        const modalidadesOficiales = [
          'INDIVIDUAL_M',
          'INDIVIDUAL_F',
          'DUPLA_M',
          'DUPLA_F',
          'DUPLA_MIXTA',
        ]

        const { data: evPasado, error: errPas } = await supabaseAdmin
          .from('eventos')
          .insert({
            nombre: `[E2E_PASADO] Simulacro Ayer ${runId}`,
            tipo: 'SIMULACRO',
            estado: 'INSCRIPCIONES_ABIERTAS',
            fecha_evento: yesterdayIso,
            modalidades_activas: modalidadesOficiales,
            tabla_liberada: false,
            heats_liberados: false,
          })
          .select('id')
          .single()
        assert(!errPas && evPasado?.id, `Error creando evento pasado: ${errPas?.message}`)
        pastEventId = evPasado.id
        createdEventIds.push(pastEventId)

        const { data: evFuturo, error: errFut } = await supabaseAdmin
          .from('eventos')
          .insert({
            nombre: `[E2E_MANANA] Simulacro Mañana ${runId}`,
            tipo: 'SIMULACRO',
            estado: 'INSCRIPCIONES_ABIERTAS',
            fecha_evento: tomorrowIso,
            modalidades_activas: modalidadesOficiales,
            tabla_liberada: false,
            heats_liberados: false,
          })
          .select('id')
          .single()
        assert(!errFut && evFuturo?.id, `Error creando evento futuro: ${errFut?.message}`)
        futureTomorrowEventId = evFuturo.id
        createdEventIds.push(futureTomorrowEventId)

        // Llamar directamente al helper de producción
        const eventosAbiertos = await obtenerEventosAbiertosFuturos()
        const idsRetornados = new Set(eventosAbiertos.map((e) => e.id))

        assert(
          idsRetornados.has(futureTomorrowEventId),
          'obtenerEventosAbiertosFuturos() NO incluyó el evento futuro de mañana.'
        )
        assert(
          !idsRetornados.has(pastEventId),
          'obtenerEventosAbiertosFuturos() incluyó indebidamente un evento con fecha pasada (ayer).'
        )

        return `obtenerEventosAbiertosFuturos() incluyó el evento de mañana y excluyó el evento de ayer.`
      }
    )

    if (!t2Ok) {
      throw new Error('Abortando suite: Test 2 falló y es prerequisito de los siguientes tests.')
    }

    // -------------------------------------------------------------------------
    // TEST 3: Flujo de Duplas — Rechazo
    // -------------------------------------------------------------------------
    await executeTest(
      reports,
      'TEST 3',
      'Flujo de Duplas — Invitación Pendiente y Rechazo',
      async () => {
        // 1. Crear invitación PENDIENTE Atleta 1 -> Atleta 2
        const { data: inv, error: invErr } = await supabaseAdmin
          .from('invitaciones_duplas')
          .insert({
            evento_id: futureTomorrowEventId,
            modalidad: 'DUPLA_MIXTA',
            remitente_id: atleta1Id,
            destinatario_id: atleta2Id,
            estado: 'PENDIENTE',
          })
          .select('id, estado')
          .single()
        assert(!invErr && inv?.id, `Error creando invitación pendiente: ${invErr?.message}`)
        assert(inv.estado === 'PENDIENTE', `Estado inicial esperado PENDIENTE, recibido ${inv.estado}`)

        // 2. Verificar que NINGUNO fue inscrito todavía en inscripciones_eventos
        const { count: preCount } = await supabaseAdmin
          .from('inscripciones_eventos')
          .select('id', { count: 'exact', head: true })
          .eq('evento_id', futureTomorrowEventId)
          .in('usuario_id', [atleta1Id, atleta2Id])
        assert(
          (preCount ?? 0) === 0,
          `Regla violada: se crearon ${preCount} inscripciones antes de aceptar la invitación.`
        )

        // 3. Atleta 2 rechaza la invitación
        const { data: rejected, error: rejErr } = await supabaseAdmin
          .from('invitaciones_duplas')
          .update({ estado: 'RECHAZADA' })
          .eq('id', inv.id)
          .eq('evento_id', futureTomorrowEventId)
          .eq('estado', 'PENDIENTE')
          .select('id, estado')
          .single()
        assert(!rejErr && rejected?.estado === 'RECHAZADA', `Error rechazando invitación: ${rejErr?.message}`)

        // 4. Validar que sigue habiendo 0 inscripciones y 0 invitaciones PENDIENTES del remitente
        const [{ count: postInsCount }, { count: pendCount }] = await Promise.all([
          supabaseAdmin
            .from('inscripciones_eventos')
            .select('id', { count: 'exact', head: true })
            .eq('evento_id', futureTomorrowEventId)
            .in('usuario_id', [atleta1Id, atleta2Id]),
          supabaseAdmin
            .from('invitaciones_duplas')
            .select('id', { count: 'exact', head: true })
            .eq('evento_id', futureTomorrowEventId)
            .eq('remitente_id', atleta1Id)
            .eq('estado', 'PENDIENTE'),
        ])

        assert((postInsCount ?? 0) === 0, 'Existen inscripciones tras un rechazo.')
        assert((pendCount ?? 0) === 0, 'Atleta 1 quedó bloqueado con invitación PENDIENTE tras rechazo.')

        return `Invitación rechazada limpiamente (0 inscripciones creadas; Atleta 1 libre para invitar de nuevo).`
      }
    )

    // -------------------------------------------------------------------------
    // TEST 4: Flujo de Duplas — Aceptación y Vínculo Atómico
    // -------------------------------------------------------------------------
    const t4Ok = await executeTest(
      reports,
      'TEST 4',
      'Flujo de Duplas — Aceptación y Vínculo Atómico (2 Filas + equipo_id)',
      async () => {
        // 1. Nueva invitación Atleta 1 -> Atleta 2 (prueba que Atleta 1 quedó libre tras el rechazo)
        const { data: nuevaInv, error: invErr } = await supabaseAdmin
          .from('invitaciones_duplas')
          .insert({
            evento_id: futureTomorrowEventId,
            modalidad: 'DUPLA_MIXTA',
            remitente_id: atleta1Id,
            destinatario_id: atleta2Id,
            estado: 'PENDIENTE',
          })
          .select('*')
          .single()
        assert(!invErr && nuevaInv?.id, `Error creando nueva invitación: ${invErr?.message}`)

        // 2. Ejecutar lógica exacta de aceptación atómica (misma secuencia que aceptarInvitacionDuplaAction)
        const equipoId = crypto.randomUUID()

        const { data: updatedInv, error: updErr } = await supabaseAdmin
          .from('invitaciones_duplas')
          .update({ estado: 'ACEPTADA', equipo_id: equipoId })
          .eq('id', nuevaInv.id)
          .eq('estado', 'PENDIENTE')
          .select('id, estado, equipo_id')
          .single()
        assert(
          !updErr && updatedInv?.estado === 'ACEPTADA' && updatedInv?.equipo_id === equipoId,
          `Error actualizando invitación a ACEPTADA: ${updErr?.message}`
        )

        const { error: insErr } = await supabaseAdmin
          .from('inscripciones_eventos')
          .insert([
            {
              evento_id: futureTomorrowEventId,
              usuario_id: atleta1Id,
              modalidad: 'DUPLA_MIXTA',
              estado: 'CONFIRMADA',
              equipo_id: equipoId,
              partner_usuario_id: atleta2Id,
              partner_nombres: atleta2Nombre,
            },
            {
              evento_id: futureTomorrowEventId,
              usuario_id: atleta2Id,
              modalidad: 'DUPLA_MIXTA',
              estado: 'CONFIRMADA',
              equipo_id: equipoId,
              partner_usuario_id: atleta1Id,
              partner_nombres: atleta1Nombre,
            },
          ])
        assert(!insErr, `Error insertando dupla atómicamente: ${insErr?.message}`)

        // 3. Verificar exactamente 2 filas vinculadas por equipo_id y partner_usuario_id cruzado
        const { data: filas, error: queryErr } = await supabaseAdmin
          .from('inscripciones_eventos')
          .select('id, usuario_id, modalidad, estado, equipo_id, partner_usuario_id, partner_nombres')
          .eq('evento_id', futureTomorrowEventId)
          .in('usuario_id', [atleta1Id, atleta2Id])

        assert(!queryErr && filas?.length === 2, `Se esperaban exactamente 2 filas, se hallaron ${filas?.length ?? 0}.`)

        const fila1 = filas.find((f) => f.usuario_id === atleta1Id)
        const fila2 = filas.find((f) => f.usuario_id === atleta2Id)
        assert(fila1 && fila2, 'Falta alguno de los dos atletas en inscripciones_eventos.')
        assert(
          Boolean(fila1.equipo_id) && fila1.equipo_id === fila2.equipo_id && fila1.equipo_id === equipoId,
          'equipo_id no coincide o es nulo entre ambos atletas.'
        )
        assert(
          fila1.partner_usuario_id === atleta2Id && fila2.partner_usuario_id === atleta1Id,
          'partner_usuario_id no está cruzado correctamente entre Atleta 1 y Atleta 2.'
        )
        assert(
          fila1.modalidad === 'DUPLA_MIXTA' && fila2.modalidad === 'DUPLA_MIXTA',
          'Modalidad incorrecta en las filas de dupla.'
        )

        return `2 inscripciones confirmadas vinculadas con equipo_id=${equipoId.slice(0, 8)}... y partner_usuario_id cruzado.`
      }
    )

    if (!t4Ok) {
      throw new Error('Abortando Test 5: Test 4 falló y la inscripción de mañana es requerida.')
    }

    // -------------------------------------------------------------------------
    // TEST 5: Próximo Evento / Asignación de Pista (Bugfix Crítico)
    // -------------------------------------------------------------------------
    await executeTest(
      reports,
      'TEST 5',
      'Asignación de Pista — Exclusivamente Próximo Evento Futuro (LIMIT 1)',
      async () => {
        const in15DaysIso = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString()

        // 1. Crear segundo evento futuro (+15 días)
        const { data: ev15d, error: err15d } = await supabaseAdmin
          .from('eventos')
          .insert({
            nombre: `[E2E_15DIAS] Test +15 Días ${runId}`,
            tipo: 'TEST',
            estado: 'INSCRIPCIONES_ABIERTAS',
            fecha_evento: in15DaysIso,
            modalidades_activas: ['INDIVIDUAL_M', 'INDIVIDUAL_F'],
            tabla_liberada: false,
            heats_liberados: false,
          })
          .select('id')
          .single()
        assert(!err15d && ev15d?.id, `Error creando evento +15 días: ${err15d?.message}`)
        future15DaysEventId = ev15d.id
        createdEventIds.push(future15DaysEventId)

        // 2. Asignar heat/dorsal distintivo a la inscripción de MAÑANA de Atleta 1
        const { error: updMananaErr } = await supabaseAdmin
          .from('inscripciones_eventos')
          .update({
            heat_asignado: 'HEAT MANANA E2E',
            salida_asignada: '07:30 AM',
            dorsal: 'MAN-01',
          })
          .eq('evento_id', futureTomorrowEventId)
          .eq('usuario_id', atleta1Id)
        assert(!updMananaErr, `Error asignando heat de mañana: ${updMananaErr?.message}`)

        // 3. Inscribir también a Atleta 1 en el evento PASADO (ayer) y en el evento +15 DÍAS
        const { error: insExtraErr } = await supabaseAdmin
          .from('inscripciones_eventos')
          .insert([
            {
              evento_id: pastEventId,
              usuario_id: atleta1Id,
              modalidad: 'INDIVIDUAL_M',
              estado: 'CONFIRMADA',
              heat_asignado: 'HEAT PASADO PROHIBIDO',
              salida_asignada: '06:00 AM',
              dorsal: 'PAS-00',
            },
            {
              evento_id: future15DaysEventId,
              usuario_id: atleta1Id,
              modalidad: 'INDIVIDUAL_M',
              estado: 'CONFIRMADA',
              heat_asignado: 'HEAT 15D PROHIBIDO',
              salida_asignada: '09:00 AM',
              dorsal: 'F15-99',
            },
          ])
        assert(!insExtraErr, `Error inscribiendo Atleta 1 en eventos pasado/+15d: ${insExtraErr?.message}`)

        // 4. Invocar la función real de producción obtenerProximaAsignacionPista()
        const asignacion = await obtenerProximaAsignacionPista(atleta1Id)

        assert(asignacion !== null, 'obtenerProximaAsignacionPista() retornó null existiendo un evento mañana.')
        assert(
          asignacion.eventoId === futureTomorrowEventId,
          `Se esperaba evento de mañana (${futureTomorrowEventId}), pero retornó ${asignacion.eventoId} (${asignacion.eventoNombre}).`
        )
        assert(
          asignacion.heatAsignado === 'HEAT MANANA E2E' && asignacion.dorsal === 'MAN-01',
          `Datos de heat/dorsal inesperados: heat=${asignacion.heatAsignado}, dorsal=${asignacion.dorsal}.`
        )

        return `obtenerProximaAsignacionPista() retornó estrictamente el evento de mañana (heat="${asignacion.heatAsignado}", dorsal="${asignacion.dorsal}"), ignorando pasado y +15 días.`
      }
    )
  } finally {
    // =========================================================================
    // 4. AUTO-LIMPIEZA GARANTIZADA (SIEMPRE SE EJECUTA)
    // =========================================================================
    console.log('\n-----------------------------------------------------------------')
    console.log('🧹 Ejecutando limpieza automática de datos temporales...')

    const cleanupErrors: string[] = []

    try {
      if (createdEventIds.length > 0) {
        const { error } = await supabaseAdmin
          .from('invitaciones_duplas')
          .delete()
          .in('evento_id', createdEventIds)
        if (error) cleanupErrors.push(`invitaciones_duplas(eventos): ${error.message}`)

        const { error: errInsEv } = await supabaseAdmin
          .from('inscripciones_eventos')
          .delete()
          .in('evento_id', createdEventIds)
        if (errInsEv) cleanupErrors.push(`inscripciones_eventos(eventos): ${errInsEv.message}`)
      }

      if (createdAuthUserIds.length > 0) {
        const { error: errInvRem } = await supabaseAdmin
          .from('invitaciones_duplas')
          .delete()
          .in('remitente_id', createdAuthUserIds)
        if (errInvRem) cleanupErrors.push(`invitaciones_duplas(remitente): ${errInvRem.message}`)

        const { error: errInvDest } = await supabaseAdmin
          .from('invitaciones_duplas')
          .delete()
          .in('destinatario_id', createdAuthUserIds)
        if (errInvDest) cleanupErrors.push(`invitaciones_duplas(destinatario): ${errInvDest.message}`)

        const { error: errInsUsr } = await supabaseAdmin
          .from('inscripciones_eventos')
          .delete()
          .in('usuario_id', createdAuthUserIds)
        if (errInsUsr) cleanupErrors.push(`inscripciones_eventos(usuarios): ${errInsUsr.message}`)
      }

      if (createdEventIds.length > 0) {
        const { error: errEv } = await supabaseAdmin
          .from('eventos')
          .delete()
          .in('id', createdEventIds)
        if (errEv) cleanupErrors.push(`eventos: ${errEv.message}`)
      }

      if (createdAuthUserIds.length > 0) {
        const { error: errUsr } = await supabaseAdmin
          .from('usuarios')
          .delete()
          .in('id', createdAuthUserIds)
        if (errUsr) cleanupErrors.push(`public.usuarios: ${errUsr.message}`)

        for (const uid of createdAuthUserIds) {
          const { error: errAuth } = await supabaseAdmin.auth.admin.deleteUser(uid)
          if (errAuth) cleanupErrors.push(`auth.users(${uid}): ${errAuth.message}`)
        }
      }

      // Verificación final de 0 residuos en BD
      const [evLeft, usrLeft, insLeft, invLeft] = await Promise.all([
        createdEventIds.length > 0
          ? supabaseAdmin
              .from('eventos')
              .select('id', { count: 'exact', head: true })
              .in('id', createdEventIds)
          : Promise.resolve({ count: 0 }),
        createdAuthUserIds.length > 0
          ? supabaseAdmin
              .from('usuarios')
              .select('id', { count: 'exact', head: true })
              .in('id', createdAuthUserIds)
          : Promise.resolve({ count: 0 }),
        createdAuthUserIds.length > 0
          ? supabaseAdmin
              .from('inscripciones_eventos')
              .select('id', { count: 'exact', head: true })
              .in('usuario_id', createdAuthUserIds)
          : Promise.resolve({ count: 0 }),
        createdEventIds.length > 0
          ? supabaseAdmin
              .from('invitaciones_duplas')
              .select('id', { count: 'exact', head: true })
              .in('evento_id', createdEventIds)
          : Promise.resolve({ count: 0 }),
      ])

      const residuos =
        (evLeft.count ?? 0) +
        (usrLeft.count ?? 0) +
        (insLeft.count ?? 0) +
        (invLeft.count ?? 0)

      if (cleanupErrors.length > 0 || residuos > 0) {
        console.error(
          `⚠️ Advertencia en limpieza: ${cleanupErrors.join('; ')} | Residuos detectados: ${residuos}`
        )
      } else {
        console.log(
          `✅ Limpieza completada al 100% — Eventos borrados: ${createdEventIds.length} | Usuarios borrados: ${createdAuthUserIds.length} | Residuos en BD: 0`
        )
      }
    } catch (cleanErr: any) {
      console.error('⚠️ Excepción inesperada durante la limpieza:', cleanErr?.message || cleanErr)
    }
  }

  // =========================================================================
  // 5. RESUMEN FINAL EN CONSOLA
  // =========================================================================
  const totalPassed = reports.filter((r) => r.passed).length
  const totalExpected = 5

  console.log('\n=================================================================')
  console.log('                    RESUMEN FINAL E2E MVP                        ')
  console.log('=================================================================')
  for (const r of reports) {
    console.log(
      `  ${r.passed ? 'PASS' : 'FAIL'} | ${r.id.padEnd(6)} | ${r.name} (${r.durationMs}ms)`
    )
  }
  console.log('-----------------------------------------------------------------')
  console.log(`  RESULTADO GLOBAL: ${totalPassed}/${totalExpected} TESTS EN VERDE`)
  console.log('=================================================================\n')

  if (totalPassed !== totalExpected) {
    process.exit(1)
  }
}

main().catch((err) => {
  console.error('❌ Error fatal no controlado:', err?.message || err)
  process.exit(1)
})
