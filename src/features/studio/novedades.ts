import { createSupabaseAdminClient } from "@/src/lib/supabase/admin";
import { resolveI18nText } from "@/src/features/studio/helpers";
import { portadaDeClase, portadaDePlan } from "@/src/lib/video/portada";
import { leerAjuste } from "@/src/lib/settings";
import { CLAVE_NOVEDADES, normalizarNovedades, ordenarNovedades, type Novedad } from "@/src/features/studio/novedades-reglas";

/**
 * "Novedades" del inicio de la alumna (pedido 2026-11-06): lo ultimo que se
 * publico, sea clase, plan de trabajo, pack o anuncio de Brunela. Sale solo de
 * lo que ya se publica: no hay nada extra que cargar. Cuanto dura y que no se
 * muestra lo decide Brunela en /admin/novedades.
 *
 * ⚠️ service_role y columnas a mano, como la vitrina de clases: RLS no le deja
 *    ver a una alumna las clases de otro plan, y justamente esas tambien son
 *    novedad (al entrar, la ficha le dice que plan hace falta). Nunca ids de video.
 */
// Mas de las que se muestran: Brunela puede ocultar algunas en /admin/novedades.
const POR_TIPO = 30;

type Anuncio = { id: string; title: string; content: string; published_at: string | null };

/** Las que ve la alumna, con el titulo de la seccion. */
export async function getNovedades(anuncios: Anuncio[]): Promise<{ titulo: string; novedades: Novedad[] }> {
  const ajuste = normalizarNovedades(await leerAjuste<unknown>(CLAVE_NOVEDADES));
  if (!ajuste.activo) return { titulo: ajuste.titulo, novedades: [] };
  return { titulo: ajuste.titulo, novedades: ordenarNovedades(await getCandidatasNovedades(anuncios, Object.keys(ajuste.destacadas)), Date.now(), ajuste) };
}

/**
 * Todo lo publicado que podria ser novedad, sin filtrar. Los anuncios los pasa
 * el inicio, que ya los leyo con el cliente de ella (RLS por plan).
 */
export async function getCandidatasNovedades(anuncios: Anuncio[], destacadas: string[] = []): Promise<Novedad[]> {
  const db = createSupabaseAdminClient();
  // Lo puesto a mano puede ser viejo y no entrar en las ultimas POR_TIPO: se
  // pide aparte, por su direccion.
  const puestas = (tipo: string) => destacadas.filter((c) => c.startsWith(tipo + "-")).map((c) => c.slice(tipo.length + 1));
  const videos = () => db.from("videos")
    .select("slug, title_i18n, thumbnail_url, planes_permitidos, content_type, published_at")
    .eq("status", "published").not("published_at", "is", null);
  const programas = () => db.from("programs")
    .select("id, slug, title_i18n, cover_image_url, duration_days, published_at, created_at")
    .eq("status", "published");
  const enVenta = () => db.from("packs")
    .select("slug, name_i18n, cover_image_url, price_cents, currency, created_at")
    .eq("is_published", true);
  type R = { data: { slug: string }[] | null; error: { message: string } | null };
  const juntar = async (ultimas: PromiseLike<R>, aMano: PromiseLike<R> | null): Promise<R> => {
    const [u, m] = await Promise.all([ultimas, aMano]);
    const vistas = new Set((u.data ?? []).map((f) => f.slug));
    return { data: [...(u.data ?? []), ...(m?.data ?? []).filter((f) => !vistas.has(f.slug))], error: u.error ?? m?.error ?? null };
  };
  const [sc, sp, sk] = [puestas("clase"), puestas("plan"), puestas("pack")];
  const [clases, planes, packs] = await Promise.all([
    juntar(videos().order("published_at", { ascending: false }).limit(POR_TIPO), sc.length ? videos().in("slug", sc) : null),
    juntar(programas().order("created_at", { ascending: false }).limit(POR_TIPO), sp.length ? programas().in("slug", sp) : null),
    juntar(enVenta().order("created_at", { ascending: false }).limit(POR_TIPO), sk.length ? enVenta().in("slug", sk) : null),
  ]);
  for (const r of [clases, planes, packs]) if (r.error) console.error("[novedades]", r.error.message);

  // Un plan sin foto propia muestra la de su primera clase, como en Planes de
  // trabajo (pedido 2026-11-09: la tarjeta salia con un icono solo).
  const sinFoto = ((planes.data ?? []) as unknown as { id: string; cover_image_url: string | null }[]).filter((p) => !p.cover_image_url).map((p) => p.id);
  const fotoDePrimeraClase = new Map<string, string | null>();
  if (sinFoto.length) {
    const { data: dias } = await db.from("program_days")
      .select("program_id, day_number, videos(thumbnail_url, stream_playback_id)")
      .in("program_id", sinFoto).not("video_id", "is", null)
      .order("day_number", { ascending: true });
    type V = { thumbnail_url: string | null; stream_playback_id: string | null };
    for (const d of (dias ?? []) as unknown as { program_id: string; videos: V | V[] | null }[]) {
      if (fotoDePrimeraClase.has(d.program_id)) continue;
      const v = Array.isArray(d.videos) ? d.videos[0] : d.videos;
      if (v) fotoDePrimeraClase.set(d.program_id, portadaDeClase(v));
    }
  }

  const lista: Novedad[] = [
    ...((clases.data ?? []) as unknown as { slug: string; title_i18n: Record<string, string>; thumbnail_url: string | null; planes_permitidos: string[] | null; content_type: string | null; published_at: string }[]).map((v) => ({
      clave: "clase-" + v.slug,
      tipo: "clase" as const,
      titulo: resolveI18nText(v.title_i18n) || v.slug,
      detalle: v.content_type === "mini_training" ? "Mini training" : null,
      href: `/dashboard/library/${v.slug}`,
      imagen: portadaDeClase(v),
      fecha: v.published_at,
      gratis: (v.planes_permitidos ?? []).includes("none"),
    })),
    ...((planes.data ?? []) as unknown as { id: string; slug: string; title_i18n: Record<string, string>; cover_image_url: string | null; duration_days: number | null; published_at: string | null; created_at: string }[]).map((p) => ({
      clave: "plan-" + p.slug,
      tipo: "plan" as const,
      titulo: resolveI18nText(p.title_i18n) || p.slug,
      detalle: p.duration_days ? `${p.duration_days} días` : null,
      href: `/dashboard/programs/${p.slug}`,
      imagen: portadaDePlan(p.cover_image_url) ?? fotoDePrimeraClase.get(p.id) ?? null,
      fecha: p.published_at ?? p.created_at,
      gratis: false,
    })),
    ...((packs.data ?? []) as unknown as { slug: string; name_i18n: Record<string, string>; cover_image_url: string | null; price_cents: number; currency: string; created_at: string }[]).map((p) => ({
      clave: "pack-" + p.slug,
      tipo: "pack" as const,
      titulo: resolveI18nText(p.name_i18n) || p.slug,
      detalle: `${(p.price_cents / 100).toLocaleString("es-ES", { minimumFractionDigits: p.price_cents % 100 ? 2 : 0 })} ${p.currency.toUpperCase()} · pago único`,
      href: `/dashboard/packs/${p.slug}`,
      imagen: p.cover_image_url,
      fecha: p.created_at,
      gratis: false,
    })),
    ...anuncios.filter((a) => a.published_at).map((a) => ({
      clave: "anuncio-" + a.id,
      tipo: "anuncio" as const,
      titulo: a.title,
      detalle: a.content,
      href: null,
      imagen: null,
      fecha: a.published_at!,
      gratis: false,
    })),
  ];
  return lista;
}
