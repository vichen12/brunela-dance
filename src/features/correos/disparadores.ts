import type { SupabaseClient } from "@supabase/supabase-js";
import { getAppUrl } from "@/src/lib/env";
import {
  accesoGratisPorVencer, accesoGratisTerminado, avisoAdminNuevaAlta, bienvenidaAlumna, invitacionAClaseEnVivo, recordatorioClaseEnVivo, recordatorioOnboarding, recordatorioSesionPrivada, sesionPrivadaAgendada,
} from "@/src/lib/email/mensajes";
import { resolveI18nText, type I18nRecord } from "@/src/features/studio/helpers";
import { conSuscripcionQueDaAcceso } from "@/src/features/studio/acceso-gratis";
import { esFaltaDeTabla, isoAMadrid, sinRepetidas } from "@/src/features/studio/sesiones-privadas-reglas";
import { PLAN_LABEL, esFaltaDeMigracion } from "@/src/features/studio/acceso-gratis-reglas";
import { enviarCorreo } from "@/src/lib/email/enviar";
import { relojActivo } from "./reloj";
import { clavesYaEnviadas, enviarUnaVez, type PedidoDeCorreo, type ResultadoUnaVez } from "./enviar-una-vez";
import { clasesNuevasDelCron, RESUMEN_CLASE_NUEVA_VACIO, type ResumenClaseNueva } from "./clase-nueva";
import {
  claves, diasParaAvisoPorVencer, esColumnaAusente, fechaYHoraDeClase, rangoDeHoyEnMadrid, tipoDesactivado, tocaAvisoTerminado,
  dioDeBajaClasesNuevas, pasoOnboarding, tocaRecordatorio, urlDeBaja, urlDeClase, DIAS_MAXIMO_ONBOARDING, DIAS_AVISO_POR_VENCER, DIAS_VENTANA_TERMINADO, MIGRACION_CLASE_NUEVA,
} from "./reglas";

/**
 * Cuando sale cada correo del estudio. Todo pasa por enviarUnaVez().
 *
 * ⚠️ SIN "use server" (ver enviar-una-vez.ts): estas funciones reciben ids y
 *    un cliente con service_role. Las llaman el webhook de Stripe (firma
 *    verificada), el cron (CRON_SECRET), actions con requireAdmin() y el
 *    onboarding con el id de la SESION. Nunca un id que venga de un formulario
 *    sin pasar por una de esas guardas.
 *
 * Todos van a la direccion de la propia alumna (profiles.email). Los
 * OPCIONALES (recordatorio, invitacion, acceso gratis, clase nueva) respetan lo
 * que ella apago en Mi perfil: profiles.correos_desactivados para los tres
 * primeros y la baja de marketing para clase nueva (ver reglas.ts). Se lee en
 * la MISMA consulta que trae a las destinatarias, nunca una vuelta por alumna.
 */

type Perfil = {
  id: string;
  email: string | null;
  full_name: string | null;
  is_admin: boolean;
  membership_tier?: string | null;
  /** undefined si la columna todavia no existe (falta 20261012_clase_nueva.sql). */
  correos_desactivados?: string[] | null;
};

const COLS_PERFIL = "id, email, full_name, is_admin, membership_tier";

function base() {
  return getAppUrl().replace(/\/$/, "");
}

let avisoSinColumnaDado = false;

/**
 * Corre la consulta pidiendo correos_desactivados; si la columna no existe
 * (42703, falta la migracion) la repite sin ella. Sin la columna nadie apago
 * nada: es exactamente el comportamiento de antes.
 */
async function conPreferencias<T>(
  consulta: (columnaExtra: string) => PromiseLike<{ data: T | null; error: { code?: string; message: string } | null }>
): Promise<{ data: T | null; error: { code?: string; message: string } | null }> {
  const r = await consulta(", correos_desactivados");
  if (!r.error || !esColumnaAusente(r.error)) return r;
  if (!avisoSinColumnaDado) {
    avisoSinColumnaDado = true;
    console.warn(`[correo] falta la migracion ${MIGRACION_CLASE_NUEVA}: se ignoran las preferencias de correo (nadie apago nada).`);
  }
  return consulta("");
}

async function perfil(db: SupabaseClient, id: string): Promise<Perfil | null> {
  const { data, error } = await conPreferencias<Perfil>((extra) =>
    db.from("profiles").select(COLS_PERFIL + extra).eq("id", id).maybeSingle<Perfil>()
  );
  if (error) throw new Error("No se pudo leer el perfil: " + error.message);
  return data;
}

// ─── 1. Bienvenida ─────────────────────────────────────────────────────────

/**
 * La primera vez que una alumna tiene acceso al estudio. Desde el webhook (plan
 * o pack pagado) y desde el onboarding (alta con meses gratis, pack, etc.).
 * A una admin no: no es alumna.
 */
export async function enviarBienvenida(db: SupabaseClient, alumnaId: string): Promise<ResultadoUnaVez | { estado: "omitido"; motivo: string }> {
  try {
    const p = await perfil(db, alumnaId);
    if (!p) return { estado: "omitido", motivo: "no hay perfil" };
    if (p.is_admin) return { estado: "omitido", motivo: "es admin" };
    if (!p.email) return { estado: "omitido", motivo: "sin correo" };
    return await enviarUnaVez(
      {
        clave: claves.bienvenida(p.id),
        tipo: "bienvenida",
        alumnaId: p.id,
        para: p.email,
        correo: bienvenidaAlumna({ nombre: p.full_name, urlEstudio: `${base()}/dashboard` }),
      },
      { db }
    );
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    console.error("[correo] bienvenida:", error);
    return { estado: "fallo", error };
  }
}

// ─── 5. Invitacion a una clase en vivo ─────────────────────────────────────

type Sesion = { id: string; slug: string; title_i18n: I18nRecord | null; starts_at: string; status: string };

/**
 * Cuando Brunela invita a una alumna. Solo si la clase esta publicada
 * ('scheduled') y todavia no empezo: invitar a un borrador no es una noticia
 * para ella todavia (no la puede ver), y a una clase pasada, tampoco.
 */
export async function enviarInvitacion(
  db: SupabaseClient,
  sesionId: string,
  alumnaId: string
): Promise<ResultadoUnaVez | { estado: "omitido"; motivo: string }> {
  try {
    const [p, { data: s, error }] = await Promise.all([
      perfil(db, alumnaId),
      db.from("live_sessions").select("id, slug, title_i18n, starts_at, status").eq("id", sesionId).maybeSingle<Sesion>(),
    ]);
    if (error) throw new Error("No se pudo leer la clase: " + error.message);
    if (!p || !s) return { estado: "omitido", motivo: "no se encontro la alumna o la clase" };
    if (!p.email) return { estado: "omitido", motivo: "sin correo" };
    if (tipoDesactivado(p.correos_desactivados, "invitacion_vivo")) return { estado: "omitido", motivo: "apago las invitaciones" };
    if (s.status !== "scheduled") return { estado: "omitido", motivo: "la clase no esta publicada" };
    if (Date.parse(s.starts_at) <= Date.now()) return { estado: "omitido", motivo: "la clase ya empezo" };

    const { fecha, hora } = fechaYHoraDeClase(s.starts_at);
    return await enviarUnaVez(
      {
        clave: claves.invitacion(s.id, p.id),
        tipo: "invitacion_vivo",
        alumnaId: p.id,
        para: p.email,
        correo: invitacionAClaseEnVivo({
          nombre: p.full_name,
          titulo: resolveI18nText(s.title_i18n) || "Clase en vivo",
          fecha,
          hora,
          urlClase: urlDeClase(base(), s.slug),
        }),
      },
      { db }
    );
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    console.error("[correo] invitacion:", error);
    return { estado: "fallo", error };
  }
}

/**
 * Al agendar una sesion privada. Una suelta: `inicio`. La que se repite todas
 * las semanas: un solo correo, con los dias en `semanal`. Se apaga con
 * "Recordatorios de tus clases" en Mi perfil.
 */
export async function enviarPrivadaAgendada(
  db: SupabaseClient,
  alumnaId: string,
  s: { id: string; inicio: string; conEnlace: boolean; semanal?: string }
): Promise<ResultadoUnaVez | { estado: "omitido"; motivo: string }> {
  try {
    const p = await perfil(db, alumnaId);
    if (!p?.email) return { estado: "omitido", motivo: "sin correo" };
    if (tipoDesactivado(p.correos_desactivados, "recordatorio_vivo")) return { estado: "omitido", motivo: "apago los avisos de sus clases" };
    const { fecha, hora } = fechaYHoraDeClase(s.inicio);
    return await enviarUnaVez(
      {
        clave: claves.privadaAgendada(s.id),
        tipo: "recordatorio_privada",
        alumnaId: p.id,
        para: p.email,
        correo: sesionPrivadaAgendada({
          nombre: p.full_name,
          fecha: s.semanal ? `Todos ${s.semanal}` : fecha,
          hora,
          desde: s.semanal ? fecha : null,
          conEnlace: s.conEnlace,
          urlSesiones: `${base()}/dashboard/sesiones-privadas`,
        }),
      },
      { db }
    );
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    console.error("[correo] privada agendada:", error);
    return { estado: "fallo", error };
  }
}

/** El agregado a un cartel de exito del panel. "" si salio o si no tocaba. */
export function avisoDelCorreo(r: ResultadoUnaVez | { estado: "omitido"; motivo: string }): string {
  if (r.estado === "enviado") return " También le llegó por correo.";
  if (r.estado === "sin_migracion") return " El correo no salió: falta aplicar la migración 20261009_3_correos_enviados.sql.";
  if (r.estado === "fallo") return ` No se le pudo mandar el correo (${r.error}).`;
  return "";
}

// ─── 2, 3 y 4. El cron diario ──────────────────────────────────────────────

/** Tope de correos por corrida, entre los tres tipos. */
export const TOPE_POR_CORRIDA = 200;
/** Presupuesto de tiempo: el resto queda para mañana (o se pierde, si es de hoy). */
const PRESUPUESTO_MS = 45_000;
/** Resend limita a 2 envios por segundo por cuenta. */
export const PAUSA_ENTRE_ENVIOS_MS = 600;

export type ResumenCorreosCron = {
  omitido?: string;
  recordatorios: number;
  porVencer: number;
  terminados: number;
  /** Recordatorios a quien no completo el onboarding. */
  onboarding: number;
  yaEnviados: number;
  fallos: number;
  pendientes: number;
  /** Avisos de clase nueva que completo el cron (los que no entraron en el after() de la publicacion). */
  clasesNuevas?: ResumenClaseNueva;
};

type Candidato = PedidoDeCorreo & { grupo: "recordatorios" | "porVencer" | "terminados" | "onboarding" };

/**
 * Los tres correos del cron, en orden de urgencia: el recordatorio es de HOY
 * (mañana ya no sirve), el "por vencer" tiene margen de tres dias y el
 * "terminado" de siete.
 *
 * Nunca lanza: lo que falle se cuenta y se loguea. El keepalive y las bajas ya
 * corrieron antes y no dependen de esto.
 */
export async function correosDelCron(db: SupabaseClient, ahora = Date.now()): Promise<ResumenCorreosCron> {
  const empezo = Date.now();
  const resumen = await correosIndividualesDelCron(db, ahora);
  // Ultimo, con lo que quede del presupuesto: los avisos de clase nueva que no
  // alcanzaron a salir en el after() de la publicacion. Nunca lanza.
  const restante = PRESUPUESTO_CLASES_NUEVAS_CRON_MS - (Date.now() - empezo);
  resumen.clasesNuevas = restante > 3_000 ? await clasesNuevasDelCron(db, ahora, restante) : { ...RESUMEN_CLASE_NUEVA_VACIO, omitido: "sin tiempo" };
  return resumen;
}

/** Hasta aca puede llegar el cron contando todo (maxDuration de la ruta = 60 s). */
const PRESUPUESTO_CLASES_NUEVAS_CRON_MS = 52_000;

async function correosIndividualesDelCron(db: SupabaseClient, ahora: number): Promise<ResumenCorreosCron> {
  const resumen: ResumenCorreosCron = { recordatorios: 0, porVencer: 0, terminados: 0, onboarding: 0, yaEnviados: 0, fallos: 0, pendientes: 0 };
  const empezo = Date.now();
  try {
    const appUrl = base();
    const candidatos: Candidato[] = [
      // Con el reloj de Supabase andando, cada clase ya avisa un dia y una hora
      // antes: el de la mañana queda solo de respaldo por si se para.
      ...((await relojActivo(db, ahora))
        ? []
        : [...(await candidatosRecordatorio(db, appUrl, ahora)), ...(await candidatosPrivadas(db, appUrl, ahora))]),
      ...(await candidatosAccesoGratis(db, appUrl, ahora)),
      ...(await candidatosOnboarding(db, appUrl, ahora)),
    ];
    if (candidatos.length === 0) return resumen;

    const hechas = await clavesYaEnviadas(db, candidatos.map((c) => c.clave));
    if (!hechas) return { ...resumen, omitido: "falta la migracion 20261009_3_correos_enviados.sql" };

    const nuevos = candidatos.filter((c) => !hechas.has(c.clave));
    resumen.yaEnviados = candidatos.length - nuevos.length;

    let intentados = 0;
    for (const c of nuevos) {
      if (intentados >= TOPE_POR_CORRIDA || Date.now() - empezo > PRESUPUESTO_MS) {
        resumen.pendientes = nuevos.length - intentados;
        break;
      }
      if (intentados > 0) await new Promise((r) => setTimeout(r, PAUSA_ENTRE_ENVIOS_MS));
      intentados++;
      const r = await enviarUnaVez(c, { db });
      if (r.estado === "enviado") resumen[c.grupo]++;
      else if (r.estado === "ya_enviado") resumen.yaEnviados++;
      else if (r.estado === "sin_migracion") return { ...resumen, omitido: "falta la migracion 20261009_3_correos_enviados.sql" };
      else resumen.fallos++;
    }
  } catch (e) {
    console.error("[correo] cron:", e instanceof Error ? e.message : e);
    resumen.fallos++;
  }
  console.log(
    `[correo] cron: ${resumen.recordatorios} recordatorios, ${resumen.porVencer} por vencer, ` +
      `${resumen.terminados} terminados, ${resumen.onboarding} onboarding, ${resumen.yaEnviados} ya enviados, ${resumen.fallos} fallos, ` +
      `${resumen.pendientes} pendientes`
  );
  return resumen;
}

/** 4. Reservas confirmadas para una clase publicada que es HOY (Madrid) y no empezo. */
async function candidatosRecordatorio(db: SupabaseClient, appUrl: string, ahora: number): Promise<Candidato[]> {
  const { desde, hasta } = rangoDeHoyEnMadrid(ahora);
  const { data: sesiones, error } = await db
    .from("live_sessions")
    .select("id, slug, title_i18n, starts_at, status")
    .eq("status", "scheduled")
    .gte("starts_at", desde)
    .lt("starts_at", hasta)
    .returns<Sesion[]>();
  if (error) throw new Error("No se pudieron leer las clases de hoy: " + error.message);
  const deHoy = (sesiones ?? []).filter((s) => tocaRecordatorio(s.starts_at, ahora));
  if (deHoy.length === 0) return [];

  const { data: reservas, error: e2 } = await db
    .from("live_session_bookings")
    .select("id, user_id, live_session_id")
    .in("live_session_id", deHoy.map((s) => s.id))
    .eq("status", "reserved")
    .limit(2000);
  if (e2) throw new Error("No se pudieron leer las reservas: " + e2.message);
  if (!reservas?.length) return [];

  const perfiles = await perfilesPorId(db, [...new Set(reservas.map((r) => r.user_id as string))]);
  const porSesion = new Map(deHoy.map((s) => [s.id, s]));
  const out: Candidato[] = [];
  for (const r of reservas) {
    const s = porSesion.get(r.live_session_id as string);
    const p = perfiles.get(r.user_id as string);
    if (!s || !p?.email || tipoDesactivado(p.correos_desactivados, "recordatorio_vivo")) continue;
    const { fecha, hora } = fechaYHoraDeClase(s.starts_at);
    out.push({
      grupo: "recordatorios",
      clave: claves.recordatorio(r.id as string),
      tipo: "recordatorio_vivo",
      alumnaId: p.id,
      para: p.email,
      correo: recordatorioClaseEnVivo({
        nombre: p.full_name,
        titulo: resolveI18nText(s.title_i18n) || "Clase en vivo",
        fecha,
        hora,
        urlClase: urlDeClase(appUrl, s.slug),
      }),
    });
  }
  return out;
}

type SinOnboarding = {
  id: string; email: string | null; full_name: string | null; created_at: string; onboarding_completed: boolean; is_admin: boolean;
  marketing_opt_in: boolean | null; marketing_opt_out_at: string | null; unsubscribe_token: string | null;
};
const COLS_ONBOARDING = "id, email, full_name, created_at, onboarding_completed, is_admin, marketing_opt_in, marketing_opt_out_at, unsubscribe_token";

function pedidoOnboarding(p: SinOnboarding, paso: string, appUrl: string): PedidoDeCorreo {
  return {
    clave: claves.onboarding(p.id, paso),
    tipo: "recordatorio_onboarding",
    alumnaId: p.id,
    para: p.email ?? "",
    // /dashboard y no /registro/onboarding: sin sesion pide ingresar, y el
    // layout del estudio la lleva al onboarding.
    correo: recordatorioOnboarding({
      nombre: p.full_name,
      url: `${appUrl}/dashboard`,
      urlBaja: p.unsubscribe_token ? urlDeBaja(appUrl, p.unsubscribe_token) : null,
    }),
  };
}

/** Cuentas sin el onboarding terminado: a los 2 y a los 9 dias. */
async function candidatosOnboarding(db: SupabaseClient, appUrl: string, ahora: number): Promise<Candidato[]> {
  const { data, error } = await db
    .from("profiles")
    .select(COLS_ONBOARDING)
    .eq("onboarding_completed", false)
    .eq("is_admin", false)
    .gte("created_at", new Date(ahora - DIAS_MAXIMO_ONBOARDING * 86400000).toISOString())
    .limit(1000)
    .returns<SinOnboarding[]>();
  if (error) {
    console.error("[correo] onboarding:", error.message);
    return [];
  }
  return (data ?? []).flatMap((p): Candidato[] => {
    const paso = pasoOnboarding(p.created_at, ahora);
    if (!paso || !p.email || dioDeBajaClasesNuevas(p)) return [];
    return [{ ...pedidoOnboarding(p, paso, appUrl), grupo: "onboarding" }];
  });
}

/** El boton «Recordarle» de Alumnas. Como mucho uno por dia y alumna. */
export async function enviarRecordatorioOnboarding(db: SupabaseClient, alumnaId: string): Promise<ResultadoUnaVez | { estado: "omitido"; motivo: string }> {
  const { data: p, error } = await db.from("profiles").select(COLS_ONBOARDING).eq("id", alumnaId).maybeSingle<SinOnboarding>();
  if (error) return { estado: "fallo", error: error.message };
  if (!p?.email) return { estado: "omitido", motivo: "no tiene correo" };
  if (p.onboarding_completed) return { estado: "omitido", motivo: "ya lo completó" };
  if (dioDeBajaClasesNuevas(p)) return { estado: "omitido", motivo: "pidió no recibir correos" };
  return enviarUnaVez(pedidoOnboarding(p, isoAMadrid(new Date().toISOString()).fecha, base()), { db });
}

/** Sesiones privadas agendadas para HOY (Madrid): semanales o sueltas. */
async function candidatosPrivadas(db: SupabaseClient, appUrl: string, ahora: number): Promise<Candidato[]> {
  const { desde, hasta } = rangoDeHoyEnMadrid(ahora);
  const { data, error } = await db
    .from("sesiones_privadas")
    .select("id, alumna_id, starts_at, enlace")
    .eq("estado", "agendada")
    .gte("starts_at", desde)
    .lt("starts_at", hasta)
    .returns<{ id: string; alumna_id: string; starts_at: string; enlace: string | null }[]>();
  if (error) {
    // No frena a los demas correos del dia.
    if (!esFaltaDeTabla(error)) console.error("[correo] sesiones privadas de hoy:", error.message);
    return [];
  }
  const deHoy = sinRepetidas((data ?? []).filter((s) => tocaRecordatorio(s.starts_at, ahora)));
  if (deHoy.length === 0) return [];
  const perfiles = await perfilesPorId(db, [...new Set(deHoy.map((s) => s.alumna_id))]);
  return deHoy.flatMap((s): Candidato[] => {
    const p = perfiles.get(s.alumna_id);
    if (!p?.email || tipoDesactivado(p.correos_desactivados, "recordatorio_vivo")) return [];
    return [{
      grupo: "recordatorios",
      clave: claves.recordatorioPrivada(s.id, s.starts_at),
      tipo: "recordatorio_privada",
      alumnaId: p.id,
      para: p.email,
      correo: recordatorioSesionPrivada({
        nombre: p.full_name,
        ...fechaYHoraDeClase(s.starts_at),
        conEnlace: !!s.enlace,
        url: `${appUrl}/dashboard/sesiones-privadas`,
      }),
    }];
  });
}

/** 2 y 3. Acceso gratis por vencer (1 a 3 dias) y recien terminado (hasta 7 dias). */
async function candidatosAccesoGratis(db: SupabaseClient, appUrl: string, ahora: number): Promise<Candidato[]> {
  const desde = new Date(ahora - DIAS_VENTANA_TERMINADO * 86400000).toISOString();
  const hasta = new Date(ahora + (DIAS_AVISO_POR_VENCER + 1) * 86400000).toISOString();
  const { data, error } = await conPreferencias<(Perfil & { acceso_gratis_hasta: string })[]>((extra) =>
    db
      .from("profiles")
      .select(COLS_PERFIL + ", acceso_gratis_hasta" + extra)
      .gt("acceso_gratis_hasta", desde)
      .lt("acceso_gratis_hasta", hasta)
      .eq("is_admin", false)
      .limit(2000)
      .returns<(Perfil & { acceso_gratis_hasta: string })[]>()
  );
  if (error) {
    // Sin 20261009_acceso_gratis.sql no hay acceso gratis que avisar.
    if (esFaltaDeMigracion(error)) return [];
    throw new Error("No se pudo leer el acceso gratis: " + error.message);
  }
  const filas = (data ?? []) as (Perfil & { acceso_gratis_hasta: string })[];
  if (filas.length === 0) return [];

  // Quien paga no recibe ninguno de los dos: ya eligio su plan. Ante un error
  // de lectura, conSuscripcionQueDaAcceso lanza y no sale nada (mejor callar).
  const ids = filas.map((f) => f.id);
  const pagan = await conSuscripcionQueDaAcceso(db, ids);
  // Quien compro un pack sigue entrando al estudio: "tus clases quedan en
  // pausa" seria falso para ella.
  const conPack = await conPackComprado(db, ids);

  const out: Candidato[] = [];
  for (const f of filas) {
    if (!f.email || pagan.has(f.id)) continue;
    const dias = diasParaAvisoPorVencer(f.acceso_gratis_hasta, ahora);
    if (dias !== null) {
      if (tipoDesactivado(f.correos_desactivados, "gratis_por_vencer")) continue;
      out.push({
        grupo: "porVencer",
        clave: claves.gratisPorVencer(f.id, f.acceso_gratis_hasta),
        tipo: "gratis_por_vencer",
        alumnaId: f.id,
        para: f.email,
        // /dashboard/plan y no /registro/plan: mientras le quede acceso, /registro/plan
        // la devuelve al estudio (destinoDeElegirPlan).
        correo: accesoGratisPorVencer({ nombre: f.full_name, diasRestantes: dias, urlPlan: `${appUrl}/dashboard/plan` }),
      });
    } else if (
      tocaAvisoTerminado(f.acceso_gratis_hasta, ahora) &&
      !conPack.has(f.id) &&
      !tipoDesactivado(f.correos_desactivados, "gratis_terminado")
    ) {
      out.push({
        grupo: "terminados",
        clave: claves.gratisTerminado(f.id, f.acceso_gratis_hasta),
        tipo: "gratis_terminado",
        alumnaId: f.id,
        para: f.email,
        correo: accesoGratisTerminado({ nombre: f.full_name, urlPlan: `${appUrl}/registro/plan` }),
      });
    }
  }
  return out;
}

export async function perfilesPorId(db: SupabaseClient, ids: string[]): Promise<Map<string, Perfil>> {
  const m = new Map<string, Perfil>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await conPreferencias<Perfil[]>((extra) =>
      db.from("profiles").select(COLS_PERFIL + extra).in("id", ids.slice(i, i + 200)).returns<Perfil[]>()
    );
    if (error) throw new Error("No se pudieron leer los perfiles: " + error.message);
    for (const p of (data ?? []) as Perfil[]) m.set(p.id, p);
  }
  return m;
}

async function conPackComprado(db: SupabaseClient, ids: string[]): Promise<Set<string>> {
  const { data, error } = await db.from("pack_purchases").select("user_id").in("user_id", ids);
  if (error) throw new Error("No se pudieron leer los packs: " + error.message);
  return new Set((data ?? []).map((r) => r.user_id as string));
}

// ─── 6. Aviso a Brunela: alumna nueva (plan, prueba o pack) ─────────────────

/**
 * A donde le llegan los avisos a Brunela. Pedido del 2026-12-09: al correo de
 * la pagina, porque en su Gmail se le pierden. Se puede cambiar sin tocar
 * codigo con AVISOS_ADMIN_CORREO.
 */
const AVISOS_ADMIN = (process.env.AVISOS_ADMIN_CORREO?.trim() || "info@bruneladance.com");

const INTERVALO: Record<string, string> = { month: "mensual", year: "anual" };

type ObjetoStripe = {
  id?: string;
  status?: string | null;
  metadata?: Record<string, string> | null;
  amount_total?: number | null;
  currency?: string | null;
  trial_end?: number | null;
  items?: { data?: { price?: { recurring?: { interval?: string } | null } | null }[] } | null;
};

/**
 * Se llama en el MISMO punto que la bienvenida (alumnaParaBienvenida): una
 * suscripcion nueva que ya da acceso, o un pack recien registrado. Por eso no
 * se repite en renovaciones ni cambios de plan.
 *
 * Que no salga dos veces: la clave de idempotencia de Resend es el id del
 * objeto de Stripe (la suscripcion o la sesion de pago), y Stripe solo
 * reintenta un evento si el webhook fallo. Nunca lanza: el pago ya quedo
 * guardado y un aviso que no sale no tiene que romper nada.
 */
export async function avisarAdminDeAlta(
  db: SupabaseClient,
  alumnaId: string,
  evento: { type: string; data: { object: ObjetoStripe } }
): Promise<void> {
  try {
    const p = await perfil(db, alumnaId);
    if (!p || p.is_admin || !p.email) return;
    const o = evento.data.object;
    const detalles: { etiqueta: string; valor: string }[] = [];
    let queHizo: string;

    if (evento.type === "checkout.session.completed") {
      const slug = o.metadata?.pack_slug ?? "";
      const { data: pack } = await db.from("packs").select("name_i18n").eq("slug", slug).maybeSingle<{ name_i18n: I18nRecord | null }>();
      const nombrePack = (pack?.name_i18n ? resolveI18nText(pack.name_i18n) : "") || slug || "un pack";
      queHizo = `Compró el pack «${nombrePack}»`;
      if (typeof o.amount_total === "number") {
        detalles.push({ etiqueta: "Pagó", valor: `${(o.amount_total / 100).toFixed(2).replace(".", ",")} ${(o.currency ?? "eur").toUpperCase()}` });
      }
    } else {
      const tier = o.metadata?.tier as keyof typeof PLAN_LABEL | undefined;
      const plan = (tier && PLAN_LABEL[tier]) || "un plan";
      const intervalo = INTERVALO[o.items?.data?.[0]?.price?.recurring?.interval ?? ""] ?? "";
      const nombrePlan = `${plan}${intervalo ? " " + intervalo : ""}`;
      if (o.status === "trialing") {
        queHizo = `Empezó la prueba gratis de ${nombrePlan}`;
        if (o.trial_end) {
          detalles.push({
            etiqueta: "Primer cobro",
            valor: new Date(o.trial_end * 1000).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Madrid" }),
          });
        }
      } else {
        queHizo = `Empezó su plan ${nombrePlan}`;
      }
      detalles.push({ etiqueta: "Plan", valor: nombrePlan });
    }

    const correo = avisoAdminNuevaAlta({
      nombre: p.full_name,
      correo: p.email,
      queHizo,
      detalles,
      urlFicha: `${base()}/admin/users/${p.id}`,
    });
    const r = await enviarCorreo({
      para: AVISOS_ADMIN,
      asunto: correo.asunto,
      html: correo.html,
      texto: correo.texto,
      responderA: p.email,
      claveIdempotencia: `aviso-admin:${o.id ?? alumnaId}`,
    });
    if (!r.ok) {
      console.error("[correo] aviso a la admin:", r.error);
      return;
    }
    // Que quede ASENTADO, como los de las alumnas (2026-11-12): antes no habia
    // forma de saber si este aviso habia salido. Sin la migracion
    // 20261112_aviso_admin_registrado.sql el CHECK lo rechaza; el correo ya
    // salio, asi que solo se avisa en el log.
    const { error: errReg } = await db.from("correos_enviados").upsert(
      { clave: `aviso-admin:${o.id ?? alumnaId}`, alumna_id: alumnaId, tipo: "aviso_admin", para: AVISOS_ADMIN, resend_id: r.id },
      { onConflict: "clave", ignoreDuplicates: true }
    );
    if (errReg) console.warn("[correo] aviso a la admin enviado pero sin asentar:", errReg.message);
  } catch (e) {
    console.error("[correo] aviso a la admin:", e instanceof Error ? e.message : String(e));
  }
}
