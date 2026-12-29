"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/src/features/auth/guards";
import { createSupabaseAdminClient } from "@/src/lib/supabase/admin";
import { legible } from "@/src/features/admin/mensaje-legible";
import { FALTA_MIGRACION_PAGINAS, faltaTablaPaginas } from "@/src/features/ofertas/paginas";
import { resolverProducto } from "@/src/features/ofertas/productos";
import type { ProductoDePagina } from "@/src/features/ofertas/tipos";
import { DISENOS, direccionDePagina, leerProducto, normalizarContenido } from "@/src/features/ofertas/reglas";

/**
 * /admin/ofertas: crear, editar, publicar y borrar paginas de oferta.
 * requireAdmin() va PRIMERO en cada una (trampa 4).
 */
type Resultado = { ok: boolean; mensaje?: string };
type ResultadoGuardar = Resultado & { slug?: string };

const texto = (fd: FormData, c: string) => String(fd.get(c) ?? "").trim();
const esId = (v: string) => /^[0-9a-f-]{36}$/i.test(v);

function volver(tipo: "success" | "error", mensaje: string): never {
  redirect(`/admin/ofertas?${tipo}=${encodeURIComponent(mensaje)}` as never);
}
const dice = (e: { code?: string; message?: string }) => (faltaTablaPaginas(e) ? FALTA_MIGRACION_PAGINAS : e.code === "23505" ? "Ya tenés una página con esa dirección. Poné otro nombre." : legible(e));

function refrescar(...slugs: string[]) {
  for (const s of slugs) revalidatePath(`/${s}`);
  revalidatePath("/sitemap.xml");
  revalidatePath("/admin/ofertas");
}

export async function crearPaginaAction(fd: FormData) {
  const { user } = await requireAdmin();
  const nombre = texto(fd, "nombre").slice(0, 120);
  const producto = leerProducto(texto(fd, "producto"));
  const diseno = DISENOS.find((d) => d.slug === texto(fd, "diseno"))?.slug ?? DISENOS[0].slug;
  if (!nombre) volver("error", "Poné un nombre para la página.");
  if (!producto) volver("error", "Elegí qué vas a ofrecer.");
  const dir = direccionDePagina(texto(fd, "direccion") || nombre);
  if ("fallo" in dir) volver("error", dir.fallo);

  // Nace escrita con lo que ya se sabe del producto: ella corrige, no arranca de cero.
  const vacio = normalizarContenido({});
  const p = await resolverProducto(producto.tipo, producto.ref, vacio);
  const contenido = normalizarContenido({
    diseno,
    ceja: { pack: "Pack de clases", plan: "Suscripción", vivo: "Clase en vivo", clase: "Clase online", otro: "" }[producto.tipo],
    titulo: p.nombre || nombre,
    bajada: p.descripcion,
    boton: producto.tipo === "vivo" ? "Reservar mi lugar" : producto.tipo === "plan" ? "Quiero empezar" : producto.tipo === "otro" ? "Me interesa" : "Lo quiero",
    foto: p.foto ?? "/fotos-landing/c-retrato.jpg",
    puntosTitulo: p.incluye.length ? "Qué incluye" : "",
    puntos: p.incluye,
    clasesTitulo: p.clases.length ? "Las clases que te llevás" : "",
    cierreTitulo: "¿Empezamos?",
    firma: "Brunela",
  });

  const { data, error } = await createSupabaseAdminClient().from("paginas_oferta")
    .insert({ slug: dir.ok, nombre, producto_tipo: producto.tipo, producto_ref: producto.ref, contenido, created_by: user.id })
    .select("id").single<{ id: string }>();
  if (error) volver("error", dice(error));
  revalidatePath("/admin/ofertas");
  redirect(`/admin/ofertas/${data.id}` as never);
}

/** Guardar desde el editor. Contesta sin redirigir: ella sigue editando. */
export async function guardarPaginaAction(fd: FormData): Promise<ResultadoGuardar> {
  await requireAdmin();
  const id = texto(fd, "id");
  const nombre = texto(fd, "nombre").slice(0, 120);
  const producto = leerProducto(texto(fd, "producto"));
  if (!esId(id)) return { ok: false, mensaje: "Esa página ya no existe." };
  if (!nombre) return { ok: false, mensaje: "La página necesita un nombre." };
  if (!producto) return { ok: false, mensaje: "Elegí qué vas a ofrecer." };
  const dir = direccionDePagina(texto(fd, "direccion"));
  if ("fallo" in dir) return { ok: false, mensaje: dir.fallo };
  let crudo: unknown;
  try { crudo = JSON.parse(String(fd.get("contenido") ?? "")); } catch { return { ok: false, mensaje: "No se pudo leer la página. Recargá y probá de nuevo." }; }

  const db = createSupabaseAdminClient();
  const { data: antes } = await db.from("paginas_oferta").select("slug").eq("id", id).maybeSingle<{ slug: string }>();
  if (!antes) return { ok: false, mensaje: "Esa página ya no existe." };
  const { error } = await db.from("paginas_oferta")
    .update({ slug: dir.ok, nombre, producto_tipo: producto.tipo, producto_ref: producto.ref, contenido: normalizarContenido(crudo) })
    .eq("id", id);
  if (error) return { ok: false, mensaje: dice(error) };
  refrescar(antes.slug, dir.ok);
  return { ok: true, slug: dir.ok, mensaje: "Guardado." };
}

/** El producto resuelto, para la vista previa al cambiarlo en el editor. */
export async function verProductoAction(fd: FormData): Promise<ProductoDePagina | null> {
  await requireAdmin();
  const producto = leerProducto(texto(fd, "producto"));
  if (!producto) return null;
  return resolverProducto(producto.tipo, producto.ref, normalizarContenido({ intervalo: texto(fd, "intervalo") }));
}

export async function publicarPaginaAction(fd: FormData): Promise<Resultado> {
  await requireAdmin();
  const id = texto(fd, "id");
  const publicar = fd.get("publicar") === "1";
  if (!esId(id)) return { ok: false, mensaje: "Esa página ya no existe." };
  const db = createSupabaseAdminClient();
  const { data: p } = await db.from("paginas_oferta").select("slug, producto_tipo, producto_ref, contenido").eq("id", id)
    .maybeSingle<{ slug: string; producto_tipo: Parameters<typeof resolverProducto>[0]; producto_ref: string; contenido: unknown }>();
  if (!p) return { ok: false, mensaje: "Esa página ya no existe." };
  if (publicar) {
    const c = normalizarContenido(p.contenido);
    if (!c.titulo) return { ok: false, mensaje: "Le falta el título. Escribilo, guardá y publicá." };
    // Publicada con un boton que no cobra, el error lo sufre quien queria comprar.
    const producto = await resolverProducto(p.producto_tipo, p.producto_ref, c);
    if (!producto.disponible) return { ok: false, mensaje: `Todavía no se puede publicar: ${producto.motivo ?? "lo que ofrece no se puede comprar."}` };
  }
  const { error } = await db.from("paginas_oferta").update({ publicada: publicar }).eq("id", id);
  if (error) return { ok: false, mensaje: dice(error) };
  refrescar(p.slug);
  return { ok: true, mensaje: publicar ? `Publicada: bruneladance.com/${p.slug}` : "Ya no se ve. El enlace deja de funcionar hasta que la publiques de nuevo." };
}

export async function duplicarPaginaAction(fd: FormData) {
  const { user } = await requireAdmin();
  const id = texto(fd, "id");
  const db = createSupabaseAdminClient();
  const { data: p } = esId(id)
    ? await db.from("paginas_oferta").select("slug, nombre, producto_tipo, producto_ref, contenido").eq("id", id).maybeSingle<{ slug: string; nombre: string; producto_tipo: string; producto_ref: string; contenido: unknown }>()
    : { data: null };
  if (!p) volver("error", "Esa página ya no existe.");
  const base = p.slug.slice(0, 52).replace(/-+$/, "");
  const { data: usadas } = await db.from("paginas_oferta").select("slug").like("slug", `${base}%`);
  const ya = new Set(((usadas ?? []) as { slug: string }[]).map((x) => x.slug));
  let n = 2;
  while (ya.has(`${base}-${n}`)) n += 1;
  const { data, error } = await db.from("paginas_oferta")
    .insert({ slug: `${base}-${n}`, nombre: `${p.nombre.slice(0, 110)} (copia)`, producto_tipo: p.producto_tipo, producto_ref: p.producto_ref, contenido: p.contenido, created_by: user.id })
    .select("id").single<{ id: string }>();
  if (error) volver("error", dice(error));
  revalidatePath("/admin/ofertas");
  redirect(`/admin/ofertas/${data.id}` as never);
}

export async function borrarPaginaAction(fd: FormData) {
  await requireAdmin();
  const id = texto(fd, "id");
  if (!esId(id)) volver("error", "Esa página ya no existe.");
  const { data, error } = await createSupabaseAdminClient().from("paginas_oferta").delete().eq("id", id).select("slug").maybeSingle<{ slug: string }>();
  if (error) volver("error", dice(error));
  if (data) refrescar(data.slug);
  volver("success", "Página borrada. Lo que ofrecía (el pack, el plan o la clase) sigue igual.");
}
