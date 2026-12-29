"use client";
import { AlertTriangle, Check, CreditCard, PlayCircle, Plus, Pencil, Trash2, Users, X, Zap } from "lucide-react";
import { SelectorMultiple } from "@/components/selector-multiple";
import { PLANES } from "@/src/features/studio/catalogo-clases";

import { Desplegable } from "@/components/desplegable";
import { ElegirConBuscador } from "@/components/elegir-con-buscador";
import { SubirPortadaClase } from "@/components/subir-portada-clase";
import { CampoFechaHora } from "@/components/campo-fecha-hora";
import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { BotonEnviar } from "@/components/boton-enviar";
import { useRefrescar } from "@/components/usar-refrescar";
import { AdminDrawer, BloqueAvanzado, botonBorrar, botonPrincipal, campoSuave, etiquetaSuave } from "@/components/admin-drawer";
import {
  addVideoToPackAction,
  deletePackAction,
  removeVideoFromPackAction,
  updatePackAction,
} from "@/src/features/admin/packs-actions";
import { guardarOfertaDePackAction, quitarOfertaDePackAction } from "@/src/features/admin/ofertas-actions";

/**
 * Edicion de un pack, en panel lateral.
 *
 * El precio y los identificadores de Stripe SI estan aca, junto al resto:
 * obligar a crear el pack en una pantalla y cargarle el identificador en otra
 * era un ida y vuelta sin motivo. En /admin/precios siguen viendose todos
 * juntos para revisar de un vistazo.
 *
 * Las dos pantallas guardan con el MISMO interprete
 * (src/features/admin/precio-de-pack.ts), asi que no pueden mostrar numeros
 * distintos -- que era el riesgo real de tener dos formularios.
 */

export type PackAdmin = {
  id: string;
  slug: string;
  name_i18n: Record<string, string>;
  description_i18n: Record<string, string>;
  price_cents: number;
  currency: string;
  cover_image_url: string | null;
  display_order: number;
  is_published: boolean;
  show_on_landing: boolean;
  is_featured: boolean;
  stripe_price_id_test: string | null;
  stripe_price_id_live: string | null;
  clases: { id: string; titulo: string }[];
  compras: number;
  /**
   * Lo que dice Stripe de cada identificador, YA RESUELTO en el servidor.
   *
   * ⚠️ Viaja como objeto plano `{tono, texto}` y no como funcion: por la
   *    frontera servidor->cliente no cruzan funciones, y eso ya reventó una vez
   *    en produccion con los iconos de lucide (trampa 6).
   */
  /** Que cobra Stripe hoy por este pack, del modo activo (estadoDelCobro). */
  cobro: { tono: "ok" | "aviso" | "gris"; texto: string };
  /** null = lo compra cualquiera (por defecto). Lista = solo esos planes. */
  planesQuePuedenComprar: string[] | null;
  /** Falta 20261009_4_packs_por_plan.sql: el control se muestra apagado. */
  faltaMigracionPlanes: boolean;
  /** La oferta cargada (vigente o vencida), con el fin en hora de Madrid para el campo. */
  oferta: { precioCentimos: number; hastaLocal: string; vigente: boolean } | null;
  /** Falta 20261026_3_ofertas_de_packs.sql. */
  faltaMigracionOferta: boolean;
};

/**
 * Oferta por tiempo limitado ("flash sale"). Va FUERA del <form> de datos
 * (un form dentro de otro lo descarta el parser), igual que las clases.
 */
function OfertaDelPack({ pack }: { pack: PackAdmin }) {
  const o = pack.oferta;
  return (
    <section id="oferta" className="adr-caja" style={{ marginTop: 24, scrollMarginTop: 16 }}>
      <p style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 16, fontWeight: 900, color: "#3B2A2C", margin: "0 0 6px" }}>
        <span aria-hidden="true" style={{ width: 36, height: 36, borderRadius: 12, display: "grid", placeItems: "center", background: "#FFE2E2", color: "#E64F55" }}>
          <Zap size={17} strokeWidth={2.2} />
        </span>
        Oferta por tiempo limitado
        {o?.vigente && <span style={{ marginLeft: "auto", fontSize: 12, fontWeight: 900, color: "#fff", background: "#E64F55", padding: "4px 11px", borderRadius: 99 }}>En oferta</span>}
        {o && !o.vigente && <span style={{ marginLeft: "auto", fontSize: 12, fontWeight: 800, color: "#8A6F68", background: "#fff", padding: "4px 11px", borderRadius: 99 }}>Terminó</span>}
      </p>
      <p style={{ margin: "0 0 14px", fontSize: 13, lineHeight: 1.55, color: "#8A6F68" }}>
        Un precio más bajo hasta una fecha. Se ve tachado con una cuenta regresiva en la portada, la tienda y Mi plan, y al pagar se cobra el precio de oferta. Cuando llega la fecha, vuelve solo al precio normal.
      </p>
      {pack.faltaMigracionOferta ? (
        <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: "#B03A3E" }}>Para cargar ofertas falta correr la migración 20261026_3_ofertas_de_packs.sql.</p>
      ) : (
        <form action={guardarOfertaDePackAction} style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "flex-end" }}>
          <input type="hidden" name="packId" value={pack.id} />
          <label style={{ display: "flex", flexDirection: "column", gap: 6, flex: "1 1 120px" }}>
            <Lbl>Precio de oferta ({pack.currency.toUpperCase()})</Lbl>
            <input style={inp} name="ofertaPrecio" required inputMode="decimal" pattern={PATRON_PRECIO}
              defaultValue={o ? (o.precioCentimos / 100).toFixed(o.precioCentimos % 100 === 0 ? 0 : 2).replace(".", ",") : ""} placeholder="9,90" />
          </label>
          {/* <div> y no <label>: adentro hay botones (calendario y hora). */}
          <div style={{ display: "flex", flexDirection: "column", gap: 6, flex: "1 1 240px" }}>
            <Lbl>Termina el (hora de España)</Lbl>
            <CampoFechaHora name="ofertaHasta" required defaultValue={o?.hastaLocal ?? ""} />
          </div>
          <BotonEnviar pendingLabel="Guardando…" style={botonPrincipal}>
            <Zap size={15} strokeWidth={2.4} aria-hidden="true" /> {o ? "Guardar oferta" : "Poner en oferta"}
          </BotonEnviar>
          {o && (
            <BotonEnviar pendingLabel="Quitando…" formAction={quitarOfertaDePackAction} style={botonBorrar}>
              <X size={15} strokeWidth={2.4} aria-hidden="true" /> Quitar oferta
            </BotonEnviar>
          )}
        </form>
      )}
    </section>
  );
}

export type ClaseElegible = { id: string; titulo: string };

/** Numero positivo con hasta dos decimales, con punto o coma. */
const PATRON_PRECIO = "\\d+([.,]\\d{1,2})?";

const inp = campoSuave;

function Lbl({ children }: { children: React.ReactNode }) {
  return <span style={etiquetaSuave}>{children}</span>;
}
function F({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label style={{ display: "flex", flexDirection: "column" }}>
      <Lbl>{label}</Lbl>
      {children}
    </label>
  );
}

/** El aviso de Stripe debajo de un identificador. */
function Aviso({ tono, texto }: { tono: "ok" | "aviso" | "gris"; texto: string }) {
  const c =
    tono === "ok" ? { fg: "#3F7A45", bg: "#FFF4E8", bd: "#CFE3C9" }
    : tono === "aviso" ? { fg: "#8A4A2E", bg: "#FFF4E8", bd: "#FFE2D3" }
    : { fg: "#8A6F68", bg: "#FFFAF6", bd: "#F3E3DC" };
  return (
    <p style={{
      marginTop: 8, fontSize: 12.5, lineHeight: 1.45, fontWeight: 700,
      color: c.fg, background: c.bg, border: `1px solid ${c.bd}`,
      borderRadius: 14, padding: "8px 12px",
    }}>{texto}</p>
  );
}

/**
 * "Quien lo puede comprar": Todas (por defecto) o solo algunos planes.
 *
 * Mismo estilo de fichas que el selector de planes de las clases
 * (SelectorMultiple), pero SIN el aviso de "un plan mas caro quedo afuera":
 * un pack solo para Corps (por ejemplo, de bienvenida) es un caso normal.
 *
 * Viaja como `quienCompra` = todas | planes, y un `planesCompra` por plan
 * tildado. Lo interpreta leerPlanesDeCompra (packs-reglas.ts). Quien lo
 * IMPONE es el checkout (crearCheckoutDePack), no esta pantalla.
 */
function QuienLoCompra({ pack }: { pack: PackAdmin }) {
  const [modo, setModo] = useState<"todas" | "planes">(pack.planesQuePuedenComprar ? "planes" : "todas");
  const sinMigracion = pack.faltaMigracionPlanes;

  const opcion = (valor: "todas" | "planes", titulo: string, texto: string) => {
    const on = modo === valor;
    return (
      <label style={{
        flex: "1 1 200px", display: "flex", gap: 10, alignItems: "flex-start", cursor: sinMigracion ? "default" : "pointer",
        padding: "12px 14px", borderRadius: 18, background: on ? "#FFEDE8" : "#fff",
        border: `1.5px solid ${on ? "var(--pink)" : "#F3E3DC"}`, opacity: sinMigracion ? 0.6 : 1,
      }}>
        <input type="radio" name="quienCompra" value={valor} checked={on} disabled={sinMigracion}
          onChange={() => setModo(valor)} style={{ marginTop: 3, accentColor: "#E64F55" }} />
        <span>
          <span style={{ display: "block", fontSize: 14, fontWeight: 800, color: "#3B2A2C" }}>{titulo}</span>
          <span style={{ display: "block", fontSize: 12.5, lineHeight: 1.45, color: "#8A6F68" }}>{texto}</span>
        </span>
      </label>
    );
  };

  return (
    <div className="adr-caja">
      <p style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 16, fontWeight: 900, color: "#3B2A2C", margin: "0 0 6px" }}>
        <span aria-hidden="true" style={{ width: 36, height: 36, borderRadius: 12, display: "grid", placeItems: "center", background: "#FFE2D3", color: "#C25E3A" }}>
          <Users size={17} strokeWidth={2} />
        </span>
        Quién lo puede comprar
      </p>
      <p style={{ fontSize: 13, color: "#8A6F68", lineHeight: 1.55, marginBottom: 12 }}>
        Por defecto lo compra cualquiera, tenga plan o no. Si lo armaste para un
        plan en particular, elegilo acá: las demás lo ven con candado y no lo pueden pagar.
      </p>

      {sinMigracion && (
        <p style={{
          marginBottom: 12, fontSize: 12.5, lineHeight: 1.5, fontWeight: 700, color: "#8A4A2E",
          background: "#FFF4E8", border: "1px solid #FFE2D3", borderRadius: 14, padding: "8px 12px",
        }}>
          Falta correr la migración 20261009_4_packs_por_plan.sql. Hasta entonces, todos los packs se venden a todas.
        </p>
      )}

      <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
        {opcion("todas", "Todas", "Cualquier alumna, también sin plan.")}
        {opcion("planes", "Solo algunos planes", "Solo quien tiene hoy uno de los planes que elijas.")}
      </div>

      {modo === "planes" && !sinMigracion && (
        <div style={{ marginTop: 12 }}>
          <SelectorMultiple
            name="planesCompra"
            opciones={PLANES}
            inicial={pack.planesQuePuedenComprar ?? []}
            requerido
            mensajeRequerido="Elegí al menos un plan, o dejá el pack para todas."
          />
        </div>
      )}
    </div>
  );
}

/** Cierra el panel cuando el guardado termino bien. TIENE que estar dentro del <form>. */
function CerrarAlGuardar({ onExito }: { onExito: () => void }) {
  const { pending } = useFormStatus();
  const enviando = useRef(false);
  useEffect(() => {
    if (enviando.current && !pending) onExito();
    enviando.current = pending;
  }, [pending, onExito]);
  return null;
}

/**
 * Las clases del pack.
 *
 * ⚠️ VA FUERA del <form> de datos. Un <form> dentro de otro lo descarta el
 *    parser de HTML, y en admin-live-drawer eso ya hizo que ELIMINAR llamara a
 *    la accion de guardar.
 */
function ClasesDelPack({ pack, elegibles }: { pack: PackAdmin; elegibles: ClaseElegible[] }) {
  const refrescar = useRefrescar();
  // Lo que ya confirmo el servidor y la pantalla todavia no trajo.
  const [puestas, setPuestas] = useState<ClaseElegible[]>([]);
  const [sacadas, setSacadas] = useState<string[]>([]);
  const [fallo, setFallo] = useState<string | null>(null);
  const firma = pack.clases.map((c) => c.id).join();
  useEffect(() => { setPuestas([]); setSacadas([]); }, [firma]);

  const clases = [...pack.clases, ...puestas.filter((c) => !pack.clases.some((x) => x.id === c.id))].filter((c) => !sacadas.includes(c.id));
  const yaEstan = new Set(clases.map((c) => c.id));
  const disponibles = elegibles.filter((c) => !yaEstan.has(c.id));

  async function mandar(accion: typeof addVideoToPackAction, fd: FormData, alSalirBien: () => void) {
    setFallo(null);
    try {
      const r = await accion(fd);
      if (!r.ok) return setFallo(r.mensaje ?? "No se pudo guardar.");
      alSalirBien();
      refrescar();
    } catch {
      setFallo("No se pudo guardar. Fijate la conexión y probá de nuevo.");
    }
  }
  const agregar = (fd: FormData) => mandar(addVideoToPackAction, fd, () => {
    const c = elegibles.find((x) => x.id === fd.get("videoId"));
    if (!c) return;
    setPuestas((l) => [...l, c]);
    setSacadas((l) => l.filter((id) => id !== c.id));
  });
  const quitar = (fd: FormData) => mandar(removeVideoFromPackAction, fd, () => {
    const id = String(fd.get("videoId"));
    setSacadas((l) => [...l, id]);
    setPuestas((l) => l.filter((c) => c.id !== id));
  });

  return (
    <section className="adr-caja" style={{ marginTop: 24 }}>
      <p style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 16, fontWeight: 900, color: "#3B2A2C", margin: "0 0 6px" }}>
        <span aria-hidden="true" style={{ width: 36, height: 36, borderRadius: 12, display: "grid", placeItems: "center", background: "#FFE2D3", color: "#C25E3A" }}>
          <PlayCircle size={17} strokeWidth={2} />
        </span>
        Clases del pack
        <span style={{ marginLeft: "auto", fontSize: 12.5, fontWeight: 800, color: "#8A6F68", background: "#fff", padding: "4px 11px", borderRadius: 99 }}>
          {clases.length}
        </span>
      </p>
      <p style={{ fontSize: 13, color: "#8A6F68", lineHeight: 1.55, marginBottom: 14 }}>
        Quien compre este pack va a poder ver estas clases para siempre, tenga el
        plan que tenga.
      </p>

      {disponibles.length > 0 && (
        <form action={agregar} style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "flex-end", marginBottom: 14 }}>
          <input type="hidden" name="packId" value={pack.id} />
          {/* Sin <F>: si es un <label>, tocar una opcion de la lista vuelve a
              activar el campo de adentro y la lista no se cierra. */}
          <div style={{ flex: "1 1 220px", minWidth: 0 }}>
            <span style={{ ...etiquetaSuave, display: "block", marginBottom: 6 }}>Agregar una clase</span>
            <ElegirConBuscador
              key={clases.length}
              name="videoId"
              required
              etiqueta="Agregar una clase"
              placeholder="Escribí para buscar una clase…"
              opciones={disponibles.map((c) => ({ value: c.id, label: c.titulo }))}
            />
          </div>
          <BotonEnviar pendingLabel="Agregando…" style={{ ...botonPrincipal, height: 46, padding: "0 20px" }}>
            <Plus size={15} strokeWidth={2.4} aria-hidden="true" /> Agregar
          </BotonEnviar>
        </form>
      )}

      {fallo && <p role="alert" style={{ margin: "0 0 12px", fontSize: 13, fontWeight: 700, color: "#8A2E32" }}>{fallo}</p>}

      {clases.length === 0 ? (
        <p style={{ fontSize: 13, color: "#8A6F68" }}>
          Todavía no tiene ninguna clase. Sin al menos una, no se puede publicar.
        </p>
      ) : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 }}>
          {clases.map((c) => (
            <li key={c.id} style={{
              display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10,
              background: "#fff", border: "1px solid #F3E3DC", borderRadius: 18, padding: "8px 8px 8px 14px",
            }}>
              <span style={{ fontSize: 13.5, fontWeight: 700, color: "#3B2A2C", minWidth: 0 }}>{c.titulo}</span>
              <form action={quitar}>
                <input type="hidden" name="packId" value={pack.id} />
                <input type="hidden" name="videoId" value={c.id} />
                <BotonEnviar pendingLabel="…" style={{
                  display: "inline-flex", alignItems: "center", gap: 5,
                  background: "#fff", color: "var(--pink-deep)", border: "1.5px solid var(--pink-line)",
                  borderRadius: 99, padding: "6px 12px", fontSize: 12.5, fontWeight: 800,
                  fontFamily: "inherit", cursor: "pointer", whiteSpace: "nowrap",
                }}><X size={13} strokeWidth={2.4} aria-hidden="true" /> Quitar</BotonEnviar>
              </form>
            </li>
          ))}
        </ul>
      )}

      {pack.compras > 0 && (
        <p style={{
          display: "flex", gap: 8, alignItems: "flex-start",
          marginTop: 12, fontSize: 13, lineHeight: 1.5, fontWeight: 700,
          color: "#8A4A2E", background: "#FFF4E8", border: "1px solid #FFE2D3",
          borderRadius: 16, padding: "10px 13px",
        }}>
          <AlertTriangle size={15} strokeWidth={2.2} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2, color: "#C25E3A" }} />
          <span>{pack.compras === 1 ? "Una alumna ya compró" : `${pack.compras} alumnas ya compraron`} este
          pack. Si quitás una clase, también deja de verla quien ya lo pagó.</span>
        </p>
      )}
    </section>
  );
}

export function EditarPack({ pack, elegibles }: { pack: PackAdmin; elegibles: ClaseElegible[] }) {
  const [abierto, setAbierto] = useState(false);

  return (
    <>
      <button type="button" id={`editar-${pack.id}`} onClick={() => setAbierto(true)} className="ad-editar">
        <Pencil size={14} strokeWidth={2} aria-hidden="true" /> Editar y clases
      </button>

      <AdminDrawer
        abierto={abierto}
        titulo={pack.name_i18n?.es ?? pack.slug}
        onCerrar={() => setAbierto(false)}
      >
        <form action={updatePackAction} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <CerrarAlGuardar onExito={() => setAbierto(false)} />
          <input type="hidden" name="id" value={pack.id} />

          <F label="Nombre">
            <input style={inp} name="nombreEs" required defaultValue={pack.name_i18n?.es ?? ""} />
          </F>

          <F label="Descripción">
            <textarea style={{ ...inp, minHeight: 72, resize: "vertical" }} name="descripcionEs"
              defaultValue={pack.description_i18n?.es ?? ""}
              placeholder="Qué incluye y para quién es…" />
          </F>

          {/* ── Precio y cobro ─────────────────────────────────────────
              Antes esto era solo lectura y mandaba a /admin/precios. Crear el
              pack en un lado y cargarle el identificador en otro era un ida y
              vuelta sin motivo: se carga donde se crea. En /admin/precios
              siguen viendose todos juntos para revisar de un vistazo, y las dos
              pantallas guardan con el MISMO interprete. */}
          <div className="adr-caja">
            <p style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 16, fontWeight: 900, color: "#3B2A2C", margin: "0 0 6px" }}>
              <span aria-hidden="true" style={{ width: 36, height: 36, borderRadius: 12, display: "grid", placeItems: "center", background: "#FFF2EE", color: "#B03A3E" }}>
                <CreditCard size={17} strokeWidth={2} />
              </span>
              Precio y cobro
            </p>
            <p style={{ fontSize: 13, color: "#8A6F68", lineHeight: 1.55, marginBottom: 14 }}>
              Escribí el precio y guardá: Stripe se actualiza solo.
            </p>

            <div style={{ maxWidth: 240 }}>
              <F label={`Precio (${pack.currency.toUpperCase()})`}>
                {/* pattern: solo un numero positivo con hasta dos decimales, con
                    punto o coma. "abc" o "-5" no llegan a la accion. Se queda
                    como texto (no type=number) porque se escribe "24,90". */}
                <input style={inp} name="precio" required inputMode="decimal"
                  pattern={PATRON_PRECIO} title="Un importe como 24,90 (sin signo menos)"
                  defaultValue={(pack.price_cents / 100).toString()} />
              </F>
              <Aviso {...pack.cobro} />
            </div>

            {/* La oferta es OTRO formulario (va abajo, despues de Guardar):
                sin este enlace nadie la encontraba buscando "precio". */}
            <a href="#oferta" style={{ display: "inline-flex", alignItems: "center", gap: 6, marginTop: 4, fontSize: 13, fontWeight: 800, color: "#B03A3E" }}>
              <Zap size={14} strokeWidth={2.4} aria-hidden="true" /> ¿Lo querés poner en oferta unos días? Bajá a «Oferta por tiempo limitado»
            </a>
          </div>

          <QuienLoCompra pack={pack} />

          <BloqueAvanzado titulo="Traducción al inglés" cantidad={2}>
            <F label="Nombre en inglés">
              <input style={inp} name="nombreEn" defaultValue={pack.name_i18n?.en ?? ""} />
            </F>
            <F label="Descripción en inglés">
              <textarea style={{ ...inp, minHeight: 72, resize: "vertical" }} name="descripcionEn"
                defaultValue={pack.description_i18n?.en ?? ""} />
            </F>
          </BloqueAvanzado>

          <BloqueAvanzado titulo="Portada y orden" cantidad={2}>
            <SubirPortadaClase
              name="portada"
              defaultValue={pack.cover_image_url ?? ""}
              ayudaVacio="Elegí una foto horizontal. Es la que se ve en la tarjeta del pack. Después tocá «Guardar cambios»."
              ayudaLista="Es la que se ve en la tarjeta del pack. Tocá «Guardar cambios» para dejarla puesta."
            />
            <F label="Orden en la portada">
              <input style={inp} name="orden" type="number" defaultValue={pack.display_order} />
            </F>
          </BloqueAvanzado>

          <div className="adr-acciones" style={{ paddingTop: 6 }}>
            <button type="submit" style={botonPrincipal}>
              <Check size={16} strokeWidth={2.4} aria-hidden="true" /> Guardar cambios
            </button>

            {/* Sin compras se puede borrar; con compras la accion lo frena con un
                mensaje legible antes de que Postgres devuelva un error de clave
                foranea en crudo. */}
            <BotonEnviar pendingLabel="Borrando…" confirmar="¿Borrar este pack? No se puede deshacer." formAction={deletePackAction} style={{ ...botonBorrar, marginLeft: "auto" }}>
              <Trash2 size={15} strokeWidth={2} aria-hidden="true" /> Eliminar
            </BotonEnviar>
          </div>
        </form>

        <OfertaDelPack pack={pack} />
        <ClasesDelPack pack={pack} elegibles={elegibles} />
      </AdminDrawer>
    </>
  );
}
