import { Copy, ExternalLink, Eye, EyeOff, PanelsTopLeft, Pencil, Plus, Trash2 } from "lucide-react";
import { AdminAviso, AdminBoton, AdminCabecera, AdminNueva, AdminVacio } from "@/components/admin-ui";
import { BotonAccion } from "@/components/boton-accion";
import { BotonEnviar } from "@/components/boton-enviar";
import { ElegirConBuscador } from "@/components/elegir-con-buscador";
import { ElegirDiseno } from "@/components/oferta/elegir-diseno";
import { requireAdmin } from "@/src/features/auth/guards";
import { borrarPaginaAction, crearPaginaAction, duplicarPaginaAction, publicarPaginaAction } from "@/src/features/admin/paginas-oferta-actions";
import { FALTA_MIGRACION_PAGINAS, leerPaginasDelPanel } from "@/src/features/ofertas/paginas";
import { opcionesDeProducto } from "@/src/features/ofertas/productos";
import { DISENOS, coloresDe } from "@/src/features/ofertas/reglas";

export const dynamic = "force-dynamic";

/** Paginas de venta propias, en bruneladance.com/<nombre> (pedido 2026-12-19). */
export default async function AdminOfertasPage({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const sp = (await searchParams) ?? {};
  const [{ paginas, falta, error }, opciones] = await Promise.all([leerPaginasDelPanel(), opcionesDeProducto()]);
  const nombreDe = new Map(opciones.map((o) => [o.value, o.label]));

  return (
    <main className="ao">
      <style>{CSS}</style>
      <AdminCabecera
        eyebrow="Contenido"
        titulo="Páginas de oferta"
        lede="Una página propia para cada cosa que quieras vender: elegís el diseño, los colores, las fotos y los textos, y compartís el enlace."
        acciones={!falta && <AdminBoton href="/admin/ofertas?nueva=1#nueva" lleno><Plus size={16} strokeWidth={2.2} aria-hidden="true" /> Nueva página</AdminBoton>}
      />
      <AdminAviso mensaje={typeof sp.success === "string" ? sp.success : null} tono="ok" />
      <AdminAviso mensaje={typeof sp.error === "string" ? sp.error : null} tono="error" />
      <AdminAviso mensaje={falta ? FALTA_MIGRACION_PAGINAS : error ? "No se pudieron leer las páginas. Recargá en un momento." : null} tono="error" />

      {!falta && (
        <AdminNueva abierto={sp.nueva === "1" || (!paginas.length && !error)} titulo="Crear una página" sub="Nace sin publicar y ya escrita: después cambiás lo que quieras.">
          <form action={crearPaginaAction} className="ao-form">
            <div className="ao-dos">
              <div className="ao-campo"><span>Qué vas a ofrecer</span>
                <ElegirConBuscador name="producto" required etiqueta="Qué vas a ofrecer" placeholder="Un pack, un plan, una clase…" opciones={opciones} queEs={{ singular: "nada", plural: "resultados" }} /></div>
              <label className="ao-campo"><span>Nombre de la página</span>
                <input name="nombre" required minLength={3} maxLength={120} placeholder="Oferta de enero" />
                <small>También es la dirección: «Oferta de enero» queda bruneladance.com/oferta-de-enero. Se puede cambiar.</small></label>
            </div>
            <div className="ao-campo"><span>Diseño</span><ElegirDiseno name="diseno" /></div>
            <BotonEnviar className="ad-btn ad-btn--lleno" pendingLabel="Creando…"><Plus size={16} strokeWidth={2.2} aria-hidden="true" /> Crear y editar</BotonEnviar>
          </form>
        </AdminNueva>
      )}

      {paginas.length === 0 ? !falta && !error && <AdminVacio titulo="Todavía no tenés ninguna página."><p>Creá la primera con el formulario de arriba.</p></AdminVacio> : (
        <ul className="ao-lista">
          {paginas.map((p) => {
            const col = coloresDe(p.contenido);
            return (
              <li key={p.id}>
                <a href={`/admin/ofertas/${p.id}`} className="ao-foto" style={{ background: col.fondo }} aria-label={`Editar ${p.nombre}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {p.contenido.foto ? <img src={p.contenido.foto} alt="" /> : <PanelsTopLeft size={30} strokeWidth={1.6} color={col.acento} aria-hidden="true" />}
                </a>
                <div className="ao-datos">
                  <h2>{p.nombre}</h2>
                  <p><span className={"ao-punto" + (p.publicada ? " es-pub" : "")} aria-hidden="true" />{p.publicada ? "Publicada" : "Borrador"} · bruneladance.com/{p.slug}</p>
                  <p>{nombreDe.get(`${p.tipo}:${p.ref}`) ?? "Lo que ofrecía ya no está a la venta"} · Diseño {DISENOS.find((d) => d.slug === p.contenido.diseno)?.nombre}</p>
                  <div className="ao-acciones">
                    <AdminBoton href={`/admin/ofertas/${p.id}`} lleno><Pencil size={14} strokeWidth={2.2} aria-hidden="true" /> Editar</AdminBoton>
                    {p.publicada && <a className="ad-btn" href={`/${p.slug}`} target="_blank" rel="noopener"><ExternalLink size={14} strokeWidth={2.2} aria-hidden="true" /> Abrir</a>}
                    <BotonAccion accion={publicarPaginaAction} datos={{ id: p.id, publicar: p.publicada ? "0" : "1" }} className="ad-btn" pendingLabel="Un momento…">
                      {p.publicada ? <><EyeOff size={14} strokeWidth={2.2} aria-hidden="true" /> Despublicar</> : <><Eye size={14} strokeWidth={2.2} aria-hidden="true" /> Publicar</>}
                    </BotonAccion>
                    <form action={duplicarPaginaAction}><input type="hidden" name="id" value={p.id} /><BotonEnviar className="ad-btn" pendingLabel="Copiando…"><Copy size={14} strokeWidth={2.2} aria-hidden="true" /> Duplicar</BotonEnviar></form>
                    <form action={borrarPaginaAction}><input type="hidden" name="id" value={p.id} /><BotonEnviar className="ad-btn" pendingLabel="Borrando…" confirmar={`¿Borrar la página "${p.nombre}"? El enlace deja de funcionar y no se puede deshacer.`}><Trash2 size={14} strokeWidth={2.2} aria-hidden="true" /> Borrar</BotonEnviar></form>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}

const CSS = `
.ao { display: flex; flex-direction: column; gap: 14px; }
.ao-form { display: flex; flex-direction: column; align-items: flex-start; gap: 24px; padding-top: 18px; }
.ao-form > * { max-width: 100%; }
.ao-form > div { width: 100%; }
.ao-dos { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr)); gap: 18px; }
.ao-campo { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.ao-campo > span { font-size: 13px; font-weight: 800; color: var(--ink); }
.ao-campo > small { font-size: 12.5px; line-height: 1.5; color: var(--muted); }
.ao-campo > input { min-height: 48px; padding: 10px 14px; border-radius: 14px; border: 1.5px solid var(--linea-fuerte); background: #fff; font: inherit; font-size: 14.5px; }
.ao-campo > input:focus { outline: none; border-color: var(--pink); box-shadow: 0 0 0 4px rgba(230,79,85,.1); }
.ao-lista { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 14px; }
.ao-lista > li { display: flex; gap: 20px; padding: 14px; border-radius: 28px; background: #fff; border: 1px solid var(--linea); box-shadow: var(--sombra); }
.ao-foto { flex: 0 0 132px; min-height: 160px; display: grid; place-items: center; border-radius: 18px; overflow: hidden; }
.ao-foto img { width: 100%; height: 100%; object-fit: cover; }
.ao-datos { flex: 1; min-width: 0; padding: 6px 0; }
.ao-datos h2 { font-size: 21px; font-weight: 900; line-height: 1.2; color: var(--ink); }
.ao-datos p { margin-top: 5px; font-size: 13.5px; color: var(--muted); overflow-wrap: anywhere; }
.ao-punto { display: inline-block; width: 8px; height: 8px; margin-right: 7px; border-radius: 50%; background: #D9A27F; }
.ao-punto.es-pub { background: #4E9A5B; }
.ao-acciones { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 16px; }
.ao-acciones form { display: contents; }
@media (max-width: 620px) { .ao-lista > li { flex-direction: column; } .ao-foto { flex-basis: 170px; width: 100%; } }
`;
