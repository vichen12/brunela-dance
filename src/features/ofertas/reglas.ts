import { aDireccion } from "../../lib/slug";

/**
 * Paginas de oferta: bruneladance.com/<nombre>. Lo que se puede configurar, con
 * sus topes y sus valores por defecto. Puro: lo usan el servidor, el editor (que
 * dibuja la vista previa en el navegador) y las pruebas.
 *
 * ⚠️ EL PRECIO NO ESTA ACA. Sale siempre del producto (productos.ts), igual que
 *    en el cobro: una pagina que anuncia 16 y cobra 20 es lo que no puede pasar.
 */

export const TIPOS_DE_PRODUCTO = ["pack", "plan", "vivo", "clase", "otro"] as const;
export type TipoProducto = (typeof TIPOS_DE_PRODUCTO)[number];

export type Colores = { acento: string; fondo: string; texto: string };

export type Diseno = { slug: string; nombre: string; para: string; colores: Colores };

/** Los diez. El dibujo de cada uno esta en app/estilos/oferta.css (.of--<slug>). */
export const DISENOS = [
  { slug: "editorial", nombre: "Editorial", para: "Elegante, letra grande y foto al costado", colores: { acento: "#B5474B", fondo: "#FBF5EF", texto: "#33211F" } },
  { slug: "escenario", nombre: "Escenario", para: "La foto ocupa toda la pantalla", colores: { acento: "#F08A7E", fondo: "#2A1518", texto: "#FFF4EE" } },
  { slug: "rubor", nombre: "Rubor", para: "Suave y redondeado, como tu web", colores: { acento: "#E64F55", fondo: "#FFF3EF", texto: "#3B2A2C" } },
  { slug: "revista", nombre: "Revista", para: "Como la tapa de una revista", colores: { acento: "#C8384D", fondo: "#F6E4DF", texto: "#2E1A1C" } },
  { slug: "invitacion", nombre: "Invitación", para: "Una tarjeta con letra cursiva", colores: { acento: "#A9803F", fondo: "#F8F1E6", texto: "#40322A" } },
  { slug: "galeria", nombre: "Galería", para: "Mucho blanco y líneas finas", colores: { acento: "#1F1B1A", fondo: "#FFFFFF", texto: "#1F1B1A" } },
  { slug: "flash", nombre: "Oferta flash", para: "Colores fuertes y el precio gigante", colores: { acento: "#FFD8C2", fondo: "#D9363E", texto: "#FFFFFF" } },
  { slug: "cartel", nombre: "Cartel", para: "Como el afiche de una función", colores: { acento: "#D2452F", fondo: "#F4DFC8", texto: "#34181A" } },
  { slug: "carta", nombre: "Carta", para: "Personal, como si les escribieras", colores: { acento: "#C2566A", fondo: "#FFFBF7", texto: "#443236" } },
  { slug: "gala", nombre: "Noche de gala", para: "Oscuro, con dorado", colores: { acento: "#E3BE82", fondo: "#1D1622", texto: "#F7EDE4" } },
] as const satisfies readonly Diseno[];

export const PALETAS: { nombre: string; colores: Colores }[] = [
  { nombre: "Coral", colores: { acento: "#E64F55", fondo: "#FFF3EF", texto: "#3B2A2C" } },
  { nombre: "Rosa empolvado", colores: { acento: "#B8506B", fondo: "#FBEFF1", texto: "#3D2530" } },
  { nombre: "Melocotón", colores: { acento: "#C25E3A", fondo: "#FFF1E6", texto: "#402A20" } },
  { nombre: "Lavanda", colores: { acento: "#7A5AA6", fondo: "#F5F0FB", texto: "#2E2440" } },
  { nombre: "Salvia", colores: { acento: "#4F7A62", fondo: "#F1F5EF", texto: "#24332B" } },
  { nombre: "Cielo", colores: { acento: "#3C6FA3", fondo: "#EFF5FB", texto: "#1F2F40" } },
  { nombre: "Vino", colores: { acento: "#F2B8A6", fondo: "#4A1626", texto: "#FFF1EC" } },
  { nombre: "Noche", colores: { acento: "#E3BE82", fondo: "#1D1622", texto: "#F7EDE4" } },
];

export const LETRAS = [
  { slug: "diseno", label: "La del diseño" },
  { slug: "clasica", label: "Clásica" },
  { slug: "moderna", label: "Moderna" },
  { slug: "suave", label: "Redondeada" },
  { slug: "cursiva", label: "Cursiva en el título" },
] as const;

export const ANIMACIONES = [
  { slug: "suave", label: "Suave: todo aparece de a poco" },
  { slug: "giro", label: "Giro: la foto entra dando una vuelta" },
  { slug: "flotar", label: "Flotar: la foto se mece" },
  { slug: "ninguna", label: "Sin movimiento" },
] as const;

export type Pregunta = { p: string; r: string };

export type Contenido = {
  diseno: string;
  /** null = los del diseño. */
  colores: Colores | null;
  letra: string;
  animacion: string;

  ceja: string;
  titulo: string;
  bajada: string;
  boton: string;
  nota: string;
  foto: string;

  puntosTitulo: string;
  puntos: string[];

  mostrarClases: boolean;
  clasesTitulo: string;

  historiaTitulo: string;
  historia: string;
  foto2: string;
  firma: string;

  galeria: string[];

  preguntas: Pregunta[];

  cierreTitulo: string;
  cierreTexto: string;

  /** Franja de arriba de todo. */
  alerta: string;
  /** Mensajes que aparecen en una esquina, de a uno. */
  avisos: string[];
  avisosCada: number;
  /** Ventana que se abre sola una vez. */
  ventanaTitulo: string;
  ventanaTexto: string;
  ventanaEn: number;

  /** Cuenta regresiva: "" = la de la oferta del pack, si tiene. ISO si la puso ella. */
  hasta: string;
  mostrarCuenta: boolean;

  /** Plan: "yearly" muestra y cobra el anual. */
  intervalo: "monthly" | "yearly";
  /** Solo "otro": lo que se paga por fuera de los packs y planes. */
  precioTexto: string;
  enlace: string;

  enGoogle: boolean;
};

const RESERVADAS = new Set([
  // Carpetas de app/ y de public/: ganarian ellas y la pagina no se veria nunca.
  "admin", "api", "auth", "baja", "clases-de-ballet-online", "dashboard", "estilos", "legal", "packs", "portfolio", "proximamente", "registro", "sign-in",
  "brand", "errores", "fotos-landing", "mejoras",
  // Para no pisar algo que venga despues o confundir.
  "sitemap", "robots", "icon", "favicon", "llms", "inicio", "clases", "planes", "blog", "contacto", "tienda", "login", "cuenta", "_next",
]);

/** La direccion de la pagina, o por que no se puede. */
export function direccionDePagina(texto: string): { ok: string } | { fallo: string } {
  const slug = aDireccion(texto).slice(0, 60).replace(/-+$/, "");
  if (slug.length < 3) return { fallo: "El nombre de la dirección tiene que tener al menos 3 letras." };
  if (RESERVADAS.has(slug)) return { fallo: `"${slug}" ya lo usa la web para otra cosa. Probá con otro nombre, por ejemplo "${slug}-enero".` };
  return { ok: slug };
}
export const estaReservada = (slug: string) => RESERVADAS.has(slug);

const COLOR = /^#[0-9a-f]{6}$/i;
const FOTO_PROPIA = /^\/fotos-landing\/[\w-]+\.(jpg|avif|webp|png)$/;

/** Una foto subida (https) o una de las de la web. Cualquier otra cosa, nada. */
export function fotoValida(v: unknown): string {
  if (typeof v !== "string") return "";
  const s = v.trim();
  if (FOTO_PROPIA.test(s)) return s;
  return enlaceValido(s);
}

/** Solo https: un "javascript:" en un boton publico no puede pasar. */
export function enlaceValido(v: unknown): string {
  if (typeof v !== "string" || v.length > 1000) return "";
  try {
    const u = new URL(v.trim());
    return u.protocol === "https:" && !u.username && !u.password ? u.toString() : "";
  } catch {
    return "";
  }
}

const texto = (v: unknown, tope: number) => (typeof v === "string" ? v.replace(/\r\n/g, "\n").trim().slice(0, tope) : "");
const lista = (v: unknown, cuantos: number, tope: number) =>
  (Array.isArray(v) ? v : []).map((x) => texto(x, tope)).filter(Boolean).slice(0, cuantos);
const numero = (v: unknown, min: number, max: number, por: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= min ? Math.min(n, max) : por;
};
const elegido = (v: unknown, de: readonly { slug: string }[]) => (de.some((d) => d.slug === v) ? (v as string) : de[0].slug);

function leerColores(v: unknown): Colores | null {
  const c = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const ok = (x: unknown): x is string => typeof x === "string" && COLOR.test(x);
  return ok(c.acento) && ok(c.fondo) && ok(c.texto) ? { acento: c.acento, fondo: c.fondo, texto: c.texto } : null;
}

/** Lo guardado, limpio. Lo que falta queda vacio y su bloque no se dibuja. */
export function normalizarContenido(crudo: unknown): Contenido {
  const v = (crudo && typeof crudo === "object" ? crudo : {}) as Record<string, unknown>;
  const hasta = typeof v.hasta === "string" && !Number.isNaN(Date.parse(v.hasta)) ? new Date(v.hasta).toISOString() : "";
  return {
    diseno: elegido(v.diseno, DISENOS),
    colores: leerColores(v.colores),
    letra: elegido(v.letra, LETRAS),
    animacion: elegido(v.animacion, ANIMACIONES),
    ceja: texto(v.ceja, 60),
    titulo: texto(v.titulo, 120),
    bajada: texto(v.bajada, 500),
    boton: texto(v.boton, 40) || "Quiero empezar",
    nota: texto(v.nota, 140),
    foto: fotoValida(v.foto),
    puntosTitulo: texto(v.puntosTitulo, 100),
    puntos: lista(v.puntos, 12, 200),
    mostrarClases: v.mostrarClases !== false,
    clasesTitulo: texto(v.clasesTitulo, 100),
    historiaTitulo: texto(v.historiaTitulo, 120),
    historia: texto(v.historia, 3000),
    foto2: fotoValida(v.foto2),
    firma: texto(v.firma, 60),
    galeria: (Array.isArray(v.galeria) ? v.galeria : []).map(fotoValida).filter(Boolean).slice(0, 6),
    preguntas: (Array.isArray(v.preguntas) ? v.preguntas : [])
      .map((x) => ({ p: texto((x as Pregunta)?.p, 200), r: texto((x as Pregunta)?.r, 1000) }))
      .filter((x) => x.p && x.r).slice(0, 12),
    cierreTitulo: texto(v.cierreTitulo, 120),
    cierreTexto: texto(v.cierreTexto, 400),
    alerta: texto(v.alerta, 160),
    avisos: lista(v.avisos, 8, 140),
    avisosCada: numero(v.avisosCada, 5, 120, 12),
    ventanaTitulo: texto(v.ventanaTitulo, 100),
    ventanaTexto: texto(v.ventanaTexto, 400),
    ventanaEn: numero(v.ventanaEn, 0, 120, 8),
    hasta,
    mostrarCuenta: v.mostrarCuenta !== false,
    intervalo: v.intervalo === "yearly" ? "yearly" : "monthly",
    precioTexto: texto(v.precioTexto, 60),
    enlace: enlaceValido(v.enlace),
    enGoogle: v.enGoogle !== false,
  };
}

export const coloresDe = (c: Pick<Contenido, "diseno" | "colores">): Colores =>
  c.colores ?? (DISENOS.find((d) => d.slug === c.diseno) ?? DISENOS[0]).colores;

function luz(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contraste(a: string, b: string) {
  const [x, y] = [luz(a), luz(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}
const CLARO = "#FFFFFF", OSCURO = "#241517";
const legibleSobre = (fondo: string) => (contraste(CLARO, fondo) >= 4 || contraste(CLARO, fondo) > contraste(OSCURO, fondo) ? CLARO : OSCURO);

/**
 * Los colores que usa el dibujo. Elija lo que elija, se lee: si el texto o el
 * acento no contrastan con el fondo, se cambian por uno que si.
 */
export function coloresLegibles(c: Colores) {
  const texto = contraste(c.texto, c.fondo) >= 4.5 ? c.texto : legibleSobre(c.fondo);
  return {
    fondo: c.fondo,
    texto,
    acento: c.acento,
    sobreAcento: legibleSobre(c.acento),
    /** El acento usado como letra. */
    acentoTexto: contraste(c.acento, c.fondo) >= 3.5 ? c.acento : texto,
    oscuro: luz(c.fondo) < 0.2,
  };
}

/** "tipo:ref", como viaja en el selector del panel. */
export function leerProducto(v: string): { tipo: TipoProducto; ref: string } | null {
  const i = v.indexOf(":");
  const tipo = v.slice(0, i) as TipoProducto;
  const ref = v.slice(i + 1);
  if (i < 0 || !TIPOS_DE_PRODUCTO.includes(tipo) || ref.length > 200 || (tipo !== "otro" && !/^[\w-]+$/.test(ref))) return null;
  return { tipo, ref };
}
