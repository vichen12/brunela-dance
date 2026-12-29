/**
 * Los enlaces que acompañan a una clase grabada: la playlist, un video de
 * YouTube, lo que Brunela quiera sumar (pedido 2026-12-19).
 *
 * Modulo puro: lo usan el formulario, las acciones y la ficha de la alumna.
 * La base solo mira que sea una lista de hasta 10 (20261229_5): la forma se
 * cuida aca, y al leer se vuelve a limpiar.
 */
export type EnlaceDeClase = { titulo: string; url: string };
export const MAXIMO_DE_ENLACES = 10;

export type SitioDeEnlace = { nombre: string; tipo: "musica" | "video" | "otro"; incrustado: string | null; alto: number };

function comoUrl(texto: string): URL | null {
  const t = texto.trim();
  if (!t || /\s/.test(t)) return null;
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`);
    if (u.protocol === "http:") u.protocol = "https:";
    // Sin usuario@: "https://spotify.com@otro.com" parece Spotify y no lo es.
    if (u.protocol !== "https:" || u.username || u.password || !u.hostname.includes(".")) return null;
    return u;
  } catch {
    return null;
  }
}

/** La direccion lista para guardar, o null si no sirve. Acepta "youtu.be/abc" sin https. */
export function limpiarEnlace(texto: string): string | null {
  const u = comoUrl(texto);
  return u && u.href.length <= 1000 ? u.href : null;
}

const es = (host: string, dominio: string) => host === dominio || host.endsWith("." + dominio);
const ID_YT = /^[\w-]{11}$/;

/** De donde es, y si se puede escuchar o ver sin salir de la ficha. */
export function sitioDe(url: string): SitioDeEnlace {
  const u = comoUrl(url);
  const h = u?.hostname.toLowerCase() ?? "";
  if (u && es(h, "spotify.com")) {
    const m = u.pathname.match(/^\/(?:intl-[a-z-]+\/)?(?:embed\/)?(playlist|album|track|artist|episode|show)\/([A-Za-z0-9]{10,40})\/?$/);
    return { nombre: "Spotify", tipo: "musica", incrustado: m ? `https://open.spotify.com/embed/${m[1]}/${m[2]}` : null, alto: m && (m[1] === "track" || m[1] === "episode") ? 152 : 352 };
  }
  if (u && (es(h, "youtube.com") || h === "youtu.be")) {
    const partes = u.pathname.split("/").filter(Boolean);
    const id = h === "youtu.be" ? partes[0] : partes[0] === "watch" ? u.searchParams.get("v") : ["shorts", "embed", "live"].includes(partes[0] ?? "") ? partes[1] : null;
    const lista = u.searchParams.get("list");
    const listaOk = lista && /^[\w-]{10,60}$/.test(lista) ? lista : null;
    return {
      nombre: h === "music.youtube.com" ? "YouTube Music" : "YouTube", tipo: h === "music.youtube.com" ? "musica" : "video",
      incrustado: id && ID_YT.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : listaOk ? `https://www.youtube-nocookie.com/embed/videoseries?list=${listaOk}` : null,
      alto: 0,
    };
  }
  for (const [dominio, nombre, tipo] of [
    ["music.apple.com", "Apple Music", "musica"], ["soundcloud.com", "SoundCloud", "musica"], ["deezer.com", "Deezer", "musica"],
    ["vimeo.com", "Vimeo", "video"], ["instagram.com", "Instagram", "video"], ["tiktok.com", "TikTok", "video"],
  ] as const) if (es(h, dominio)) return { nombre, tipo, incrustado: null, alto: 0 };
  return { nombre: h.replace(/^www\./, "") || "Enlace", tipo: "otro", incrustado: null, alto: 0 };
}

/** Lo que venga (columna, formulario, null): una lista limpia, sin repetidos. */
export function leerEnlaces(crudo: unknown): EnlaceDeClase[] {
  let lista = crudo;
  if (typeof lista === "string") { try { lista = JSON.parse(lista); } catch { return []; } }
  if (!Array.isArray(lista)) return [];
  const vistos = new Set<string>();
  const salida: EnlaceDeClase[] = [];
  for (const x of lista) {
    const url = x && typeof x.url === "string" ? limpiarEnlace(x.url) : null;
    if (!url || vistos.has(url)) continue;
    vistos.add(url);
    salida.push({ titulo: typeof x.titulo === "string" ? x.titulo.trim().slice(0, 120) : "", url });
    if (salida.length === MAXIMO_DE_ENLACES) break;
  }
  return salida;
}

/** ¿El error es "todavia no se corrio 20261229_5"? */
export const faltaColumnaEnlaces = (e: { code?: string } | null | undefined) => e?.code === "42703" || e?.code === "PGRST204";
