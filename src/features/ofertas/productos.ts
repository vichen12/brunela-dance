import { createSupabaseAdminClient } from "@/src/lib/supabase/admin";
import { resolveI18nText } from "@/src/features/studio/helpers";
import { leerPacksEnVenta } from "@/src/features/studio/packs-en-venta";
import { getClasesDelPack, precio } from "@/src/features/studio/packs";
import { porcentajeDeDescuento } from "@/src/features/studio/ofertas";
import { leerPlanesDeSesiones, normalizarPlanes, planesDesde, type PlanPago } from "@/src/features/studio/planes-de-sesion";
import { PLANES_ORDEN, PLAN_TEXTOS, formatEur } from "@/src/features/planes/planes";
import { getSubscriptionCatalog, type SubscriptionCatalog } from "@/src/lib/stripe/catalog";
import { portadaDeClase } from "@/src/lib/video/portada";
import type { Contenido, TipoProducto } from "@/src/features/ofertas/reglas";
import type { ProductoDePagina } from "@/src/features/ofertas/tipos";

/**
 * Que se vende en una pagina de oferta, con su precio de HOY y a donde lleva el
 * boton.
 *
 * ⚠️ PAGINA PUBLICA CON service_role: columnas a mano y solo lo publicado. Nunca
 *    ids de video, enlaces de clase ni price ids.
 *
 * ⚠️ UNA CLASE SUELTA NO TIENE PRECIO: se entra con un plan o con un pack. Por eso
 *    "clase" y "vivo" muestran el precio del plan mas barato que la incluye, y el
 *    boton lleva a ese plan. Se cobra por el camino de siempre (/registro).
 */

const NADA: Omit<ProductoDePagina, "tipo" | "nombre"> = {
  disponible: false, motivo: null, descripcion: "", foto: null, precio: null, precioAntes: null, descuento: null, detallePrecio: null,
  href: "/", ofertaHasta: null, fecha: null, soloPara: null, incluye: [], clases: [], importe: null,
};

type ComoSePaga = Pick<ProductoDePagina, "precio" | "detallePrecio" | "href" | "importe">;

function pagoDePlan(cat: SubscriptionCatalog | null, plan: PlanPago, intervalo: Contenido["intervalo"], incluida: boolean): ComoSePaga | null {
  const t = cat?.tiers.find((x) => x.tier === plan);
  if (!t) return null;
  const anual = intervalo === "yearly" && t.amount_yearly > 0;
  const importe = anual ? t.amount_yearly : t.amount_monthly;
  if (!(importe > 0)) return null;
  const cada = anual ? "al año" : "al mes";
  return {
    precio: formatEur(importe),
    detallePrecio: incluida ? `${cada}, con el plan ${PLAN_TEXTOS[plan].nombre}` : cada,
    href: `/registro?plan=${plan}&interval=${anual ? "yearly" : "monthly"}`,
    importe: { valor: importe.toFixed(2), moneda: "EUR" },
  };
}

const GRATIS: ComoSePaga = { precio: "Gratis", detallePrecio: "con tu cuenta, sin tarjeta", href: "/registro", importe: { valor: "0.00", moneda: "EUR" } };

/** El plan mas barato de la lista. */
function masBarato(cat: SubscriptionCatalog | null, planes: PlanPago[]): PlanPago | null {
  const con = (cat?.tiers ?? []).filter((t) => planes.includes(t.tier) && t.amount_monthly > 0);
  return con.sort((a, b) => a.amount_monthly - b.amount_monthly)[0]?.tier ?? null;
}

const fechaLarga = (iso: string) => {
  const f = new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Madrid" }).format(new Date(iso));
  const h = new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" }).format(new Date(iso));
  return `${f.charAt(0).toUpperCase()}${f.slice(1)} · ${h} (hora de Madrid)`;
};

export async function resolverProducto(tipo: TipoProducto, ref: string, c: Pick<Contenido, "intervalo" | "precioTexto" | "enlace">): Promise<ProductoDePagina> {
  if (tipo === "otro") {
    return {
      ...NADA, tipo, nombre: "", disponible: !!c.enlace, motivo: c.enlace ? null : "Falta el enlace del botón: a dónde va quien quiere comprar.",
      precio: c.precioTexto || null, href: c.enlace || "/",
    };
  }

  if (tipo === "pack") {
    const p = (await leerPacksEnVenta()).find((x) => x.slug === ref);
    if (!p) return { ...NADA, tipo, nombre: "Pack", motivo: "Ese pack no está a la venta. Publicalo en Packs y vuelve a verse." };
    const clases = await getClasesDelPack(p.id);
    const ahora = p.oferta?.precioCentimos ?? p.price_cents;
    return {
      ...NADA, tipo, disponible: true,
      nombre: resolveI18nText(p.name_i18n) || p.slug,
      descripcion: resolveI18nText(p.description_i18n) || "",
      foto: p.cover_image_url,
      precio: precio(ahora, p.currency),
      precioAntes: p.oferta ? precio(p.price_cents, p.currency) : null,
      descuento: p.oferta ? porcentajeDeDescuento(p.price_cents, ahora) : null,
      detallePrecio: "un solo pago, tuyo para siempre",
      href: `/registro?pack=${p.slug}`,
      ofertaHasta: p.oferta?.hasta ?? null,
      soloPara: p.solo_para ?? null,
      incluye: [clases.length === 1 ? "1 clase grabada" : `${clases.length} clases grabadas`, "Un solo pago, sin suscripción", "Las ves cuando quieras, para siempre"],
      clases: clases.map((x) => ({ titulo: x.titulo, minutos: x.minutos, portada: x.portada })),
      importe: { valor: (ahora / 100).toFixed(2), moneda: p.currency.toUpperCase() },
    };
  }

  const cat = await getSubscriptionCatalog();

  if (tipo === "plan") {
    const plan = PLANES_ORDEN.find((x) => x === ref);
    const pago = plan ? pagoDePlan(cat, plan, c.intervalo, false) : null;
    if (!plan || !pago) return { ...NADA, tipo, nombre: plan ? PLAN_TEXTOS[plan].nombre : "Plan", motivo: "Ese plan no tiene precio cargado. Revisalo en Precios." };
    return { ...NADA, ...pago, tipo, disponible: true, nombre: PLAN_TEXTOS[plan].nombre, descripcion: PLAN_TEXTOS[plan].desc, incluye: PLAN_TEXTOS[plan].incluye };
  }

  const db = createSupabaseAdminClient();

  if (tipo === "vivo") {
    const { data: s } = await db.from("live_sessions")
      .select("id, title_i18n, description_i18n, starts_at, ends_at, cover_image_url, status, membership_tier_required")
      .eq("slug", ref).maybeSingle<{ id: string; title_i18n: Record<string, string>; description_i18n: Record<string, string>; starts_at: string; ends_at: string; cover_image_url: string | null; status: string; membership_tier_required: string }>();
    if (!s || s.status === "draft") return { ...NADA, tipo, nombre: "Clase en vivo", motivo: "Esa clase en vivo no está publicada." };
    const propios = (await leerPlanesDeSesiones(db, [s.id])).get(s.id) ?? [];
    const plan = masBarato(cat, propios.length ? propios : planesDesde(s.membership_tier_required));
    const pago = plan ? pagoDePlan(cat, plan, c.intervalo, true) : null;
    const paso = s.status !== "scheduled" || Date.parse(s.ends_at) < Date.now();
    return {
      ...NADA, ...(pago ?? {}), tipo, disponible: !!pago && !paso,
      motivo: paso ? "Esa clase ya pasó o se canceló: la página muestra que terminó y lleva a los planes." : pago ? null : "Ningún plan con precio incluye esta clase.",
      ...(paso ? { href: "/#planes", precio: null, detallePrecio: null, importe: null } : {}),
      nombre: resolveI18nText(s.title_i18n) || "Clase en vivo",
      descripcion: resolveI18nText(s.description_i18n) || "",
      foto: s.cover_image_url,
      fecha: fechaLarga(s.starts_at),
      incluye: ["Clase en vivo, con correcciones en el momento", ...(plan ? PLAN_TEXTOS[plan].incluye : [])],
    };
  }

  // Una clase grabada.
  const { data: v } = await db.from("videos")
    .select("id, title_i18n, description_i18n, thumbnail_url, stream_playback_id, duration_seconds, planes_permitidos, status")
    .eq("slug", ref).maybeSingle<{ id: string; title_i18n: Record<string, string>; description_i18n: Record<string, string>; thumbnail_url: string | null; stream_playback_id: string | null; duration_seconds: number | null; planes_permitidos: string[] | null; status: string }>();
  if (!v || v.status !== "published") return { ...NADA, tipo, nombre: "Clase", motivo: "Esa clase no está publicada." };
  const gratis = (v.planes_permitidos ?? []).includes("none");
  const plan = masBarato(cat, normalizarPlanes(v.planes_permitidos));
  let pago = gratis ? GRATIS : plan ? pagoDePlan(cat, plan, c.intervalo, true) : null;
  let incluye = plan && !gratis ? PLAN_TEXTOS[plan].incluye : [];
  if (!pago) {
    // Solo se vende dentro de un pack: el mas barato que la trae.
    const { data: rel } = await db.from("pack_videos").select("pack_id").eq("video_id", v.id);
    const ids = new Set(((rel ?? []) as { pack_id: string }[]).map((r) => r.pack_id));
    const valor = (p: { price_cents: number; oferta?: { precioCentimos: number } | null }) => p.oferta?.precioCentimos ?? p.price_cents;
    const pack = (await leerPacksEnVenta()).filter((p) => ids.has(p.id)).sort((a, b) => valor(a) - valor(b))[0];
    if (pack) {
      pago = {
        precio: precio(valor(pack), pack.currency), detallePrecio: `un solo pago, con ${resolveI18nText(pack.name_i18n) || "el pack"}`,
        href: `/registro?pack=${pack.slug}`, importe: { valor: (valor(pack) / 100).toFixed(2), moneda: pack.currency.toUpperCase() },
      };
      incluye = ["Un solo pago, sin suscripción", "La ves cuando quieras, para siempre"];
    }
  }
  const minutos = Math.round((v.duration_seconds ?? 0) / 60);
  return {
    ...NADA, ...(pago ?? {}), tipo, disponible: !!pago, motivo: pago ? null : "Ningún plan ni pack a la venta incluye esta clase.",
    nombre: resolveI18nText(v.title_i18n) || ref,
    descripcion: resolveI18nText(v.description_i18n) || "",
    foto: portadaDeClase(v),
    incluye: [...(minutos ? [`${minutos} minutos de clase`] : []), ...incluye],
  };
}

export type OpcionDeProducto = { value: string; label: string; detalle?: string };

/** Todo lo que se puede poner en una pagina, para el buscador del panel. */
export async function opcionesDeProducto(): Promise<OpcionDeProducto[]> {
  const db = createSupabaseAdminClient();
  const [packs, vivos, videos] = await Promise.all([
    leerPacksEnVenta(),
    db.from("live_sessions").select("slug, title_i18n, starts_at").eq("status", "scheduled").gte("ends_at", new Date().toISOString()).order("starts_at").limit(100),
    db.from("videos").select("slug, title_i18n").eq("status", "published").order("published_at", { ascending: false }).limit(1000),
  ]);
  return [
    ...packs.map((p) => ({ value: `pack:${p.slug}`, label: resolveI18nText(p.name_i18n) || p.slug, detalle: "Pack" })),
    ...PLANES_ORDEN.map((p) => ({ value: `plan:${p}`, label: `Plan ${PLAN_TEXTOS[p].nombre}`, detalle: "Suscripción" })),
    ...((vivos.data ?? []) as { slug: string; title_i18n: Record<string, string>; starts_at: string }[])
      .map((s) => ({ value: `vivo:${s.slug}`, label: resolveI18nText(s.title_i18n) || s.slug, detalle: `En vivo · ${fechaLarga(s.starts_at).split(" ·")[0]}` })),
    ...((videos.data ?? []) as { slug: string; title_i18n: Record<string, string> }[])
      .map((s) => ({ value: `clase:${s.slug}`, label: resolveI18nText(s.title_i18n) || s.slug, detalle: "Clase grabada" })),
    { value: "otro:", label: "Otra cosa: curso, taller, sesión privada…", detalle: "Con tu propio enlace" },
  ];
}
