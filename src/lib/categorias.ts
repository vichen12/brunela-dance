import { unstable_cache, revalidateTag } from "next/cache";
import { createSupabaseAdminClient } from "@/src/lib/supabase/admin";
import { CATEGORIAS, CATEGORIA_LABEL, type Opcion } from "@/src/features/studio/catalogo-clases";

/**
 * Lectura cacheada de `categories`. Fase E del plan de escalabilidad.
 *
 * POR QUE SE PUEDE CACHEAR
 *   Las categorias son las MISMAS para todo el mundo: no dependen de auth.uid()
 *   ni del plan de nadie. Cambian cuando Brunela crea o renombra una, o sea
 *   cada varios meses, y se leen en cada carga de /admin/chat y de las
 *   pantallas que las listan.
 *
 * ⚠️ LA REGLA QUE NO SE PUEDE ROMPER
 *   Aca solo entra lo que NO depende de la usuaria. Progreso, perfil, plan,
 *   suscripcion y DMs NUNCA: `unstable_cache` guarda UNA respuesta y se la
 *   sirve a todas. Cachear algo personalizado no es un problema de
 *   rendimiento, es una fuga de datos entre alumnas -- la primera que carga la
 *   pagina define lo que ven las demas.
 *
 *   Por eso esta funcion usa service_role y devuelve solo el nombre y el slug
 *   de las categorias: no hay ninguna decision por usuaria que tomar, asi que
 *   no hay nada que se pueda filtrar de una a otra.
 *
 * ES LA FUENTE DE LAS CATEGORIAS DE LAS CLASES (2026-12-10)
 *   Antes el formulario de clases y los filtros usaban una lista fija del
 *   codigo: Brunela creaba una categoria en /admin/categories y no aparecia en
 *   ningun lado. Ahora todo sale de aca; la lista fija queda solo de respaldo.
 *
 * INVALIDACION
 *   Toda escritura sobre `categories` tiene que llamar a invalidarCategorias().
 *   Hoy son las de src/features/admin/category-actions.ts. Un cache que no se
 *   invalida es peor que una consulta lenta: Brunela crea una categoria, no la
 *   ve, y la vuelve a crear.
 */

const TAG_CATEGORIAS = "categorias";

export type CategoriaPublica = {
  slug: string;
  name_i18n: Record<string, string>;
  sort_order: number;
  is_active: boolean;
};

const leerTodas = unstable_cache(
  async (): Promise<CategoriaPublica[]> => {
    const supabase = createSupabaseAdminClient();
    const { data, error } = await supabase
      .from("categories")
      .select("slug, name_i18n, sort_order, is_active")
      .order("sort_order")
      .order("slug");
    // Lanza en vez de devolver []: un vacio por un error de red quedaria
    // guardado en la cache y dejaria el formulario sin categorias.
    if (error) throw new Error(error.message);
    return (data ?? []) as CategoriaPublica[];
  },
  ["categorias-todas"],
  { tags: [TAG_CATEGORIAS], revalidate: 300 }
);

export type CategoriasDeClase = {
  /** Las activas, en orden: lo que ofrecen los formularios y los filtros. */
  opciones: Opcion[];
  /** Nombre de cualquier categoria, tambien las apagadas (clases viejas). */
  etiquetas: Record<string, string>;
};

/** Las categorias de las clases. NUNCA lanza: sin base, la lista del codigo. */
export async function leerCategorias(): Promise<CategoriasDeClase> {
  let filas: CategoriaPublica[] = [];
  try {
    filas = await leerTodas();
  } catch (e) {
    console.error("[categorias] no se pudieron leer:", e instanceof Error ? e.message : e);
  }
  const etiquetas: Record<string, string> = { ...CATEGORIA_LABEL };
  for (const c of filas) etiquetas[c.slug] = c.name_i18n?.es?.trim() || etiquetas[c.slug] || c.slug;
  const activas = filas.filter((c) => c.is_active).map((c) => ({ slug: c.slug, label: etiquetas[c.slug] }));
  return { opciones: activas.length > 0 ? activas : [...CATEGORIAS], etiquetas };
}

/** Nombres legibles de las categorias de una clase: "Ballet · Giros". */
export function categoriasEnTexto(slugs: readonly string[] | null | undefined, etiquetas: Record<string, string>, separador = " · "): string {
  return (slugs ?? []).map((s) => etiquetas[s] ?? s).join(separador);
}

/** Llamar SIEMPRE despues de escribir en categories. */
export function invalidarCategorias() {
  revalidateTag(TAG_CATEGORIAS);
}
