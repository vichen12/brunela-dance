import type { SupabaseClient } from "@supabase/supabase-js";
import { resolveI18nText } from "@/src/features/studio/helpers";
import { COLUMNAS_PRIVADA, esFaltaDeTabla, type SesionPrivada } from "@/src/features/studio/sesiones-privadas-reglas";
import { asistenciaDeReserva, type Asistencia, type ClaseConAlumna } from "@/src/features/studio/asistencia-reglas";

/**
 * Las clases de las alumnas con Brunela, privadas y en vivo, con lo que ella
 * anoto de cada una. De la mas nueva a la mas vieja, sin las canceladas
 * (salvo las que ella marco).
 *
 * Lo llaman pantallas que ya pasaron requireAdmin(). Tolera que falte la
 * migracion 20261229_2: salen todas las clases, sin marcar.
 */
type Registro = { privada_id: string | null; reserva_id: string | null; titulo: string | null; asistencia: Asistencia | null; resumen: string | null };
type SesionVivo = { title_i18n: Record<string, string> | null; starts_at: string; ends_at: string; status: string };
type Reserva = { id: string; user_id: string; status: string; live_sessions: SesionVivo | SesionVivo[] | null };

async function leerRegistros(db: SupabaseClient, filtro: { alumnaId: string } | { privadas: string[] }) {
  const c = db.from("clases_registro").select("privada_id, reserva_id, titulo, asistencia, resumen");
  const { data, error } = await ("alumnaId" in filtro ? c.eq("alumna_id", filtro.alumnaId) : c.in("privada_id", filtro.privadas));
  if (error && !esFaltaDeTabla(error)) console.error("[historial] registro:", error.message);
  const mapa = new Map<string, Registro>();
  for (const r of (data ?? []) as Registro[]) mapa.set((r.privada_id ?? r.reserva_id)!, r);
  return { mapa, disponible: !error };
}

const dePrivada = (s: SesionPrivada, r: Registro | undefined): ClaseConAlumna => ({
  tipo: "privada",
  id: s.id,
  alumnaId: s.alumna_id,
  titulo: r?.titulo ?? "Sesión privada",
  tituloPropio: r?.titulo ?? null,
  empieza: s.starts_at,
  duracionMinutos: s.duracion_minutos,
  asistencia: r?.asistencia ?? null,
  resumen: r?.resumen ?? null,
});

export async function historialDeAlumna(db: SupabaseClient, alumnaId: string): Promise<{ clases: ClaseConAlumna[]; disponible: boolean }> {
  const [privadas, reservas, { mapa, disponible }] = await Promise.all([
    db.from("sesiones_privadas").select(COLUMNAS_PRIVADA).eq("alumna_id", alumnaId)
      .order("starts_at", { ascending: false }).limit(500),
    db.from("live_session_bookings").select("id, user_id, status, live_sessions(title_i18n, starts_at, ends_at, status)")
      .eq("user_id", alumnaId).in("status", ["reserved", "attended", "missed"]).limit(500),
    leerRegistros(db, { alumnaId }),
  ]);
  if (privadas.error && !esFaltaDeTabla(privadas.error)) console.error("[historial] privadas:", privadas.error.message);
  if (reservas.error) console.error("[historial] reservas:", reservas.error.message);

  const enVivo = ((reservas.data ?? []) as unknown as Reserva[]).flatMap((r): ClaseConAlumna[] => {
    const s = Array.isArray(r.live_sessions) ? r.live_sessions[0] : r.live_sessions;
    if (!s || s.status === "canceled") return [];
    const reg = mapa.get(r.id);
    return [{
      tipo: "vivo",
      id: r.id,
      alumnaId: r.user_id,
      titulo: resolveI18nText(s.title_i18n ?? {}) || "Clase en vivo",
      tituloPropio: null,
      empieza: s.starts_at,
      duracionMinutos: Math.round((Date.parse(s.ends_at) - Date.parse(s.starts_at)) / 60000),
      asistencia: asistenciaDeReserva(r.status, reg?.asistencia ?? null),
      resumen: reg?.resumen ?? null,
    }];
  });

  // Una cancelada solo entra si Brunela anoto por que ("avisó con tiempo").
  const suyas = ((privadas.data ?? []) as SesionPrivada[]).filter((s) => s.estado !== "cancelada" || mapa.get(s.id)?.asistencia);
  const clases = [...suyas.map((s) => dePrivada(s, mapa.get(s.id))), ...enVivo]
    .sort((a, b) => Date.parse(b.empieza) - Date.parse(a.empieza));
  return { clases, disponible };
}

/** Las privadas de los ultimos 30 dias que falta marcar, para /admin/sesiones-privadas. */
export async function privadasSinMarcar(db: SupabaseClient, ahora = Date.now()): Promise<ClaseConAlumna[]> {
  const { data, error } = await db.from("sesiones_privadas").select(COLUMNAS_PRIVADA).neq("estado", "cancelada")
    .gte("starts_at", new Date(ahora - 30 * 86400000).toISOString()).lte("starts_at", new Date(ahora).toISOString())
    .order("starts_at", { ascending: false }).limit(200);
  if (error || !data?.length) return [];
  const filas = data as SesionPrivada[];
  const { mapa, disponible } = await leerRegistros(db, { privadas: filas.map((s) => s.id) });
  if (!disponible) return [];
  return filas.map((s) => dePrivada(s, mapa.get(s.id))).filter((c) => c.asistencia === null);
}

/** id de la privada -> titulo que le puso Brunela. Vacio si falta la migracion. */
export async function titulosDePrivadas(db: SupabaseClient, ids: string[]): Promise<Record<string, string>> {
  if (ids.length === 0) return {};
  const { mapa } = await leerRegistros(db, { privadas: ids });
  return Object.fromEntries([...mapa].flatMap(([id, r]) => (r.titulo ? [[id, r.titulo]] : [])));
}
