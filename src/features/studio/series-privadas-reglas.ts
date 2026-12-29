/**
 * Reglas puras de las sesiones privadas SEMANALES ("todos los viernes a las
 * 13:00"). Sin base y sin servidor: las usan el panel, el cron y las pruebas.
 *
 * Migracion: supabase/migrations/20261210_sesiones_privadas_recurrentes.sql.
 *
 * La hora es TEXTO en hora de Madrid, nunca un instante: sumar 7 dias a un
 * instante correria la clase una hora al cambiar el horario de verano.
 */

// Imports RELATIVOS: las pruebas no resuelven "@/".
import { isoAMadrid, madridAIso } from "./sesiones-privadas-reglas";

/** Cuantos dias hacia adelante hay siempre sesiones creadas. */
export const DIAS_ADELANTE = 28;

export const DIAS_SEMANA = [
  { slug: "1", label: "Lunes" },
  { slug: "2", label: "Martes" },
  { slug: "3", label: "Miércoles" },
  { slug: "4", label: "Jueves" },
  { slug: "5", label: "Viernes" },
  { slug: "6", label: "Sábado" },
  { slug: "7", label: "Domingo" },
] as const;

const PLURAL: Record<number, string> = { 1: "lunes", 2: "martes", 3: "miércoles", 4: "jueves", 5: "viernes", 6: "sábados", 7: "domingos" };

export const AVISO_FALTA_MIGRACION_SERIES =
  "Para repetir sesiones todas las semanas falta aplicar la migración 20261210_sesiones_privadas_recurrentes.sql en Supabase.";

export type SeriePrivada = {
  id: string;
  alumna_id: string;
  dia_semana: number;
  hora: string;
  desde: string;
  duracion_minutos: number;
  enlace: string | null;
  proveedor: string | null;
  nota: string | null;
};

export const COLUMNAS_SERIE = "id, alumna_id, dia_semana, hora, desde, duracion_minutos, enlace, proveedor, nota";

/** 1 = lunes ... 7 = domingo, de una fecha "AAAA-MM-DD". */
export function diaDeSemana(fecha: string) {
  return new Date(fecha + "T00:00:00Z").getUTCDay() || 7;
}

export function sumarDiasAFecha(fecha: string, dias: number) {
  return new Date(Date.parse(fecha + "T00:00:00Z") + dias * 86400000).toISOString().slice(0, 10);
}

/** Los dias elegidos, mas el de la primera fecha. Sin repetidos y en orden. */
export function diasElegidos(crudos: string[], fecha: string): number[] {
  const n = crudos.map(Number).filter((d) => Number.isInteger(d) && d >= 1 && d <= 7);
  return [...new Set([...n, diaDeSemana(fecha)])].sort((a, b) => a - b);
}

/** Las sesiones que le tocan a una serie desde ahora y por DIAS_ADELANTE dias. */
export function sesionesDeSerie(s: Pick<SeriePrivada, "dia_semana" | "hora" | "desde">, ahora = Date.now()): { fecha: string; startsAt: string }[] {
  const hoy = isoAMadrid(new Date(ahora).toISOString()).fecha;
  const out: { fecha: string; startsAt: string }[] = [];
  // Si empieza mas adelante (el mes que viene), las 4 semanas corren desde ahi.
  const base = s.desde > hoy ? s.desde : hoy;
  for (let i = 0; i < DIAS_ADELANTE; i += 1) {
    const fecha = sumarDiasAFecha(base, i);
    if (diaDeSemana(fecha) !== s.dia_semana) continue;
    const startsAt = madridAIso(fecha, s.hora);
    if (startsAt && Date.parse(startsAt) > ahora) out.push({ fecha, startsAt });
  }
  return out;
}

const enMinutos = (hora: string) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5));

/** Los dias en que ya hay una repeticion de esa alumna que se pisa con este horario. */
export function diasYaRepetidos(
  dias: number[], hora: string, duracion: number,
  series: Pick<SeriePrivada, "dia_semana" | "hora" | "duracion_minutos">[],
): number[] {
  const ini = enMinutos(hora);
  return dias.filter((d) => series.some((s) =>
    s.dia_semana === d && enMinutos(s.hora) < ini + duracion && enMinutos(s.hora) + s.duracion_minutos > ini));
}

/** "los lunes y viernes" */
export function diasEnTexto(dias: number[]) {
  const n = dias.map((d) => PLURAL[d]);
  return "los " + (n.length <= 1 ? n[0] ?? "" : `${n.slice(0, -1).join(", ")} y ${n[n.length - 1]}`);
}

export function mensajeSerieAgendada(dias: number[], hora: string, conEnlace: boolean) {
  return `Te agendé sesiones privadas todos ${diasEnTexto(dias)} a las ${hora} (hora de España) 💗` +
    (conEnlace ? " El enlace ya está en Sesiones privadas." : " Te paso el enlace antes de empezar.");
}

export function mensajeSerieTerminada(dia: number, hora: string) {
  return `Dejamos de tener las sesiones privadas de ${diasEnTexto([dia])} a las ${hora}. Escribime y buscamos otro horario 💗`;
}

export function mensajeSerieEnlace(dia: number, hora: string) {
  return `Ya está el enlace de tus sesiones privadas de ${diasEnTexto([dia])} a las ${hora}. Lo encontrás en Sesiones privadas 💗`;
}
