"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/src/features/auth/guards";
import { createSupabaseAdminClient } from "@/src/lib/supabase/admin";
import { invalidarAjustes } from "@/src/lib/settings";
import { legible } from "@/src/features/admin/mensaje-legible";
import { CLAVE_NOVEDADES, normalizarNovedades, type AjusteNovedades } from "@/src/features/studio/novedades-reglas";

/**
 * /admin/novedades: que se muestra en "Novedades" del inicio de la alumna.
 * Vive en site_settings, como los materiales: no hizo falta migracion.
 *
 * requireAdmin() va PRIMERO en cada una (trampa 4).
 */

function volver(tipo: "success" | "error", mensaje: string): never {
  redirect(`/admin/novedades?${tipo}=${encodeURIComponent(mensaje)}` as never);
}

async function cambiar(userId: string, cambio: (a: AjusteNovedades) => AjusteNovedades) {
  const db = createSupabaseAdminClient();
  // Sin cache: se parte de lo que hay guardado ahora.
  const { data, error: errLeer } = await db.from("site_settings").select("value").eq("setting_key", CLAVE_NOVEDADES).maybeSingle<{ value: unknown }>();
  if (errLeer) volver("error", legible(errLeer));
  const { error } = await db.from("site_settings").upsert({
    setting_key: CLAVE_NOVEDADES,
    category: "novedades",
    value: cambio(normalizarNovedades(data?.value)),
    description: "Novedades del inicio de la alumna. src/features/studio/novedades-reglas.ts",
    is_public: false,
    updated_by: userId,
    updated_at: new Date().toISOString(),
  }, { onConflict: "setting_key" });
  if (error) volver("error", legible(error));
  invalidarAjustes();
  revalidatePath("/admin/novedades");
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
  if (!/^(clase|plan|pack)-[\w-]{1,160}$/.test(clave)) volver("error", "No se encontró esa novedad.");
  await cambiar(user.id, (a) => ({
    ...a,
    ocultas: ocultar ? [...new Set([...a.ocultas, clave])] : a.ocultas.filter((c) => c !== clave),
  }));
  volver("success", ocultar ? "Listo, ya no aparece en Novedades. La clase o el pack sigue estando donde siempre." : "Listo, puede volver a aparecer en Novedades.");
}
