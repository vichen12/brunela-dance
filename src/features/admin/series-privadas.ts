import type { SupabaseClient } from "@supabase/supabase-js";
// Imports RELATIVOS: las pruebas no resuelven "@/".
import { choqueDeHorario, esFaltaDeTabla, type SesionPrivada } from "../studio/sesiones-privadas-reglas";
import { COLUMNAS_SERIE, sesionesDeSerie, type SeriePrivada } from "../studio/series-privadas-reglas";

/**
 * Sesiones privadas semanales: leerlas y crear las sesiones que faltan.
 *
 * ⚠️ No es un archivo de server actions, y a proposito: recibe un cliente con
 *    service_role. Lo llaman las actions (despues de requireAdmin) y el cron
 *    (despues de CRON_SECRET).
 */

/** Falta la migracion: la tabla (PGRST205/42P01) o las columnas (PGRST204/42703). */
export function esFaltaDeSeries(error: { code?: string } | null | undefined) {
  return esFaltaDeTabla(error) || error?.code === "PGRST204" || error?.code === "42703";
}

/** El maximo que acepta la tabla (240 min): cuanto hacia atras puede empezar una que se pise. */
const DURACION_MAXIMA_MS = 240 * 60000;

/** Las activas. null si falta la migracion o no se pudieron leer. */
export async function leerSeries(db: SupabaseClient, filtro: { alumnaId?: string } = {}): Promise<SeriePrivada[] | null> {
  let c = db.from("sesiones_privadas_series").select(COLUMNAS_SERIE).eq("activa", true);
  if (filtro.alumnaId) c = c.eq("alumna_id", filtro.alumnaId);
  const { data, error } = await c.order("dia_semana").order("hora").limit(500);
  if (error) {
    if (!esFaltaDeSeries(error)) console.error("[series privadas]", error.message);
    return null;
  }
  return (data ?? []) as SeriePrivada[];
}

/**
 * Crea las sesiones de las proximas 4 semanas que todavia no existen.
 * `ignoreDuplicates` sobre (serie_id, serie_fecha): una que Brunela movio o
 * cancelo ya tiene su fila, asi que no se toca ni se vuelve a crear. LANZA.
 *
 * Tampoco se crea la que se pisa con OTRA sesion de la misma alumna (una suelta
 * agendada a mano). El cron mira tambien las canceladas: si no, cancelar esa
 * suelta haria aparecer al dia siguiente la de la serie en el mismo horario.
 */
export async function crearSesionesDeSeries(db: SupabaseClient, series: SeriePrivada[], creadaPor: string | null, ahora = Date.now(), mirarCanceladas = false) {
  const candidatas = series.flatMap((s) => sesionesDeSerie(s, ahora).map((x) => ({
    alumna_id: s.alumna_id,
    starts_at: x.startsAt,
    duracion_minutos: s.duracion_minutos,
    enlace: s.enlace,
    proveedor: s.proveedor,
    nota: s.nota,
    estado: "agendada",
    created_by: creadaPor,
    serie_id: s.id,
    serie_fecha: x.fecha,
  })));
  if (candidatas.length === 0) return 0;

  const inicios = candidatas.map((f) => Date.parse(f.starts_at));
  let consulta = db.from("sesiones_privadas").select("alumna_id, starts_at, duracion_minutos")
    .in("alumna_id", [...new Set(candidatas.map((f) => f.alumna_id))])
    .gte("starts_at", new Date(Math.min(...inicios) - DURACION_MAXIMA_MS).toISOString())
    .lte("starts_at", new Date(Math.max(...inicios) + DURACION_MAXIMA_MS).toISOString());
  if (!mirarCanceladas) consulta = consulta.neq("estado", "cancelada");
  const { data: yaHay, error: errLeer } = await consulta;
  if (errLeer) throw new Error(errLeer.message);

  const ocupadas = (yaHay ?? []) as Pick<SesionPrivada, "alumna_id" | "starts_at" | "duracion_minutos">[];
  const filas: typeof candidatas = [];
  for (const f of candidatas) {
    if (choqueDeHorario(f, ocupadas)) continue;
    ocupadas.push(f);
    filas.push(f);
  }
  if (filas.length === 0) return 0;
  const { data, error } = await db
    .from("sesiones_privadas")
    .upsert(filas, { onConflict: "serie_id,serie_fecha", ignoreDuplicates: true })
    .select("id");
  if (error) throw new Error(error.message);
  return (data ?? []).length;
}

/** Para el cron. Nunca lanza. */
export async function completarSeriesPrivadas(db: SupabaseClient): Promise<{ creadas: number; omitido?: string; error?: string }> {
  try {
    const series = await leerSeries(db);
    if (!series) return { creadas: 0, omitido: "no se pudieron leer (¿falta 20261210_sesiones_privadas_recurrentes.sql?)" };
    return { creadas: await crearSesionesDeSeries(db, series, null, Date.now(), true) };
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    console.error("[cron] sesiones semanales:", error);
    return { creadas: 0, error };
  }
}
