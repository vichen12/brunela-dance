import type { SupabaseClient } from "@supabase/supabase-js";
import { getAppUrl } from "@/src/lib/env";
import { recordatorioDeClase } from "@/src/lib/email/mensajes";
import { resolveI18nText, type I18nRecord } from "@/src/features/studio/helpers";
import { validarEnlace } from "@/src/features/studio/enlace-clase";
import { leerPlanesDeSesiones, planesDesde } from "@/src/features/studio/planes-de-sesion";
import { esFaltaDeTabla, sinRepetidas } from "@/src/features/studio/sesiones-privadas-reglas";
import { PAUSA_ENTRE_ENVIOS_MS, perfilesPorId } from "./disparadores";
import { clavesYaEnviadas, enviarUnaVez, type PedidoDeCorreo } from "./enviar-una-vez";
import { avisoQueToca, claves, fechaYHoraDeClase, HORAS_AVISO_DIA, hoyOManana, tipoDesactivado, urlDeClase } from "./reglas";

/**
 * "Tu clase es mañana" y "en un rato empieza", con el enlace para entrar, para
 * las clases en vivo y las sesiones privadas. Pedido de Brunela del 2026-12-19.
 *
 * Lo llama /api/cron/recordatorios cada 10 minutos. Cada correo sale una sola
 * vez (enviarUnaVez): que dos corridas se pisen no lo repite.
 *
 * ⚠️ SIN "use server": manda correos con service_role.
 */

/** Lo que no entra en una corrida sale en la siguiente, 10 minutos despues. */
const PRESUPUESTO_MS = 45_000;

export type ResumenRecordatorios = { enviados: number; yaEnviados: number; fallos: number; pendientes: number; omitido?: string };

type Sesion = { id: string; slug: string; title_i18n: I18nRecord | null; starts_at: string; membership_tier_required: string | null };
type Privada = { id: string; alumna_id: string; starts_at: string; enlace: string | null };

const enlaceBueno = (url: string | null | undefined) => {
  if (!url) return null;
  const v = validarEnlace(url);
  return "fallo" in v ? null : v.url;
};

async function deClasesEnVivo(db: SupabaseClient, appUrl: string, ahora: number): Promise<PedidoDeCorreo[]> {
  const { data, error } = await db.from("live_sessions")
    .select("id, slug, title_i18n, starts_at, membership_tier_required")
    .eq("status", "scheduled")
    .gt("starts_at", new Date(ahora).toISOString())
    .lte("starts_at", new Date(ahora + HORAS_AVISO_DIA * 3600_000).toISOString())
    .returns<Sesion[]>();
  if (error) throw new Error("clases en vivo: " + error.message);
  const sesiones = (data ?? []).filter((s) => avisoQueToca(s.starts_at, ahora));
  if (sesiones.length === 0) return [];
  const ids = sesiones.map((s) => s.id);

  const [reservas, enlaces, invitaciones, planes] = await Promise.all([
    db.from("live_session_bookings").select("id, user_id, live_session_id").in("live_session_id", ids).eq("status", "reserved").limit(2000),
    db.from("live_session_access_links").select("live_session_id, join_url, passcode").in("live_session_id", ids),
    db.from("live_session_invitations").select("live_session_id, user_id").in("live_session_id", ids),
    leerPlanesDeSesiones(db, ids),
  ]);
  if (reservas.error) throw new Error("reservas: " + reservas.error.message);
  if (!reservas.data?.length) return [];

  const perfiles = await perfilesPorId(db, [...new Set(reservas.data.map((r) => r.user_id as string))]);
  const porId = new Map(sesiones.map((s) => [s.id, s]));
  const enlaceDe = new Map((enlaces.data ?? []).map((e) => [e.live_session_id as string, e]));
  const invitadas = new Set((invitaciones.data ?? []).map((i) => `${i.live_session_id}:${i.user_id}`));

  return reservas.data.flatMap((r): PedidoDeCorreo[] => {
    const s = porId.get(r.live_session_id as string);
    const p = perfiles.get(r.user_id as string);
    if (!s || !p?.email || tipoDesactivado(p.correos_desactivados, "recordatorio_vivo")) return [];
    const cuando = avisoQueToca(s.starts_at, ahora)!;
    // El enlace directo, solo a quien la pagina de la clase tambien se lo
    // mostraria: si reservo y despues perdio el plan, va a la pagina.
    const susPlanes = planes.get(s.id)?.length ? planes.get(s.id)! : planesDesde(s.membership_tier_required);
    const puede = (susPlanes as string[]).includes(p.membership_tier ?? "none") || invitadas.has(`${s.id}:${p.id}`);
    const enlace = enlaceDe.get(s.id);
    return [{
      clave: claves.recordatorioCerca("vivo", r.id as string, s.starts_at, cuando),
      tipo: "recordatorio_vivo",
      alumnaId: p.id,
      para: p.email,
      correo: recordatorioDeClase({
        nombre: p.full_name,
        privada: false,
        titulo: resolveI18nText(s.title_i18n) || "Clase en vivo",
        ...fechaYHoraDeClase(s.starts_at),
        cuando,
        dia: hoyOManana(s.starts_at, ahora),
        enlace: puede ? enlaceBueno(enlace?.join_url as string | null) : null,
        codigo: (enlace?.passcode as string | null) ?? null,
        urlClase: urlDeClase(appUrl, s.slug),
      }),
    }];
  });
}

async function dePrivadas(db: SupabaseClient, appUrl: string, ahora: number): Promise<PedidoDeCorreo[]> {
  const { data, error } = await db.from("sesiones_privadas")
    .select("id, alumna_id, starts_at, enlace")
    .eq("estado", "agendada")
    .gt("starts_at", new Date(ahora).toISOString())
    .lte("starts_at", new Date(ahora + HORAS_AVISO_DIA * 3600_000).toISOString())
    .returns<Privada[]>();
  if (error) {
    if (esFaltaDeTabla(error)) return [];
    throw new Error("sesiones privadas: " + error.message);
  }
  const sesiones = sinRepetidas((data ?? []).filter((s) => avisoQueToca(s.starts_at, ahora)));
  if (sesiones.length === 0) return [];
  const perfiles = await perfilesPorId(db, [...new Set(sesiones.map((s) => s.alumna_id))]);
  return sesiones.flatMap((s): PedidoDeCorreo[] => {
    const p = perfiles.get(s.alumna_id);
    if (!p?.email || tipoDesactivado(p.correos_desactivados, "recordatorio_vivo")) return [];
    const cuando = avisoQueToca(s.starts_at, ahora)!;
    return [{
      clave: claves.recordatorioCerca("privada", s.id, s.starts_at, cuando),
      tipo: "recordatorio_privada",
      alumnaId: p.id,
      para: p.email,
      correo: recordatorioDeClase({
        nombre: p.full_name,
        privada: true,
        titulo: "",
        ...fechaYHoraDeClase(s.starts_at),
        cuando,
        dia: hoyOManana(s.starts_at, ahora),
        enlace: enlaceBueno(s.enlace),
        urlClase: `${appUrl}/dashboard/sesiones-privadas`,
      }),
    }];
  });
}

export async function mandarRecordatorios(db: SupabaseClient, ahora = Date.now()): Promise<ResumenRecordatorios> {
  const resumen: ResumenRecordatorios = { enviados: 0, yaEnviados: 0, fallos: 0, pendientes: 0 };
  const empezo = Date.now();
  const appUrl = getAppUrl().replace(/\/$/, "");
  // Que falle una de las dos lecturas no deja sin aviso a las otras alumnas.
  const partes = await Promise.allSettled([deClasesEnVivo(db, appUrl, ahora), dePrivadas(db, appUrl, ahora)]);
  const candidatos: PedidoDeCorreo[] = [];
  for (const parte of partes) {
    if (parte.status === "fulfilled") candidatos.push(...parte.value);
    else {
      resumen.fallos++;
      console.error("[correo] recordatorios:", parte.reason instanceof Error ? parte.reason.message : parte.reason);
    }
  }
  if (candidatos.length === 0) return resumen;

  const hechas = await clavesYaEnviadas(db, candidatos.map((c) => c.clave));
  if (!hechas) return { ...resumen, omitido: "falta la migracion de correos_enviados" };
  // Primero lo urgente: los que empiezan en menos de una hora.
  const nuevos = candidatos.filter((c) => !hechas.has(c.clave))
    .sort((a, b) => Number(b.clave.startsWith("recordatorio-hora")) - Number(a.clave.startsWith("recordatorio-hora")));
  resumen.yaEnviados = candidatos.length - nuevos.length;

  for (const [i, c] of nuevos.entries()) {
    if (Date.now() - empezo > PRESUPUESTO_MS) {
      resumen.pendientes = nuevos.length - i;
      break;
    }
    if (i > 0) await new Promise((r) => setTimeout(r, PAUSA_ENTRE_ENVIOS_MS));
    const r = await enviarUnaVez(c, { db });
    if (r.estado === "enviado") resumen.enviados++;
    else if (r.estado === "ya_enviado") resumen.yaEnviados++;
    else resumen.fallos++;
  }
  console.log(`[correo] recordatorios: ${resumen.enviados} enviados, ${resumen.yaEnviados} ya enviados, ${resumen.fallos} fallos, ${resumen.pendientes} pendientes`);
  return resumen;
}
