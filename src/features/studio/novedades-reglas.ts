/**
 * Que entra en las Novedades del inicio. Aparte de las consultas para poder
 * probarlo sin base, y para que la accion de packs importe el prefijo sin
 * arrastrar el cliente de Supabase.
 */

/**
 * Hasta cuando algo sigue siendo "nuevo", si Brunela no eligio otra cosa en
 * /admin/novedades. Eran 45 y un pack de mes y medio seguia como novedad (2026-12-17).
 */
export const DIAS_DE_NOVEDAD = 30;
export const MAXIMO_NOVEDADES = 6;
/** Sin tope, una tanda de planes nuevos tapa la clase de ayer: primero se reparte. */
const POR_TIPO_PRIMERO = 2;

/** Empieza asi el anuncio que crea "Avisar a las alumnas": el pack ya sale como pack. */
export const PREFIJO_ANUNCIO_DE_PACK = "Pack nuevo: ";

export type TipoNovedad = "clase" | "plan" | "pack" | "anuncio";

/** Lo que Brunela edita en /admin/novedades (site_settings, clave CLAVE_NOVEDADES). */
export const CLAVE_NOVEDADES = "novedades.inicio";

export const TIPOS_EN_NOVEDADES = [
  { slug: "clase", label: "Clases" },
  { slug: "plan", label: "Planes de trabajo" },
  { slug: "pack", label: "Packs" },
] as const;

export type AjusteNovedades = {
  activo: boolean;
  titulo: string;
  dias: number;
  tipos: ("clase" | "plan" | "pack")[];
  /** Claves ("pack-iniciacion") que no se muestran aunque sean recientes. */
  ocultas: string[];
  /**
   * Lo que Brunela puso a mano, con la fecha en que lo puso: desde ahi se
   * cuentan los dias. Un pack rehecho conserva su fecha de creacion y nunca
   * volvia a ser "nuevo" (2026-12-29).
   */
  destacadas: Record<string, string>;
};

const CLAVE_VALIDA = /^(clase|plan|pack)-[\w-]{1,160}$/;
export const esClaveDeNovedad = (c: string) => CLAVE_VALIDA.test(c);
const MAXIMO_DESTACADAS = 40;

/** Las destacadas validas, las mas nuevas si son muchas. */
function leerDestacadas(crudo: unknown): Record<string, string> {
  if (!crudo || typeof crudo !== "object" || Array.isArray(crudo)) return {};
  return Object.fromEntries(
    Object.entries(crudo as Record<string, unknown>)
      .filter((e): e is [string, string] => esClaveDeNovedad(e[0]) && typeof e[1] === "string" && !Number.isNaN(Date.parse(e[1])))
      .sort((a, b) => Date.parse(b[1]) - Date.parse(a[1]))
      .slice(0, MAXIMO_DESTACADAS)
  );
}

/** Desde cuando es novedad: lo ultimo entre que se publico y que ella la puso. */
export function fechaDeNovedad(n: { clave: string; fecha: string }, ajuste: AjusteNovedades): string {
  const puesta = ajuste.destacadas[n.clave];
  return puesta && Date.parse(puesta) > Date.parse(n.fecha) ? puesta : n.fecha;
}

/** Puesta a mano y todavia dentro del plazo. */
export function destacadaVigente(clave: string, ajuste: AjusteNovedades, ahora = Date.now()): boolean {
  const puesta = ajuste.destacadas[clave];
  return !!puesta && !ajuste.ocultas.includes(clave) && Date.parse(puesta) >= ahora - ajuste.dias * 86_400_000;
}

/** Lo guardado, con cada dato en su valor de siempre si falta o no es valido. */
export function normalizarNovedades(crudo: unknown): AjusteNovedades {
  const v = (crudo && typeof crudo === "object" ? crudo : {}) as Record<string, unknown>;
  const todos = TIPOS_EN_NOVEDADES.map((t) => t.slug);
  const tipos = Array.isArray(v.tipos) ? todos.filter((t) => (v.tipos as unknown[]).includes(t)) : [];
  const dias = Math.round(Number(v.dias));
  return {
    activo: v.activo !== false,
    titulo: (typeof v.titulo === "string" ? v.titulo.trim().slice(0, 40) : "") || "Novedades",
    dias: dias >= 1 ? Math.min(dias, 180) : DIAS_DE_NOVEDAD,
    tipos: tipos.length ? tipos : todos,
    ocultas: Array.isArray(v.ocultas) ? v.ocultas.filter((c): c is string => typeof c === "string") : [],
    destacadas: leerDestacadas(v.destacadas),
  };
}

export type Novedad = {
  clave: string;
  tipo: TipoNovedad;
  titulo: string;
  /** "Mini training", "9,99 EUR · pago único" o el texto del anuncio. */
  detalle: string | null;
  href: string | null;
  imagen: string | null;
  fecha: string;
  gratis: boolean;
};

/**
 * Lo reciente, lo mas nuevo primero, sin repetir el pack con su anuncio. Entra
 * de todo un poco; si sobra lugar (hay solo clases, por ejemplo) se completa
 * con lo que quedo afuera.
 */
export function ordenarNovedades(lista: Novedad[], ahora = Date.now(), ajuste: AjusteNovedades = normalizarNovedades(null)): Novedad[] {
  if (!ajuste.activo) return [];
  const corte = ahora - ajuste.dias * 86_400_000;
  const porFecha = (a: Novedad, b: Novedad) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime();
  const recientes = lista
    .map((n) => ({ ...n, fecha: fechaDeNovedad(n, ajuste) }))
    .filter((n) => new Date(n.fecha).getTime() >= corte)
    .filter((n) => n.tipo === "anuncio" || ajuste.tipos.includes(n.tipo) || destacadaVigente(n.clave, ajuste, ahora))
    .filter((n) => !ajuste.ocultas.includes(n.clave))
    .filter((n) => !(n.tipo === "anuncio" && n.titulo.startsWith(PREFIJO_ANUNCIO_DE_PACK)))
    .sort(porFecha);

  const vistos = new Map<TipoNovedad, number>();
  const primero: Novedad[] = [];
  const resto: Novedad[] = [];
  for (const n of recientes) {
    const cuantos = vistos.get(n.tipo) ?? 0;
    vistos.set(n.tipo, cuantos + 1);
    (cuantos < POR_TIPO_PRIMERO ? primero : resto).push(n);
  }
  return [...primero, ...resto].slice(0, MAXIMO_NOVEDADES).sort(porFecha);
}
