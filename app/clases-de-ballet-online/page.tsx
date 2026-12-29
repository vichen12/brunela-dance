import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Navbar } from "@/components/navbar";
import { BrunelaFooter } from "@/components/ui/hover-footer";
import { comoJsonLd, fichaEstudio, fichaMigas, fichaPersona, fichaPreguntas, preguntasDeClasesOnline, ID_ESTUDIO, SITIO } from "@/src/lib/seo";
import { planesConPrecio } from "@/src/lib/seo-planes";

/**
 * La pagina para quien busca "clases de ballet online" en España (2026-12-29).
 *
 * La portada habla del metodo; quien busca en Google pregunta otra cosa: cuanto
 * cuesta, que nivel hace falta, si tiene que vivir en Barcelona. Aca se responde
 * con texto corto y directo, que es tambien lo que citan los asistentes.
 *
 * Solo en español a proposito: es para busquedas en español.
 */
export const revalidate = 300;

const TITULO = "Clases de ballet online en España · Brunela Dance Trainer";
const DESCRIPCION = "Clases de ballet online en español: técnica, PBT, Pilates y flexibilidad para bailarines. Grabadas y en vivo, desde Barcelona para toda España. 7 días gratis.";

export const metadata: Metadata = {
  title: TITULO,
  description: DESCRIPCION,
  alternates: { canonical: "/clases-de-ballet-online" },
  openGraph: { title: TITULO, description: DESCRIPCION, url: "/clases-de-ballet-online", images: ["/brand/compartir.png"] },
};

const DISCIPLINAS = [
  ["Ballet", "Técnica clásica: alineación, control y limpieza del movimiento."],
  ["PBT", "Progressing Ballet Technique: activación muscular para sostener la técnica."],
  ["PCT", "Progressing Contemporary Technique: la misma idea, aplicada a la danza contemporánea."],
  ["Pilates", "Fuerza y control del centro, con mirada de bailarín."],
  ["Stretching", "Flexibilidad progresiva, sin forzar."],
] as const;

export default async function ClasesDeBalletOnlinePage() {
  const planes = await planesConPrecio();
  const preguntas = preguntasDeClasesOnline(planes);
  const curso = {
    "@type": "Course",
    name: "Clases de ballet online",
    description: DESCRIPCION,
    url: `${SITIO}/clases-de-ballet-online`,
    inLanguage: "es",
    provider: { "@id": ID_ESTUDIO },
    hasCourseInstance: { "@type": "CourseInstance", courseMode: "Online" },
    ...(planes.length ? { offers: planes.map((p) => ({ "@type": "Offer", category: "Subscription", name: p.nombre, price: p.mes, priceCurrency: "EUR", url: `${SITIO}/#planes` })) } : {}),
  };

  return (
    <>
      <style>{CSS}</style>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: comoJsonLd([fichaEstudio(planes), fichaPersona(), curso, fichaPreguntas(preguntas), fichaMigas([["Clases de ballet online", "/clases-de-ballet-online"]])]) }} />
      <Navbar />
      <main className="sistema lp co">
        <section className="co-cabeza">
          <div>
            <h1>Clases de ballet online, en español</h1>
            <p className="co-bajada">
              Brunela Dance Trainer es un estudio online de ballet y preparación para bailarines, con base en Barcelona.
              Tiene clases grabadas para hacer a cualquier hora, planes de trabajo por objetivo y clases en vivo con reserva.
            </p>
            <div className="co-botones">
              <Link href={"/#planes" as never} className="co-boton">Probar 7 días gratis <ArrowRight size={17} strokeWidth={2.4} aria-hidden="true" /></Link>
              <Link href={"/packs" as never} className="co-enlace">Ver packs de un solo pago</Link>
            </div>
          </div>
          <div className="co-foto"><Image src="/fotos-landing/c-barra.jpg" alt="Brunela trabajando en la barra de ballet" fill priority sizes="(max-width: 860px) 92vw, 520px" /></div>
        </section>

        <section className="co-bloque">
          <h2>Qué se entrena</h2>
          <dl className="co-disciplinas">
            {DISCIPLINAS.map(([n, d]) => <div key={n}><dt>{n}</dt><dd>{d}</dd></div>)}
          </dl>
        </section>

        {planes.length > 0 && (
          <section className="co-bloque">
            <h2>Cuánto cuesta</h2>
            <div className="co-tabla">
              <table>
                <thead><tr><th scope="col">Plan</th><th scope="col">Al mes</th><th scope="col">Al año</th><th scope="col">Qué incluye</th></tr></thead>
                <tbody>{planes.map((p) => <tr key={p.nombre}><th scope="row">{p.nombre}</th><td>{p.mes} €</td><td>{p.anual} €</td><td>{p.resumen}</td></tr>)}</tbody>
              </table>
            </div>
          </section>
        )}

        <section className="co-bloque">
          <h2>Quién da las clases</h2>
          <p>
            Brunela es profesora de ballet, coreógrafa y bailarina, e instructora de Pilates, PBT y PCT, con formación
            reconocida mediante CPD credits de la Royal Academy of Dance (RAD) a través de PBT. Su trabajo se centra en la
            alineación, el control y la activación correcta del cuerpo.
          </p>
          <Link href="/portfolio" className="co-enlace">Conocer su trayectoria</Link>
        </section>

        <section className="co-bloque">
          <h2>Preguntas frecuentes</h2>
          <div className="co-preguntas">{preguntas.map((x) => <div key={x.p}><h3>{x.p}</h3><p>{x.r}</p></div>)}</div>
        </section>
      </main>
      <BrunelaFooter />
    </>
  );
}

const CSS = `
.co { padding: clamp(110px, 14vw, 150px) clamp(18px, 5vw, 64px) 90px; }
.co > section { max-width: 1120px; margin: 0 auto; }
.co-cabeza { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); gap: clamp(28px, 5vw, 72px); align-items: center; }
.co h1 { font-size: clamp(38px, 5.4vw, 66px); line-height: 1.05; text-wrap: balance; color: var(--ink); }
.co h2 { font-size: clamp(28px, 3.4vw, 40px); line-height: 1.12; margin-bottom: 22px; color: var(--ink); }
.co h3 { font-size: 19px; font-weight: 800; line-height: 1.35; margin-bottom: 8px; color: var(--ink); }
.co p, .co dd, .co td { font-size: 17px; line-height: 1.65; color: var(--muted); max-width: 68ch; }
.co .co-bajada { margin-top: 20px; font-size: 18.5px; }
.co-botones { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 24px; margin-top: 30px; }
.co-boton { display: inline-flex; align-items: center; gap: 9px; min-height: 54px; padding: 0 28px; border-radius: 99px; background: var(--pink); color: #fff; font-weight: 800; text-decoration: none; transition: background .2s; }
.co-boton:hover { background: var(--pink-deep); }
.co-enlace { display: inline-flex; align-items: center; min-height: 44px; font-weight: 800; color: var(--pink-deep); text-decoration: underline; text-underline-offset: 5px; text-decoration-thickness: 1.5px; }
.co-foto { position: relative; aspect-ratio: 4 / 5; border-radius: 34px; overflow: hidden; background: var(--rubor); }
.co-foto img { object-fit: cover; object-position: 50% 26%; }
.co-bloque { padding-top: clamp(64px, 9vw, 104px); }
.co-disciplinas > div { display: grid; grid-template-columns: minmax(110px, 200px) minmax(0, 1fr); gap: 20px; padding: 18px 0; border-top: 1px solid var(--linea-fuerte); }
.co-disciplinas dt { font-size: 19px; font-weight: 800; color: var(--ink); }
.co-tabla { overflow-x: auto; }
.co table { width: 100%; min-width: 620px; border-collapse: collapse; text-align: left; }
.co th { padding: 14px 18px 14px 0; font-weight: 800; color: var(--ink); vertical-align: top; }
.co td { padding: 14px 18px 14px 0; vertical-align: top; }
.co tbody tr { border-top: 1px solid var(--linea-fuerte); }
.co td:not(:last-child) { white-space: nowrap; font-weight: 800; color: var(--ink); font-variant-numeric: tabular-nums; }
.co-preguntas { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 420px), 1fr)); gap: 34px clamp(28px, 5vw, 64px); }
@media (max-width: 860px) { .co-cabeza { grid-template-columns: 1fr; } .co-disciplinas > div { grid-template-columns: 92px minmax(0, 1fr); gap: 14px; } }
`;
