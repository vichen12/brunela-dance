import { leerPacksEnVenta } from "@/src/features/studio/packs-en-venta";
import { leerPaginasParaGoogle } from "@/src/features/ofertas/paginas";
import { SITIO, preguntasDeClasesOnline } from "@/src/lib/seo";
import { planesConPrecio } from "@/src/lib/seo-planes";

/**
 * bruneladance.com/llms.txt: el estudio contado en texto plano para los
 * asistentes (ChatGPT, Claude, Perplexity). Sale de la base, asi los precios y
 * los packs son los de hoy.
 */
export const revalidate = 3600;

const linea = (t: string) => t.replace(/\s+/g, " ").trim();

export async function GET() {
  const [planes, packs, paginas] = await Promise.all([planesConPrecio(), leerPacksEnVenta(), leerPaginasParaGoogle()]);
  const texto = [
    "# Brunela Dance Trainer",
    "",
    "> Estudio online de ballet y preparación integral para bailarines, en español y con base en Barcelona (España). Clases grabadas, planes de trabajo y clases en vivo con Brunela, profesora de ballet, coreógrafa y bailarina.",
    "",
    "Disciplinas: ballet, PBT (Progressing Ballet Technique), PCT (Progressing Contemporary Technique), Pilates y stretching.",
    "",
    "## Membresías",
    ...(planes.length ? planes.map((p) => `- ${p.nombre}: ${p.mes} € al mes o ${p.anual} € al año. ${p.resumen}`) : [`- Los precios de hoy están en ${SITIO}/#planes`]),
    "- Prueba gratis de 7 días. Se cancela cuando se quiera, sin permanencia.",
    "",
    "## Packs (un solo pago)",
    ...(packs.length
      ? packs.map((p) => `- [${linea(p.name_i18n?.es ?? p.slug)}](${SITIO}/packs/${p.slug}): ${((p.oferta?.precioCentimos ?? p.price_cents) / 100).toFixed(2)} ${p.currency.toUpperCase()}. ${linea(p.description_i18n?.es ?? "").slice(0, 200)}`.trim())
      : [`- Ver ${SITIO}/packs`]),
    "",
    "## Preguntas frecuentes",
    ...preguntasDeClasesOnline(planes).flatMap((x) => [`### ${x.p}`, x.r, ""]),
    "## Páginas",
    `- [Inicio](${SITIO}/)`,
    `- [Clases de ballet online](${SITIO}/clases-de-ballet-online)`,
    `- [Packs de clases](${SITIO}/packs)`,
    `- [Trayectoria de Brunela](${SITIO}/portfolio)`,
    ...paginas.map((p) => `- ${SITIO}/${p.slug}`),
    "",
    "Contacto: info@bruneladance.com",
    "",
  ].join("\n");
  return new Response(texto, { headers: { "content-type": "text/plain; charset=utf-8" } });
}
