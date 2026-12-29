/**
 * Reglas puras del registro de clases: que clase fue, si asistio y que paso
 * (migracion 20261229_2_registro_de_clases.sql). Sin base y sin servidor.
 */

export const ASISTENCIAS = [
  { slug: "asistio", label: "Asistió", vino: true },
  { slug: "falto", label: "No asistió", vino: false },
  { slug: "llego_tarde", label: "Llegó tarde", vino: true },
  { slug: "cancelo_tarde", label: "Canceló tarde", vino: false },
  { slug: "aviso_a_tiempo", label: "Avisó con tiempo", vino: false },
] as const;

export type Asistencia = (typeof ASISTENCIAS)[number]["slug"];

export const AVISO_FALTA_MIGRACION_REGISTRO =
  "Para guardar el título, la asistencia y la nota falta correr la migración 20261229_2_registro_de_clases.sql en Supabase.";

export function esAsistencia(v: unknown): v is Asistencia {
  return ASISTENCIAS.some((a) => a.slug === v);
}

/** Cuenta como que estuvo en la clase (llegar tarde tambien es ir). */
export const vino = (a: Asistencia | null) => ASISTENCIAS.some((x) => x.slug === a && x.vino);

export const MAX_TITULO = 120;
/** El titulo como se guarda: una linea, sin espacios de mas, o null. */
export const limpiarTitulo = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_TITULO) || null;

export const textoAsistencia = (a: Asistencia) => ASISTENCIAS.find((x) => x.slug === a)!.label;

/** Una clase de una alumna con Brunela, privada o en vivo. Nunca una cancelada. */
export type ClaseConAlumna = {
  tipo: "privada" | "vivo";
  /** Id de la sesion privada o de la RESERVA (no de la sesion en vivo). */
  id: string;
  alumnaId: string;
  titulo: string;
  /** El que le puso Brunela (las privadas no tienen otro). */
  tituloPropio: string | null;
  empieza: string;
  duracionMinutos: number;
  asistencia: Asistencia | null;
  resumen: string | null;
};

/** El estado de una reserva en vivo -> asistencia. El detalle lo da el registro, si no contradice a la reserva. */
export function asistenciaDeReserva(estado: string, registrada: Asistencia | null): Asistencia | null {
  if (estado === "attended") return vino(registrada) ? registrada : "asistio";
  if (estado === "missed") return registrada && !vino(registrada) ? registrada : "falto";
  return null;
}

export const FILTROS_HISTORIAL = ["reservadas", "asistio", "falto", "sin-marcar"] as const;
export type FiltroHistorial = (typeof FILTROS_HISTORIAL)[number];

/** Ya empezo, o ya se marco antes de empezar (cancelo tarde). */
export const yaSeDio = (c: Pick<ClaseConAlumna, "empieza" | "asistencia">, ahora: number) =>
  c.asistencia !== null || Date.parse(c.empieza) <= ahora;

export function filtrarHistorial<T extends ClaseConAlumna>(clases: T[], filtro: FiltroHistorial, ahora = Date.now()): T[] {
  return clases.filter((c) => {
    if (filtro === "asistio") return vino(c.asistencia);
    if (filtro === "falto") return c.asistencia !== null && !vino(c.asistencia);
    if (filtro === "sin-marcar") return c.asistencia === null && yaSeDio(c, ahora);
    return true;
  });
}
