/**
 * Lo que leen los buscadores y los asistentes (Google, ChatGPT, Perplexity...)
 * para entender que es el estudio. Un solo lugar: la portada, la pagina de
 * clases online y llms.txt dicen lo mismo.
 *
 * ⚠️ SOLO DATOS CIERTOS. Nada de reseñas, estrellas o cantidad de alumnas que no
 *    esten a la vista en la web: Google penaliza los datos que la pagina no muestra.
 */
export const SITIO = "https://bruneladance.com";
export const ID_ESTUDIO = `${SITIO}/#estudio`;

export const REDES = [
  "https://www.instagram.com/brunela.dance/",
  "https://www.tiktok.com/@brunela.dance",
  "https://www.youtube.com/@brunela.dancetrainer",
  "https://www.facebook.com/brunela.dance",
];

export type PlanConPrecio = { nombre: string; resumen: string; mes: string; anual: string };
export type Pregunta = { p: string; r: string };

const BRUNELA = {
  "@type": "Person",
  "@id": `${SITIO}/#brunela`,
  name: "Brunela",
  jobTitle: "Profesora de ballet, coreógrafa y bailarina",
  url: `${SITIO}/portfolio`,
  image: `${SITIO}/fotos-landing/c-retrato.jpg`,
  worksFor: { "@id": ID_ESTUDIO },
  knowsAbout: ["Ballet clásico", "Progressing Ballet Technique (PBT)", "Progressing Contemporary Technique (PCT)", "Pilates", "Stretching"],
  sameAs: REDES,
};

export function fichaEstudio(planes: PlanConPrecio[] = []) {
  return {
    "@type": "EducationalOrganization",
    "@id": ID_ESTUDIO,
    name: "Brunela Dance Trainer",
    url: SITIO,
    logo: `${SITIO}/brand/isologo-icon.png`,
    image: `${SITIO}/brand/compartir.png`,
    description: "Estudio online de ballet y preparación integral para bailarines: clases grabadas, planes de trabajo y clases en vivo, en español.",
    email: "info@bruneladance.com",
    address: { "@type": "PostalAddress", addressLocality: "Barcelona", addressCountry: "ES" },
    areaServed: { "@type": "Country", name: "España" },
    founder: { "@id": BRUNELA["@id"] },
    sameAs: REDES,
    ...(planes.length
      ? {
          hasOfferCatalog: {
            "@type": "OfferCatalog",
            name: "Membresías del estudio online",
            itemListElement: planes.map((p) => ({
              "@type": "Offer",
              name: `Plan ${p.nombre}`,
              description: p.resumen,
              url: `${SITIO}/#planes`,
              price: p.mes,
              priceCurrency: "EUR",
              priceSpecification: { "@type": "UnitPriceSpecification", price: p.mes, priceCurrency: "EUR", billingDuration: "P1M" },
            })),
          },
        }
      : {}),
  };
}

export const fichaPersona = () => BRUNELA;
export const fichaSitio = () => ({ "@type": "WebSite", "@id": `${SITIO}/#web`, url: SITIO, name: "Brunela Dance Trainer", inLanguage: "es-ES", publisher: { "@id": ID_ESTUDIO } });

export const fichaPreguntas = (preguntas: Pregunta[]) => ({
  "@type": "FAQPage",
  mainEntity: preguntas.map((x) => ({ "@type": "Question", name: x.p, acceptedAnswer: { "@type": "Answer", text: x.r } })),
});

export const fichaMigas = (pasos: [nombre: string, ruta: string][]) => ({
  "@type": "BreadcrumbList",
  itemListElement: [["Inicio", "/"], ...pasos].map(([name, ruta], i) => ({ "@type": "ListItem", position: i + 1, name, item: SITIO + ruta })),
});

/** Listo para el <script>: un "</script>" escrito en una pregunta no puede cerrarlo. */
export const comoJsonLd = (grafo: object[]) => JSON.stringify({ "@context": "https://schema.org", "@graph": grafo }).replace(/</g, "\\u003c");

/** Los tres planes, con el importe de la base si se pudo leer. */
export const PLANES_TEXTO: Record<string, { nombre: string; resumen: string }> = {
  corps_de_ballet: { nombre: "Corps de Ballet", resumen: "Acceso ilimitado a toda la biblioteca de clases de ballet, flexibilidad y trabajo técnico." },
  solista: { nombre: "Solista", resumen: "Toda la biblioteca más planes de trabajo con objetivos concretos, como pies, rotación o flexibilidad." },
  principal: { nombre: "Principal", resumen: "Todo lo anterior más 2 clases en vivo al mes con reserva." },
};

/** Las preguntas de /clases-de-ballet-online. Se ven en la pagina, tal cual. */
export function preguntasDeClasesOnline(planes: PlanConPrecio[]): Pregunta[] {
  const desde = planes.length ? [...planes].sort((a, b) => Number(a.mes) - Number(b.mes))[0] : null;
  return [
    ...(desde
      ? [{ p: "¿Cuánto cuestan las clases de ballet online?", r: `La membresía empieza en ${desde.mes} € al mes con el plan ${desde.nombre}, con 7 días de prueba gratis; ${planes.filter((x) => x !== desde).map((x) => `el plan ${x.nombre} cuesta ${x.mes} € al mes`).join(" y ")}. También hay packs de clases con un solo pago, sin suscripción.` }]
      : []),
    { p: "¿Hay que vivir en Barcelona para tomar clases?", r: "No. El estudio es online: las clases grabadas se ven a cualquier hora desde toda España y desde cualquier otro país. Las clases en vivo se hacen por videollamada, con reserva." },
    { p: "¿Qué nivel de ballet hace falta?", r: "Hay clases de distintos niveles, y cada una indica el suyo antes de empezar, junto con la duración y los materiales. Están pensadas para personas que bailan y quieren mejorar su técnica." },
    { p: "¿Qué es PBT (Progressing Ballet Technique)?", r: "Es un método de acondicionamiento para bailarines que entrena la activación muscular, la alineación y el control que después se usan en la clase de ballet. Brunela es instructora de PBT, con formación reconocida mediante CPD credits de la Royal Academy of Dance (RAD)." },
    { p: "¿Se puede cancelar la membresía?", r: "Sí. Se cancela en cualquier momento y sin permanencia, y también se puede cambiar de plan." },
    { p: "¿Se pueden comprar clases sin suscripción?", r: "Sí. Los packs se pagan una sola vez y las clases quedan disponibles para siempre." },
  ];
}
