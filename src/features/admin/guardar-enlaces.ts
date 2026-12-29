import type { SupabaseClient } from "@supabase/supabase-js";
import { faltaColumnaEnlaces, leerEnlaces } from "../studio/enlaces-de-clase";

/**
 * Los enlaces se guardan APARTE del resto de la clase: si la migracion
 * 20261229_5 no se corrio, la clase igual se guarda y se avisa que falta.
 * Devuelve el aviso, o null si salio bien.
 */
export async function guardarEnlacesDeClase(sb: SupabaseClient, videoId: string, crudo: unknown): Promise<string | null> {
  const enlaces = leerEnlaces(crudo);
  const { error } = await sb.from("videos").update({ enlaces }).eq("id", videoId);
  if (!error) return null;
  if (faltaColumnaEnlaces(error)) return enlaces.length ? "La clase se guardó, pero los enlaces no: falta correr un SQL en la base (20261229_5)." : null;
  return "La clase se guardó, pero los enlaces no. Probá de nuevo desde Editar.";
}
