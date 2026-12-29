import "@/app/estilos/oferta.css";
import { Check, Clock, PlayCircle } from "lucide-react";
import { CuentaDeOferta } from "@/components/oferta/cuenta-de-oferta";
import { FlotantesDeOferta } from "@/components/oferta/flotantes-de-oferta";
import { coloresDe, coloresLegibles, type Contenido } from "@/src/features/ofertas/reglas";
import type { ProductoDePagina } from "@/src/features/ofertas/tipos";

/**
 * Una pagina de oferta entera. La dibuja el servidor en bruneladance.com/<slug>
 * y el navegador en la vista previa del editor: por eso no tiene nada de
 * servidor ni lee la base, todo llega por props.
 *
 * El HTML es UNO para los diez diseños; lo que cambia es app/estilos/oferta.css
 * (.of--<diseno>). Las medidas usan container queries y no media queries: asi la
 * vista previa de celular del editor es fiel aunque la pantalla sea grande.
 */

/** "Volvé a *bailar*" -> la palabra entre asteriscos, destacada. */
function Destacado({ texto }: { texto: string }) {
  return <>{texto.split(/\*([^*]+)\*/).map((t, i) => (i % 2 ? <em key={i}>{t}</em> : t))}</>;
}
const parrafos = (t: string) => t.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);

export function PaginaOferta({ contenido: c, producto: p, vista = false }: { contenido: Contenido; producto: ProductoDePagina; vista?: boolean }) {
  const col = coloresLegibles(coloresDe(c));
  const estilo = {
    "--f": col.fondo, "--t": col.texto, "--a": col.acento, "--sa": col.sobreAcento, "--at": col.acentoTexto,
  } as React.CSSProperties;
  const titulo = c.titulo || p.nombre;
  const hasta = c.mostrarCuenta ? c.hasta || p.ofertaHasta : null;
  const terminada = p.tipo === "vivo" && !p.disponible;
  const boton = terminada ? "Ver los planes" : c.boton;
  const afuera = p.tipo === "otro";
  // En la vista previa ya hay un <main> afuera (el del panel).
  const Cuerpo = vista ? "div" : "main";
  const cinta = [p.descuento ? `-${p.descuento}%` : "", c.ceja, p.nombre].filter(Boolean);

  const Boton = ({ clase = "" }: { clase?: string }) => (
    <a className={"of-btn " + clase} href={p.href} {...(afuera ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{boton}</a>
  );
  const Precio = () => p.precio ? (
    <p className="of-precio">
      {p.precioAntes && <s aria-label={`Antes ${p.precioAntes}`}>{p.precioAntes}</s>}
      <strong>{p.precio}</strong>
      {p.descuento ? <span className="of-pct">-{p.descuento}%</span> : null}
      {p.detallePrecio && <small>{p.detallePrecio}</small>}
    </p>
  ) : null;

  return (
    <div
      className={`of of--${c.diseno} of-l-${c.letra} of-m-${c.animacion}${col.oscuro ? " es-oscura" : ""}${vista ? " es-vista" : ""}`}
      style={estilo}
      // En la vista previa los enlaces no llevan a ningun lado.
      {...(vista ? { onClickCapture: (e: React.MouseEvent) => { if ((e.target as Element).closest("a")) e.preventDefault(); } } : {})}
    >
      {c.alerta && <p className="of-alerta">{c.alerta}</p>}
      <div className="of-lienzo">
        <header className="of-barra">
          <a href="/" className="of-marca">Brunela <span>Dance Trainer</span></a>
          <Boton clase="of-btn--chico" />
        </header>

        <Cuerpo className="of-main">
          <section className="of-hero">
            <div className="of-hero-txt">
              {c.ceja && <p className="of-ceja">{c.ceja}</p>}
              <h1><Destacado texto={titulo} /></h1>
              {(c.bajada || p.fecha) && (
                <div className="of-bajada">
                  {p.fecha && <p className="of-fecha">{p.fecha}</p>}
                  {parrafos(c.bajada).map((t, i) => <p key={i}>{t}</p>)}
                </div>
              )}
              <div className="of-compra" id={vista ? undefined : "comprar"}>
                {terminada && <p className="of-termino">Esta clase ya pasó. Con un plan podés entrar a la próxima.</p>}
                <Precio />
                {hasta && !terminada && <CuentaDeOferta hasta={hasta} />}
                <Boton />
                {c.nota && <p className="of-nota">{c.nota}</p>}
                {p.soloPara && <p className="of-nota">Solo para alumnas de {p.soloPara}.</p>}
              </div>
            </div>
            {c.foto && (
              <figure className="of-foto">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={c.foto} alt={titulo.replace(/\*/g, "")} />
              </figure>
            )}
          </section>

          {c.diseno === "flash" && cinta.length > 0 && (
            <div className="of-cinta" aria-hidden="true"><div>{Array.from({ length: 12 }, (_, i) => <span key={i}>{cinta[i % cinta.length]}</span>)}</div></div>
          )}

          {c.puntos.length > 0 && (
            <section className="of-sec of-puntos">
              {c.puntosTitulo && <h2><Destacado texto={c.puntosTitulo} /></h2>}
              <ul>{c.puntos.map((t, i) => <li key={i}><Check size={18} strokeWidth={2.4} aria-hidden="true" /><span>{t}</span></li>)}</ul>
            </section>
          )}

          {c.mostrarClases && p.clases.length > 0 && (
            <section className="of-sec of-clases">
              <h2><Destacado texto={c.clasesTitulo || "Las clases"} /></h2>
              <ul>
                {p.clases.map((x, i) => (
                  <li key={i}>
                    <span className="of-clase-img">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {x.portada ? <img src={x.portada} alt="" loading="lazy" /> : <PlayCircle size={26} strokeWidth={1.6} aria-hidden="true" />}
                    </span>
                    <strong>{x.titulo}</strong>
                    {x.minutos > 0 && <small><Clock size={13} strokeWidth={2.2} aria-hidden="true" /> {x.minutos} min</small>}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {(c.historia || c.historiaTitulo) && (
            <section className={"of-sec of-historia" + (c.foto2 ? " con-foto" : "")}>
              {c.foto2 && (
                <figure>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={c.foto2} alt="" loading="lazy" />
                </figure>
              )}
              <div>
                {c.historiaTitulo && <h2><Destacado texto={c.historiaTitulo} /></h2>}
                {parrafos(c.historia).map((t, i) => <p key={i}>{t}</p>)}
                {c.historia && c.firma && <p className="of-firma">{c.firma}</p>}
              </div>
            </section>
          )}

          {c.galeria.length > 0 && (
            <section className="of-galeria" data-n={c.galeria.length} aria-label="Fotos">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {c.galeria.map((f, i) => <img key={f + i} src={f} alt="" loading="lazy" />)}
            </section>
          )}

          {c.preguntas.length > 0 && (
            <section className="of-sec of-preguntas">
              <h2>Preguntas frecuentes</h2>
              {c.preguntas.map((x, i) => <details key={i}><summary>{x.p}</summary>{parrafos(x.r).map((t, j) => <p key={j}>{t}</p>)}</details>)}
            </section>
          )}

          {(c.cierreTitulo || c.cierreTexto) && (
            <section className="of-cierre">
              {c.cierreTitulo && <h2><Destacado texto={c.cierreTitulo} /></h2>}
              {c.cierreTexto && <p>{c.cierreTexto}</p>}
              <Precio />
              <Boton />
            </section>
          )}
        </Cuerpo>

        <footer className="of-pie">
          <span>Brunela Dance Trainer</span>
          <nav aria-label="Legales">
            <a href="https://www.instagram.com/brunela.dance/" target="_blank" rel="noopener noreferrer">Instagram</a>
            <a href="mailto:info@bruneladance.com">Contacto</a>
            <a href="/legal/condiciones">Condiciones</a>
            <a href="/legal/privacidad">Privacidad</a>
            <a href="/legal/aviso-legal">Aviso legal</a>
          </nav>
        </footer>
      </div>

      <FlotantesDeOferta
        key={vista ? `${c.avisos.join("|")}·${c.ventanaTitulo}` : undefined}
        avisos={c.avisos} cada={c.avisosCada}
        ventanaTitulo={c.ventanaTitulo} ventanaTexto={c.ventanaTexto} ventanaEn={c.ventanaEn}
        precio={p.precio} boton={boton} href={p.href} afuera={afuera} vista={vista}
      />
    </div>
  );
}
