"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ExternalLink, Eye, Link2, Loader2, Monitor, Plus, Smartphone, Trash2 } from "lucide-react";
import { PaginaOferta } from "@/components/oferta/pagina-oferta";
import { ElegirDiseno } from "@/components/oferta/elegir-diseno";
import { FOTOS_DE_LA_WEB } from "@/components/oferta/muestra";
import { ElegirConBuscador } from "@/components/elegir-con-buscador";
import { SubirPortadaClase } from "@/components/subir-portada-clase";
import { Desplegable } from "@/components/desplegable";
import { CampoFecha } from "@/components/campo-fecha";
import { CampoHora } from "@/components/campo-hora";
import { isoAMadrid, madridAIso } from "@/src/features/studio/sesiones-privadas-reglas";
import { guardarPaginaAction, publicarPaginaAction, verProductoAction } from "@/src/features/admin/paginas-oferta-actions";
import {
  ANIMACIONES, LETRAS, PALETAS, coloresDe, contraste, direccionDePagina, normalizarContenido, type Colores, type Contenido,
} from "@/src/features/ofertas/reglas";
import type { ProductoDePagina } from "@/src/features/ofertas/tipos";
import type { OpcionDeProducto } from "@/src/features/ofertas/productos";

/**
 * El editor de una pagina de oferta: a la izquierda lo que se cambia, a la
 * derecha la pagina de verdad (el mismo componente que ve la gente), al
 * instante. Nada se publica hasta tocar Guardar.
 */
const SOLAPAS = [["diseno", "Diseño"], ["textos", "Textos"], ["fotos", "Fotos"], ["avisos", "Avisos"], ["oferta", "Qué ofrecés"]] as const;
type Solapa = (typeof SOLAPAS)[number][0];

const renglones = (t: string) => t.split("\n");

export function EditorDePagina({ id, slug: slugInicial, nombre: nombreInicial, publicada: publicadaInicial, contenido: inicial, producto: productoInicial, productoValor, opciones }: {
  id: string; slug: string; nombre: string; publicada: boolean; contenido: Contenido;
  producto: ProductoDePagina; productoValor: string; opciones: OpcionDeProducto[];
}) {
  const [c, setC] = useState(inicial);
  const [nombre, setNombre] = useState(nombreInicial);
  const [direccion, setDireccion] = useState(slugInicial);
  const [slug, setSlug] = useState(slugInicial);
  const [publicada, setPublicada] = useState(publicadaInicial);
  const [valor, setValor] = useState(productoValor);
  const [producto, setProducto] = useState(productoInicial);
  const [solapa, setSolapa] = useState<Solapa>("diseno");
  const [ancho, setAncho] = useState<"celular" | "compu">("celular");
  const [viendo, setViendo] = useState(false);
  const [sucio, setSucio] = useState(false);
  const [ocupado, setOcupado] = useState<"" | "guardar" | "publicar">("");
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [copiado, setCopiado] = useState(false);
  const version = useRef(0);

  const tocar = () => { version.current += 1; setSucio(true); setAviso(null); };
  const cambiar = (x: Partial<Contenido>) => { setC((a) => ({ ...a, ...x })); tocar(); };

  // Lo que se ve es lo que se va a guardar: pasa por la misma limpieza.
  const limpio = useMemo(() => normalizarContenido(c), [c]);
  const enVista: ProductoDePagina = producto.tipo === "otro" ? { ...producto, precio: limpio.precioTexto || null, href: limpio.enlace || "/" } : producto;

  useEffect(() => {
    if (!sucio) return;
    const frenar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", frenar);
    return () => window.removeEventListener("beforeunload", frenar);
  }, [sucio]);

  const pedido = useRef(0);
  async function traerProducto(v: string, intervalo: string) {
    if (!v) return;
    const este = ++pedido.current;
    const fd = new FormData();
    fd.set("producto", v); fd.set("intervalo", intervalo);
    const p = await verProductoAction(fd).catch(() => null);
    if (p && este === pedido.current) setProducto(p);
  }

  async function guardar(): Promise<boolean> {
    const enviada = version.current;
    const fd = new FormData();
    fd.set("id", id); fd.set("nombre", nombre); fd.set("direccion", direccion); fd.set("producto", valor); fd.set("contenido", JSON.stringify(limpio));
    try {
      const r = await guardarPaginaAction(fd);
      setAviso({ ok: r.ok, texto: r.mensaje ?? "" });
      if (!r.ok) return false;
      if (r.slug) { setSlug(r.slug); setDireccion(r.slug); }
      if (enviada === version.current) setSucio(false);
      return true;
    } catch {
      setAviso({ ok: false, texto: "No se pudo guardar. Fijate la conexión y probá de nuevo." });
      return false;
    }
  }
  async function alGuardar() { setOcupado("guardar"); await guardar(); setOcupado(""); }
  async function alPublicar() {
    setOcupado("publicar");
    if (publicada || (await guardar())) {
      const fd = new FormData();
      fd.set("id", id); fd.set("publicar", publicada ? "0" : "1");
      try {
        const r = await publicarPaginaAction(fd);
        setAviso({ ok: r.ok, texto: r.mensaje ?? "" });
        if (r.ok) setPublicada(!publicada);
      } catch {
        setAviso({ ok: false, texto: "No se pudo. Probá de nuevo en un momento." });
      }
    }
    setOcupado("");
  }
  async function copiar() {
    try { await navigator.clipboard.writeText(`https://bruneladance.com/${slug}`); setCopiado(true); window.setTimeout(() => setCopiado(false), 2200); } catch {}
  }

  const campo = (k: "ceja" | "titulo" | "boton" | "nota" | "puntosTitulo" | "clasesTitulo" | "historiaTitulo" | "firma" | "cierreTitulo" | "alerta" | "ventanaTitulo" | "precioTexto" | "enlace", rotulo: string, extra: { ayuda?: string; ejemplo?: string; tope: number; tipo?: string }) => (
    <label className="eo-campo">
      <span>{rotulo}</span>
      <input value={c[k]} maxLength={extra.tope} placeholder={extra.ejemplo} type={extra.tipo ?? "text"} onChange={(e) => cambiar({ [k]: e.target.value })} />
      {extra.ayuda && <small>{extra.ayuda}</small>}
    </label>
  );
  const largo = (k: "bajada" | "historia" | "cierreTexto" | "ventanaTexto", rotulo: string, extra: { ayuda?: string; ejemplo?: string; tope: number; filas?: number }) => (
    <label className="eo-campo">
      <span>{rotulo}</span>
      <textarea value={c[k]} rows={extra.filas ?? 3} maxLength={extra.tope} placeholder={extra.ejemplo} onChange={(e) => cambiar({ [k]: e.target.value })} />
      {extra.ayuda && <small>{extra.ayuda}</small>}
    </label>
  );

  const colores = coloresDe(c);
  const pintar = (x: Partial<Colores>) => cambiar({ colores: { ...colores, ...x } });
  const cuando = c.hasta ? isoAMadrid(c.hasta) : { fecha: "", hora: "" };
  const [dia, setDia] = useState(cuando.fecha);
  const [hora, setHora] = useState(cuando.hora);
  const ponerFin = (d: string, h: string) => { setDia(d); setHora(h); cambiar({ hasta: (d && madridAIso(d, h || "23:55")) || "" }); };
  const dir = direccionDePagina(direccion);

  return (
    <div className="eo">
      <style>{CSS}</style>

      <div className="eo-barra">
        <div className="eo-estado">
          <strong>{nombre || "Sin nombre"}</strong>
          <small><span className={"eo-punto" + (publicada ? " es-pub" : "")} aria-hidden="true" />{publicada ? "Publicada" : "Borrador, solo la ves vos"} · {sucio ? "cambios sin guardar" : "guardada"}</small>
        </div>
        <div className="eo-acciones">
          <button type="button" className="ad-btn eo-solo-cel" onClick={() => setViendo(!viendo)}><Eye size={15} strokeWidth={2.2} aria-hidden="true" /> {viendo ? "Editar" : "Ver cómo queda"}</button>
          {publicada && <a className="ad-btn" href={`/${slug}`} target="_blank" rel="noopener"><ExternalLink size={15} strokeWidth={2.2} aria-hidden="true" /> Abrir</a>}
          {publicada && <button type="button" className="ad-btn" onClick={copiar}>{copiado ? <Check size={15} strokeWidth={2.6} aria-hidden="true" /> : <Link2 size={15} strokeWidth={2.2} aria-hidden="true" />} {copiado ? "Copiado" : "Copiar enlace"}</button>}
          <button type="button" className="ad-btn" onClick={alPublicar} disabled={!!ocupado}>{ocupado === "publicar" ? "Un momento…" : publicada ? "Despublicar" : "Guardar y publicar"}</button>
          <button type="button" className="ad-btn ad-btn--lleno" onClick={alGuardar} disabled={!!ocupado || !sucio}>{ocupado === "guardar" ? <><Loader2 size={15} className="eo-gira" aria-hidden="true" /> Guardando…</> : "Guardar"}</button>
        </div>
      </div>
      <div role="status">{aviso && <p className={"ad-aviso ad-aviso--" + (aviso.ok ? "ok" : "error")}>{aviso.texto}</p>}</div>

      <div className={"eo-cuerpo" + (viendo ? " es-viendo" : "")}>
        <div className="eo-panel">
          <div className="eo-solapas" role="tablist" aria-label="Qué cambiar">
            {SOLAPAS.map(([k, t]) => <button key={k} type="button" role="tab" aria-selected={solapa === k} onClick={() => setSolapa(k)}>{t}</button>)}
          </div>

          {solapa === "diseno" && (
            <div className="eo-grupo">
              <ElegirDiseno valor={c.diseno} onCambio={(diseno) => cambiar({ diseno, colores: null })} />
              <div className="eo-campo">
                <span>Colores</span>
                <div className="eo-paletas">
                  <button type="button" onClick={() => cambiar({ colores: null })} aria-pressed={!c.colores}>Los del diseño</button>
                  {PALETAS.map((p) => (
                    <button key={p.nombre} type="button" onClick={() => cambiar({ colores: p.colores })} aria-pressed={JSON.stringify(c.colores) === JSON.stringify(p.colores)}>
                      <i style={{ background: p.colores.fondo }} /><i style={{ background: p.colores.acento }} />{p.nombre}
                    </button>
                  ))}
                </div>
                <div className="eo-colores">
                  {([["fondo", "Fondo"], ["acento", "Botones y detalles"], ["texto", "Letra"]] as const).map(([k, t]) => (
                    <label key={k}><input type="color" value={colores[k]} onChange={(e) => pintar({ [k]: e.target.value })} /> {t}</label>
                  ))}
                </div>
                {contraste(colores.texto, colores.fondo) < 4.5 && <small>Esa letra no se lee bien sobre ese fondo, así que la página usa una más clara o más oscura.</small>}
              </div>
              <div className="eo-campo"><span>Letra de los títulos</span><Desplegable etiqueta="Letra de los títulos" opciones={LETRAS.map((l) => ({ value: l.slug, label: l.label }))} value={c.letra} onChange={(letra) => cambiar({ letra })} /></div>
              <div className="eo-campo"><span>Movimiento</span><Desplegable etiqueta="Movimiento" opciones={ANIMACIONES.map((l) => ({ value: l.slug, label: l.label }))} value={c.animacion} onChange={(animacion) => cambiar({ animacion })} /></div>
            </div>
          )}

          {solapa === "textos" && (
            <div className="eo-grupo">
              <p className="eo-ayuda">Lo que dejes vacío no aparece. En los títulos, poné una palabra entre *asteriscos* para destacarla.</p>
              <h3>Arriba de todo</h3>
              {campo("ceja", "Texto chico sobre el título", { tope: 60, ejemplo: "Pack de clases" })}
              {campo("titulo", "Título", { tope: 120, ejemplo: "Volvé a *bailar*" })}
              {largo("bajada", "Debajo del título", { tope: 500 })}
              {campo("boton", "Botón", { tope: 40, ejemplo: "Lo quiero" })}
              {campo("nota", "Aclaración debajo del botón", { tope: 140, ejemplo: "Pago seguro con tarjeta" })}
              <h3>Qué incluye</h3>
              {campo("puntosTitulo", "Título", { tope: 100, ejemplo: "Qué incluye" })}
              <label className="eo-campo"><span>Lista, uno por renglón</span><textarea rows={5} value={c.puntos.join("\n")} onChange={(e) => cambiar({ puntos: renglones(e.target.value).slice(0, 12) })} /></label>
              {producto.clases.length > 0 && <>
                <label className="eo-tilde"><input type="checkbox" checked={c.mostrarClases} onChange={(e) => cambiar({ mostrarClases: e.target.checked })} /> Mostrar las clases que trae, con su foto</label>
                {c.mostrarClases && campo("clasesTitulo", "Título de las clases", { tope: 100 })}
              </>}
              <h3>Tu mensaje</h3>
              {campo("historiaTitulo", "Título", { tope: 120, ejemplo: "Por qué armé este pack" })}
              {largo("historia", "Texto", { tope: 3000, filas: 7, ayuda: "Dejá un renglón en blanco para separar párrafos." })}
              {campo("firma", "Firma", { tope: 60 })}
              <h3>Preguntas frecuentes</h3>
              {c.preguntas.map((x, i) => (
                <div key={i} className="eo-pregunta">
                  <input value={x.p} maxLength={200} aria-label={`Pregunta ${i + 1}`} placeholder="¿Necesito experiencia?" onChange={(e) => cambiar({ preguntas: c.preguntas.map((y, j) => (j === i ? { ...y, p: e.target.value } : y)) })} />
                  <textarea value={x.r} rows={2} maxLength={1000} aria-label={`Respuesta ${i + 1}`} placeholder="La respuesta" onChange={(e) => cambiar({ preguntas: c.preguntas.map((y, j) => (j === i ? { ...y, r: e.target.value } : y)) })} />
                  <button type="button" onClick={() => cambiar({ preguntas: c.preguntas.filter((_, j) => j !== i) })}><Trash2 size={14} strokeWidth={2.2} aria-hidden="true" /> Quitar</button>
                </div>
              ))}
              {c.preguntas.length < 12 && <button type="button" className="ad-btn" onClick={() => cambiar({ preguntas: [...c.preguntas, { p: "", r: "" }] })}><Plus size={15} strokeWidth={2.2} aria-hidden="true" /> Agregar pregunta</button>}
              <h3>Cierre</h3>
              {campo("cierreTitulo", "Título final", { tope: 120 })}
              {largo("cierreTexto", "Texto final", { tope: 400 })}
            </div>
          )}

          {solapa === "fotos" && (
            <div className="eo-grupo">
              <SubirPortadaClase titulo="Foto principal" defaultValue={c.foto} onCambio={(foto) => cambiar({ foto })} opciones={FOTOS_DE_LA_WEB} textoOpciones="O elegí una de las de tu web:"
                ayudaVacio="Mejor vertical, con vos en el centro." ayudaLista="Mejor vertical, con vos en el centro." />
              <SubirPortadaClase titulo="Foto junto a tu mensaje" defaultValue={c.foto2} onCambio={(foto2) => cambiar({ foto2 })} opciones={FOTOS_DE_LA_WEB} textoOpciones="O elegí una de las de tu web:"
                ayudaVacio="Opcional. Va al lado del texto de «Tu mensaje»." ayudaLista="Va al lado del texto de «Tu mensaje»." />
              <h3>Galería</h3>
              <p className="eo-ayuda">Hasta 6 fotos, todas juntas en una franja.</p>
              {c.galeria.map((f, i) => (
                <SubirPortadaClase key={i + f} titulo={`Foto ${i + 1}`} defaultValue={f} ayudaLista="Quitala o cambiala cuando quieras."
                  onCambio={(u) => cambiar({ galeria: u ? c.galeria.map((g, j) => (j === i ? u : g)) : c.galeria.filter((_, j) => j !== i) })} />
              ))}
              {c.galeria.length < 6 && (
                <SubirPortadaClase key={"nueva" + c.galeria.length} titulo="Agregar una foto" ayudaVacio="Subí una o elegila de abajo." onCambio={(u) => { if (u) cambiar({ galeria: [...c.galeria, u] }); }} opciones={FOTOS_DE_LA_WEB} textoOpciones="Fotos de tu web:" />
              )}
            </div>
          )}

          {solapa === "avisos" && (
            <div className="eo-grupo">
              <h3>Franja de arriba</h3>
              {campo("alerta", "Alerta", { tope: 160, ejemplo: "Solo hasta el domingo" })}
              <h3>Notificaciones que aparecen en la pantalla</h3>
              <label className="eo-campo"><span>Una por renglón</span><textarea rows={4} value={c.avisos.join("\n")} placeholder={"Las clases quedan tuyas para siempre\nPodés empezar hoy mismo"} onChange={(e) => cambiar({ avisos: renglones(e.target.value).slice(0, 8) })} />
                <small>Salen en una esquina, de a una. Poné cosas ciertas: inventar compras o cupos es publicidad engañosa.</small></label>
              <label className="eo-campo eo-corto"><span>Segundos entre una y otra</span><input type="number" min={5} max={120} value={c.avisosCada} onChange={(e) => cambiar({ avisosCada: Number(e.target.value) })} /></label>
              <h3>Ventana que se abre sola</h3>
              <p className="eo-ayuda">Una vez por visita. En la vista previa no se abre.</p>
              {campo("ventanaTitulo", "Título", { tope: 100, ejemplo: "¿Te quedó alguna duda?" })}
              {largo("ventanaTexto", "Texto", { tope: 400 })}
              <label className="eo-campo eo-corto"><span>A los cuántos segundos</span><input type="number" min={0} max={120} value={c.ventanaEn} onChange={(e) => cambiar({ ventanaEn: Number(e.target.value) })} /></label>
              <h3>Cuenta regresiva</h3>
              <label className="eo-tilde"><input type="checkbox" checked={c.mostrarCuenta} onChange={(e) => cambiar({ mostrarCuenta: e.target.checked })} /> Mostrar la cuenta regresiva</label>
              {c.mostrarCuenta && <>
                <div className="eo-campo"><span>Termina el (hora de España)</span>
                  <div className="eo-fin" key={c.hasta ? "con" : "sin"}><CampoFecha defaultValue={dia} onCambio={(d) => ponerFin(d, hora)} etiqueta="Día" /><CampoHora defaultValue={hora} onCambio={(h) => ponerFin(dia, h)} etiqueta="Hora" placeholder="Hora" /></div>
                  <small>{producto.ofertaHasta && !c.hasta ? "Sin fecha, usa la de la oferta que ya tiene el pack." : "Cuando llega la hora, el reloj desaparece. No cambia el precio: para bajarlo unos días, usá «Oferta por tiempo limitado» en el pack."}</small></div>
                {c.hasta && <button type="button" className="ad-btn" onClick={() => ponerFin("", "")}>Quitar la fecha</button>}
              </>}
            </div>
          )}

          {solapa === "oferta" && (
            <div className="eo-grupo">
              <div className="eo-campo"><span>Qué ofrecés en esta página</span>
                <ElegirConBuscador opciones={opciones} defaultValue={valor} etiqueta="Qué ofrecés" placeholder="Buscá un pack, plan o clase…" queEs={{ singular: "nada", plural: "resultados" }}
                  onChange={(v) => { if (!v || v === valor) return; setValor(v); tocar(); void traerProducto(v, c.intervalo); }} />
                <small>El precio sale solo de ahí, y es el que se cobra. Si lo cambiás en Precios o en el pack, cambia acá.</small></div>
              {producto.motivo && !(producto.tipo === "otro" && limpio.enlace) && <p className="ad-aviso ad-aviso--error">{producto.motivo}</p>}
              {["plan", "vivo", "clase"].includes(producto.tipo) && (
                <div className="eo-campo"><span>Cómo se paga el plan</span>
                  <Desplegable etiqueta="Cómo se paga" opciones={[{ value: "monthly", label: "Por mes" }, { value: "yearly", label: "Por año" }]} value={c.intervalo} onChange={(v) => { const intervalo = v === "yearly" ? "yearly" as const : "monthly" as const; cambiar({ intervalo }); void traerProducto(valor, intervalo); }} /></div>
              )}
              {producto.tipo === "otro" && <>
                {campo("precioTexto", "Precio", { tope: 60, ejemplo: "45 €", ayuda: "Tiene que ser el mismo que cobra el enlace de abajo." })}
                {campo("enlace", "A dónde lleva el botón", { tope: 1000, tipo: "url", ejemplo: "https://buy.stripe.com/…", ayuda: "Un enlace de pago de Stripe, de WhatsApp (https://wa.me/…) o de un formulario." })}
              </>}
              <h3>La página</h3>
              <label className="eo-campo"><span>Nombre (solo lo ves vos)</span><input value={nombre} maxLength={120} onChange={(e) => { setNombre(e.target.value); tocar(); }} /></label>
              <label className="eo-campo"><span>Dirección</span>
                <span className="eo-dir"><i>bruneladance.com/</i><input value={direccion} maxLength={60} spellCheck={false} autoCapitalize="none" onChange={(e) => { setDireccion(e.target.value); tocar(); }} /></span>
                <small>{"fallo" in dir ? dir.fallo : dir.ok !== direccion ? `Va a quedar: bruneladance.com/${dir.ok}` : publicada ? "Si la cambiás, el enlace que ya compartiste deja de andar." : "Es lo que vas a compartir."}</small></label>
              <label className="eo-tilde"><input type="checkbox" checked={c.enGoogle} onChange={(e) => cambiar({ enGoogle: e.target.checked })} /> Que aparezca en Google</label>
            </div>
          )}
        </div>

        <div className="eo-vista">
          <div className="eo-anchos" role="group" aria-label="Tamaño de la vista previa">
            <button type="button" aria-pressed={ancho === "celular"} onClick={() => setAncho("celular")}><Smartphone size={15} strokeWidth={2.2} aria-hidden="true" /> Celular</button>
            <button type="button" aria-pressed={ancho === "compu"} onClick={() => setAncho("compu")}><Monitor size={15} strokeWidth={2.2} aria-hidden="true" /> Computadora</button>
          </div>
          <div className={"eo-marco es-" + ancho}>
            <div className="eo-pantalla"><div className="eo-scroll"><PaginaOferta key={limpio.diseno + limpio.animacion} contenido={limpio} producto={enVista} vista /></div></div>
          </div>
        </div>
      </div>
    </div>
  );
}

const CSS = `
.eo { display: flex; flex-direction: column; gap: 14px; }
.eo-barra { position: sticky; top: 72px; z-index: 20; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 18px; border-radius: 24px; background: #fff; border: 1px solid var(--linea); box-shadow: var(--sombra); }
.eo-estado { min-width: 0; }
.eo-estado strong { display: block; font-size: 18px; font-weight: 900; color: var(--ink); }
.eo-estado small { display: flex; align-items: center; gap: 7px; font-size: 13px; color: var(--muted); }
.eo-punto { width: 8px; height: 8px; border-radius: 50%; background: #D9A27F; }
.eo-punto.es-pub { background: #4E9A5B; }
.eo-acciones { display: flex; flex-wrap: wrap; gap: 8px; }
.eo-acciones button:disabled { opacity: .55; cursor: default; }
.eo-solo-cel { display: none; }
.eo-gira { animation: eo-gira 1s linear infinite; }
@keyframes eo-gira { to { transform: rotate(360deg); } }
.eo-cuerpo { display: grid; grid-template-columns: minmax(0, 470px) minmax(0, 1fr); gap: 18px; align-items: start; }
.eo-panel { padding: 16px; border-radius: var(--radio); background: #fff; border: 1px solid var(--linea); min-width: 0; }
.eo-solapas { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 18px; }
.eo-solapas button, .eo-anchos button, .eo-paletas button { display: inline-flex; align-items: center; gap: 7px; min-height: 42px; padding: 0 15px; border-radius: 99px; border: 1.5px solid var(--linea-fuerte); background: #fff; color: var(--ink); font: inherit; font-size: 13.5px; font-weight: 800; cursor: pointer; }
.eo-solapas button[aria-selected="true"], .eo-anchos button[aria-pressed="true"] { background: var(--pink); border-color: var(--pink); color: #fff; }
.eo-grupo { display: flex; flex-direction: column; gap: 16px; }
.eo-grupo h3 { margin-top: 12px; padding-top: 18px; border-top: 1px solid var(--linea); font-size: 16px; font-weight: 900; color: var(--ink); }
.eo-ayuda { font-size: 13.5px; line-height: 1.5; color: var(--muted); }
.eo-campo { display: flex; flex-direction: column; gap: 7px; min-width: 0; }
.eo-campo > span:first-child { font-size: 13px; font-weight: 800; color: var(--ink); }
.eo-campo > small { font-size: 12.5px; line-height: 1.5; color: var(--muted); }
.eo-campo > input, .eo-campo > textarea, .eo-pregunta input, .eo-pregunta textarea, .eo-dir { width: 100%; min-height: 46px; padding: 11px 14px; border-radius: 14px; border: 1.5px solid var(--linea-fuerte); background: #fff; font: inherit; font-size: 14.5px; line-height: 1.5; color: var(--ink); resize: vertical; }
.eo-campo > input:focus, .eo-campo > textarea:focus, .eo-pregunta input:focus, .eo-pregunta textarea:focus, .eo-dir:focus-within { outline: none; border-color: var(--pink); box-shadow: 0 0 0 4px rgba(230,79,85,.1); }
.eo-corto > input { max-width: 120px; }
.eo-dir { display: flex; align-items: center; }
.eo-dir i { font-style: normal; color: var(--muted); }
.eo-dir input { flex: 1; min-width: 0; border: 0; padding: 0; background: none; font: inherit; font-weight: 800; color: var(--ink); outline: none; }
.eo-tilde { display: flex; align-items: center; gap: 10px; min-height: 44px; font-size: 14px; font-weight: 700; color: var(--ink); cursor: pointer; }
.eo-tilde input { width: 20px; height: 20px; accent-color: var(--pink); }
.eo-paletas { display: flex; flex-wrap: wrap; gap: 8px; }
.eo-paletas button[aria-pressed="true"] { border-color: var(--pink); background: var(--rubor); }
.eo-paletas i { width: 16px; height: 16px; border-radius: 50%; border: 1px solid rgba(0,0,0,.14); }
.eo-paletas i + i { margin-left: -13px; }
.eo-colores { display: flex; flex-wrap: wrap; gap: 6px 18px; margin-top: 4px; }
.eo-colores label { display: inline-flex; align-items: center; gap: 9px; min-height: 44px; font-size: 13.5px; font-weight: 700; color: var(--ink); cursor: pointer; }
.eo-colores input { width: 40px; height: 40px; padding: 0; border: 0; background: none; cursor: pointer; }
.eo-pregunta { display: flex; flex-direction: column; gap: 8px; padding: 12px; border-radius: 18px; background: var(--crema); border: 1px solid var(--linea); }
.eo-pregunta button { align-self: flex-start; display: inline-flex; align-items: center; gap: 6px; min-height: 40px; padding: 0 6px; border: 0; background: none; color: var(--pink-deep); font: inherit; font-size: 13px; font-weight: 800; cursor: pointer; }
.eo-fin { display: grid; grid-template-columns: 1.5fr 1fr; gap: 8px; }
.eo-vista { position: sticky; top: 168px; min-width: 0; }
.eo-anchos { display: flex; justify-content: center; gap: 8px; margin-bottom: 12px; }
.eo-marco { container-type: size; position: relative; margin: 0 auto; height: clamp(420px, calc(100vh - 250px), 860px); border-radius: 30px; overflow: hidden; border: 8px solid #3B2A2C; background: #fff; box-shadow: var(--sombra); }
.eo-marco.es-celular { max-width: 400px; }
.eo-marco.es-compu { border-radius: 16px; }
.eo-pantalla { position: absolute; left: 0; top: 0; width: var(--w); --e: calc(100cqw / var(--w)); height: calc(100cqh / (var(--e))); overflow: hidden; transform-origin: 0 0; transform: scale(var(--e)); }
.es-celular .eo-pantalla { --w: 390px; }
.es-compu .eo-pantalla { --w: 1240px; }
.eo-scroll { height: 100%; overflow-y: auto; overscroll-behavior: contain; }
@media (max-width: 1080px) {
  .eo-solo-cel { display: inline-flex; }
  .eo-barra { position: static; }
  .eo-cuerpo { grid-template-columns: minmax(0, 1fr); }
  .eo-vista { display: none; position: static; }
  .es-viendo .eo-vista { display: block; }
  .es-viendo .eo-panel { display: none; }
}
`;
