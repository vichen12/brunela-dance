"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/src/features/auth/guards";
import { createSupabaseAdminClient } from "@/src/lib/supabase/admin";
import { invalidarAjustes } from "@/src/lib/settings";
import { legible } from "@/src/features/admin/mensaje-legible";
import { CLAVE_NOVEDADES, esClaveDeNovedad, normalizarNovedades, type AjusteNovedades } from "@/src/features/studio/novedades-reglas";

/**
 * /admin/novedades: que se muestra en "Novedades" del inicio de la alumna.
 * Vive en site_settings, como los materiales: no hizo falta migracion.
 *
 * requireAdmin() va PRIMERO en cada una (trampa 4).
 */

type Resultado = { ok: boolean; mensaje?: string };

function volver(tipo: "success" | "error", mensaje: string): never {
  redirect(`/admin/novedades?${tipo}=${encodeURIComponent(mensaje)}` as never);
}

/** null = guardado; si no, que paso. */
async function escribir(userId: string, cambio: (a: AjusteNovedades) => AjusteNovedades): Promise<string | null> {
  const db = createSupabaseAdminClient();
  // Sin cache: se parte de lo que hay guardado ahora.
  const { data, error: errLeer } = await db.from("site_settings").select("value").eq("setting_key", CLAVE_NOVEDADES).maybeSingle<{ value: unknown }>();
  if (errLeer) return legible(errLeer);
  const { error } = await db.from("site_settings").upsert({
    setting_key: CLAVE_NOVEDADES,
    category: "novedades",
    value: cambio(normalizarNovedades(data?.value)),
    description: "Novedades del inicio de la alumna. src/features/studio/novedades-reglas.ts",
    is_public: false,
    updated_by: userId,
    updated_at: new Date().toISOString(),
  }, { onConflict: "setting_key" });
  if (error) return legible(error);
  invalidarAjustes();
  return null;
}

async function cambiar(userId: string, cambio: (a: AjusteNovedades) => AjusteNovedades) {
  const fallo = await escribir(userId, cambio);
  if (fallo) volver("error", fallo);
  revalidatePath("/admin/novedades");
}

/** Pone algo en Novedades desde HOY (aunque sea viejo), o lo saca. */
function conDestacada(clave: string, poner: boolean) {
  return (a: AjusteNovedades): AjusteNovedades => {
    const destacadas = { ...a.destacadas };
    delete destacadas[clave];
    if (poner) destacadas[clave] = new Date().toISOString();
    return normalizarNovedades({ ...a, destacadas, ocultas: poner ? a.ocultas.filter((c) => c !== clave) : a.ocultas });
  };
}

export async function guardarNovedadesAction(fd: FormData) {
  const { user } = await requireAdmin();
  await cambiar(user.id, (a) => normalizarNovedades({
    ...a,
    activo: fd.get("activo") === "on",
    titulo: fd.get("titulo"),
    dias: Number(fd.get("dias")),
    tipos: fd.getAll("tipos").map(String),
  }));
  volver("success", "Guardado. Ya se ve así en el inicio de las alumnas.");
}

export async function alternarNovedadAction(fd: FormData) {
  const { user } = await requireAdmin();
  const clave = String(fd.get("clave") ?? "");
  const ocultar = fd.get("ocultar") === "1";
  if (!esClaveDeNovedad(clave)) volver("error", "No se encontró esa novedad.");
  await cambiar(user.id, (a) => ({
    ...a,
    ocultas: ocultar ? [...new Set([...a.ocultas, clave])] : a.ocultas.filter((c) => c !== clave),
  }));
  volver("success", ocultar ? "Listo, ya no aparece en Novedades. La clase o el pack sigue estando donde siempre." : "Listo, puede volver a aparecer en Novedades.");
}

/** "Traer algo que ya tenias", en /admin/novedades. */
export async function ponerNovedadAction(fd: FormData) {
  const { user } = await requireAdmin();
  const clave = String(fd.get("clave") ?? "");
  if (!esClaveDeNovedad(clave)) volver("error", "Elegí qué querés mostrar.");
  const poner = fd.get("poner") !== "0";
  await cambiar(user.id, conDestacada(clave, poner));
  volver("success", poner ? "Listo: aparece en Novedades desde hoy, como si fuera nuevo." : "Listo, ya no lo mostrás a mano en Novedades.");
}

/** El mismo cambio desde la tarjeta de un pack, sin salir de Packs (BotonAccion). */
export async function ponerPackEnNovedadesAction(fd: FormData): Promise<Resultado> {
  const { user } = await requireAdmin();
  const clave = String(fd.get("clave") ?? "");
  if (!esClaveDeNovedad(clave) || !clave.startsWith("pack-")) return { ok: false, mensaje: "No se encontró ese pack." };
  const poner = fd.get("poner") === "1";
  const fallo = await escribir(user.id, conDestacada(clave, poner));
  if (fallo) return { ok: false, mensaje: fallo };
  return { ok: true, mensaje: poner ? "Listo: tus alumnas lo ven en Novedades, al entrar, desde hoy." : "Listo, lo sacaste de Novedades." };
}
