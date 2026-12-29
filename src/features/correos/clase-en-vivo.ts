import type { SupabaseClient } from "@supabase/supabase-js";
import { getAppUrl } from "../../lib/env";
import { claseEnVivoProgramada } from "../../lib/email/mensajes";
import { resolveI18nText, type I18nRecord } from "../studio/helpers";
import { leerPlanesDeSesiones, planesDesde } from "../studio/planes-de-sesion";
import { clavesYaEnviadas } from "./enviar-una-vez";
import { mandarEnLotes, type DepsClaseNueva, type DestinatariaClaseNueva, type ResumenClaseNueva } from "./clase-nueva";
import { claves, fechaYHoraDeClase, recibeClaseNueva, urlDeBaja, urlDeClase, FILTRO_SIN_BAJA_CLASES_NUEVAS } from "./reglas";

/**
 * ⚠️ SIN "use server" (ver enviar-una-vez.ts): recibe un cliente con
 *    service_role. La llaman las acciones de /admin/live, con requireAdmin().
 *
 * Aviso de clase en vivo programada (pedido 2026-12-29): cuando pasa a
 * Publicada le llega un mail a todas las que la pueden ver, la misma regla que
 * la policy live_sessions_select_allowed_by_tier (su plan esta marcado, o esta
 * invitada), menos las que apagaron "Clases nuevas". Un borrador no avisa.
 */

type Sesion = {
  id: string; slug: string; title_i18n: I18nRecord | null; starts_at: string; status: string;
  membership_tier_required: string | null; booking_opens_at: string | null;
};
export type VivoPreparado = { sesion: Sesion; destinatarias: DestinatariaClaseNueva[] };

const COLS = "id, email, full_name, is_admin, membership_tier, marketing_opt_in, marketing_opt_out_at, unsubscribe_token";
const PAGINA = 1000;

/** null si no esta publicada o ya empezo. LANZA si una consulta falla. */
export async function prepararVivoProgramado(db: SupabaseClient, sesionId: string, ahora = Date.now()): Promise<VivoPreparado | null> {
  const [{ data: sesion, error }, planesDe, { data: invitadas, error: eInv }] = await Promise.all([
    db.from("live_sessions").select("id, slug, title_i18n, starts_at, status, membership_tier_required, booking_opens_at").eq("id", sesionId).maybeSingle<Sesion>(),
    leerPlanesDeSesiones(db, [sesionId]),
    db.from("live_session_invitations").select("user_id").eq("live_session_id", sesionId),
  ]);
  if (error) throw new Error("No se pudo leer la clase en vivo: " + error.message);
  if (eInv) throw new Error("No se pudieron leer las invitadas: " + eInv.message);
  if (!sesion || sesion.status !== "scheduled" || Date.parse(sesion.starts_at) <= ahora) return null;

  const marcados = planesDe.get(sesionId) ?? [];
  const planes: string[] = marcados.length ? marcados : planesDesde(sesion.membership_tier_required);
  const ids = new Set((invitadas ?? []).map((i) => i.user_id as string));
  const alumnas = () => db.from("profiles").select(COLS).eq("is_admin", false).not("email", "is", null).or(FILTRO_SIN_BAJA_CLASES_NUEVAS);

  const porId = new Map<string, DestinatariaClaseNueva>();
  for (let desde = 0; ; desde += PAGINA) {
    const { data, error: e } = await alumnas().in("membership_tier", planes).order("id").range(desde, desde + PAGINA - 1).returns<DestinatariaClaseNueva[]>();
    if (e) throw new Error("No se pudieron leer las alumnas del plan: " + e.message);
    for (const p of data ?? []) porId.set(p.id, p);
    if ((data ?? []).length < PAGINA) break;
  }
  const faltan = [...ids].filter((id) => !porId.has(id));
  for (let i = 0; i < faltan.length; i += 200) {
    const { data, error: e } = await alumnas().in("id", faltan.slice(i, i + 200)).returns<DestinatariaClaseNueva[]>();
    if (e) throw new Error("No se pudieron leer las invitadas: " + e.message);
    for (const p of data ?? []) porId.set(p.id, p);
  }
  return { sesion, destinatarias: [...porId.values()].filter((p) => recibeClaseNueva(p, planes, ids)) };
}

export function mandarVivoProgramado(db: SupabaseClient, prep: VivoPreparado, deps: DepsClaseNueva = {}): Promise<ResumenClaseNueva> {
  const appUrl = (deps.appUrl ?? getAppUrl()).replace(/\/$/, "");
  const { sesion } = prep;
  const { fecha, hora } = fechaYHoraDeClase(sesion.starts_at);
  const abre = sesion.booking_opens_at && Date.parse(sesion.booking_opens_at) > Date.now() ? fechaYHoraDeClase(sesion.booking_opens_at) : null;
  const pedidos = prep.destinatarias.map((d) => {
    const urlBaja = urlDeBaja(appUrl, d.unsubscribe_token);
    return {
      clave: claves.vivoProgramado(sesion.id, d.id),
      alumnaId: d.id,
      para: d.email!.trim(),
      urlBaja,
      correo: claseEnVivoProgramada({
        nombre: d.full_name,
        titulo: resolveI18nText(sesion.title_i18n) || "Clase en vivo",
        fecha, hora,
        urlClase: urlDeClase(appUrl, sesion.slug),
        abrenReservas: abre ? `${abre.fecha}, ${abre.hora}` : null,
        urlBaja,
      }),
    };
  });
  return mandarEnLotes(db, pedidos, `clase en vivo ${sesion.id}`, deps);
}

/** Lo que llama el panel: arma la lista ahora y devuelve el envio para after(). Nunca lanza. */
export async function prepararAvisoDeVivo(db: SupabaseClient, sesionId: string): Promise<{ cuantas: number; mandar: () => Promise<ResumenClaseNueva> } | null> {
  try {
    const prep = await prepararVivoProgramado(db, sesionId);
    if (!prep || prep.destinatarias.length === 0) return null;
    // Si la despublico y la volvio a publicar, el cartel no promete mails que ya salieron.
    const hechas = await clavesYaEnviadas(db, prep.destinatarias.map((d) => claves.vivoProgramado(sesionId, d.id)));
    if (!hechas) return null;
    prep.destinatarias = prep.destinatarias.filter((d) => !hechas.has(claves.vivoProgramado(sesionId, d.id)));
    if (prep.destinatarias.length === 0) return null;
    return { cuantas: prep.destinatarias.length, mandar: () => mandarVivoProgramado(db, prep) };
  } catch (e) {
    console.error("[correo] clase en vivo: no se pudo armar la lista:", e instanceof Error ? e.message : String(e));
    return null;
  }
}
