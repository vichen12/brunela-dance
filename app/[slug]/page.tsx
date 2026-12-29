import type { Metadata } from "next";
import { cache } from "react";
import { notFound } from "next/navigation";
import { PaginaOferta } from "@/components/oferta/pagina-oferta";
import { leerPaginaPublica } from "@/src/features/ofertas/paginas";
import { resolverProducto } from "@/src/features/ofertas/productos";

/**
 * bruneladance.com/<nombre>: las paginas de oferta de /admin/ofertas.
 *
 * Es la ruta mas general de la web: solo llega aca lo que no es ninguna otra.
 * Lo que no existe o esta sin publicar da el 404 de siempre. Un nombre que choque
 * con una carpeta de app/ no se puede guardar (reglas.ts, RESERVADAS).
 */
export const revalidate = 60;
/** Ninguna al compilar; cada una se guarda la primera vez que se visita y se rehace al editarla. */
export function generateStaticParams() { return []; }

type Props = { params: Promise<{ slug: string }> };
const SITIO = "https://bruneladance.com";

const cargar = cache(async (slug: string) => {
  const pagina = await leerPaginaPublica(slug);
  if (!pagina) return null;
  return { pagina, producto: await resolverProducto(pagina.tipo, pagina.ref, pagina.contenido) };
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const d = await cargar((await params).slug);
  if (!d) return { title: "Página no encontrada · Brunela Dance Trainer", robots: { index: false } };
  const { pagina: { slug, nombre, contenido: c }, producto: p } = d;
  const titulo = `${(c.titulo || p.nombre || nombre).replace(/\*/g, "")} · Brunela Dance Trainer`;
  const descripcion = (c.bajada || p.descripcion || "Clases de ballet online con Brunela.").replace(/\s+/g, " ").slice(0, 160);
  return {
    title: titulo,
    description: descripcion,
    alternates: { canonical: `/${slug}` },
    robots: c.enGoogle ? undefined : { index: false, follow: true },
    openGraph: { title: titulo, description: descripcion, url: `/${slug}`, images: [c.foto || p.foto || "/brand/compartir.png"] },
  };
}

export default async function PaginaDeOferta({ params }: Props) {
  const d = await cargar((await params).slug);
  if (!d) notFound();
  const { pagina: { slug, nombre, contenido: c }, producto: p } = d;
  const foto = c.foto || p.foto || "/brand/compartir.png";
  const grafo: object[] = [];
  if (p.importe && p.disponible) {
    grafo.push({
      "@type": "Product",
      name: p.nombre || nombre,
      description: c.bajada || p.descripcion || undefined,
      image: foto.startsWith("/") ? SITIO + foto : foto,
      brand: { "@type": "Brand", name: "Brunela Dance Trainer" },
      offers: { "@type": "Offer", url: `${SITIO}/${slug}`, price: p.importe.valor, priceCurrency: p.importe.moneda, availability: "https://schema.org/InStock", ...(p.ofertaHasta ? { priceValidUntil: p.ofertaHasta.slice(0, 10) } : {}) },
    });
  }
  if (c.preguntas.length) {
    grafo.push({ "@type": "FAQPage", mainEntity: c.preguntas.map((x) => ({ "@type": "Question", name: x.p, acceptedAnswer: { "@type": "Answer", text: x.r } })) });
  }
  return (
    <>
      {grafo.length > 0 && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", "@graph": grafo }).replace(/</g, "\\u003c") }} />}
      <PaginaOferta contenido={c} producto={p} />
    </>
  );
}
