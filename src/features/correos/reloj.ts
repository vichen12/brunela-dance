import { timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * El reloj de Supabase que dispara los recordatorios cada 10 minutos
 * (20261229_3_recordatorios_por_mail.sql): su clave y cuando corrio por ultima
 * vez. La tabla tiene UNA fila y solo la lee service_role.
 *
 * ⚠️ Nunca devolver ni loguear la clave.
 */

export const MIGRACION_RELOJ = "20261229_3_recordatorios_por_mail.sql";
/** Si hace mas de esto que no corre, el recordatorio de la mañana vuelve a salir. */
const RELOJ_PARADO_MS = 2 * 3600_000;

/** ¿Corrio hace poco? false ante cualquier duda: mejor el aviso de siempre que ninguno. */
export async function relojActivo(db: SupabaseClient, ahora = Date.now()): Promise<boolean> {
  const { data, error } = await db.from("reloj_recordatorios").select("ultima_corrida").maybeSingle<{ ultima_corrida: string | null }>();
  if (error || !data?.ultima_corrida) return false;
  return ahora - Date.parse(data.ultima_corrida) < RELOJ_PARADO_MS;
}

export async function claveDelReloj(db: SupabaseClient): Promise<string | null> {
  const { data, error } = await db.from("reloj_recordatorios").select("clave").maybeSingle<{ clave: string }>();
  return error ? null : data?.clave ?? null;
}

export function mismaClave(recibida: string, esperada: string): boolean {
  const a = Buffer.from(recibida);
  const b = Buffer.from(esperada);
  return a.length === b.length && timingSafeEqual(a, b);
}
