import { cache } from "react";
import { createSupabaseAdminClient } from "@/src/lib/supabase/admin";
import { normalizarContenido, type Contenido, type TipoProducto } from "@/src/features/ofertas/reglas";

/** Las paginas de oferta guardadas. Sin la migracion 20261229_4 no hay ninguna. */
export type PaginaGuardada = {
  id: string;
  slug: string;
  nombre: string;
  tipo: TipoProducto;
  ref: string;
  contenido: Contenido;
  publicada: boolean;
  actualizada: string;
};

const COLS = "id, slug, nombre, producto_tipo, producto_ref, contenido, publicada, updated_at";
type Fila = { id: string; slug: string; nombre: string; producto_tipo: TipoProducto; producto_ref: string; contenido: unknown; publicada: boolean; updated_at: string };
const armar = (f: Fila): PaginaGuardada => ({
  id: f.id, slug: f.slug, nombre: f.nombre, tipo: f.producto_tipo, ref: f.producto_ref,
  contenido: normalizarContenido(f.contenido), publicada: f.publicada, actualizada: f.updated_at,
});

export function faltaTablaPaginas(error: { code?: string; message?: string } | null | undefined) {
  return !!error && (error.code === "42P01" || error.code === "PGRST205");
}
export const FALTA_MIGRACION_PAGINAS = "Las páginas de oferta se activan al correr el SQL 20261229_4_paginas_de_oferta.sql en Supabase.";

/** La pagina publicada en esa direccion, o null. Nunca lanza: es publica. */
export const leerPaginaPublica = cache(async (slug: string): Promise<PaginaGuardada | null> => {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length > 60) return null;
  try {
    const { data, error } = await createSupabaseAdminClient().from("paginas_oferta").select(COLS).eq("slug", slug).eq("publicada", true).maybeSingle<Fila>();
    if (error && !faltaTablaPaginas(error)) console.error("[paginas de oferta]", error.message);
    return data ? armar(data) : null;
  } catch (e) {
    console.error("[paginas de oferta]", e instanceof Error ? e.message : String(e));
    return null;
  }
});

/** Las publicadas que ella quiere en Google, para el mapa del sitio. */
export async function leerPaginasParaGoogle(): Promise<{ slug: string; actualizada: string; nombre: string }[]> {
  try {
    const { data } = await createSupabaseAdminClient().from("paginas_oferta").select(COLS).eq("publicada", true);
    return ((data ?? []) as Fila[]).map(armar).filter((p) => p.contenido.enGoogle).map((p) => ({ slug: p.slug, actualizada: p.actualizada, nombre: p.nombre }));
  } catch {
    return [];
  }
}

/** Para el panel: quien llama ya paso por requireAdmin(). */
export async function leerPaginasDelPanel(): Promise<{ paginas: PaginaGuardada[]; falta: boolean; error: boolean }> {
  const { data, error } = await createSupabaseAdminClient().from("paginas_oferta").select(COLS).order("updated_at", { ascending: false });
  const falta = faltaTablaPaginas(error);
  if (error && !falta) console.error("[paginas de oferta]", error.message);
  return { paginas: ((data ?? []) as Fila[]).map(armar), falta, error: !!error && !falta };
}
export async function leerPaginaDelPanel(id: string): Promise<PaginaGuardada | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await createSupabaseAdminClient().from("paginas_oferta").select(COLS).eq("id", id).maybeSingle<Fila>();
  return data ? armar(data) : null;
}
