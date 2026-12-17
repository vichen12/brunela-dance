import { Eye, EyeOff, ListChecks, Package, PlayCircle } from "lucide-react";
import { AdminAviso, AdminBoton, AdminCabecera } from "@/components/admin-ui";
import { BotonEnviar } from "@/components/boton-enviar";
import { SelectorMultiple } from "@/components/selector-multiple";
import { requireAdmin } from "@/src/features/auth/guards";
import { createSupabaseAdminClient } from "@/src/lib/supabase/admin";
import { alternarNovedadAction, guardarNovedadesAction } from "@/src/features/admin/novedades-actions";
import { getCandidatasNovedades } from "@/src/features/studio/novedades";
import {
  CLAVE_NOVEDADES, MAXIMO_NOVEDADES, TIPOS_EN_NOVEDADES, normalizarNovedades, ordenarNovedades,
} from "@/src/features/studio/novedades-reglas";

export const dynamic = "force-dynamic";

const ETIQUETA = { clase: "Clase", plan: "Plan de trabajo", pack: "Pack", anuncio: "Anuncio" } as const;

/** Que se muestra en "Novedades", en el inicio de la alumna (pedido 2026-12-17). */
export default async function AdminNovedadesPage({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const sp = (await searchParams) ?? {};

  // Sin cache: recien guardado, tiene que verse.
  const { data } = await createSupabaseAdminClient().from("site_settings").select("value").eq("setting_key", CLAVE_NOVEDADES).maybeSingle<{ value: unknown }>();
  const ajuste = normalizarNovedades(data?.value);

  const ahora = Date.now();
  const desde = ahora - ajuste.dias * 86_400_000;
  const candidatas = await getCandidatasNovedades([]);
  const visibles = new Set(ordenarNovedades(candidatas, ahora, ajuste).map((n) => n.clave));
  const recientes = candidatas
    .filter((n) => Date.parse(n.fecha) >= desde && (ajuste.tipos as string[]).includes(n.tipo))
    .sort((a, b) => Date.parse(b.fecha) - Date.parse(a.fecha));
  const fecha = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", timeZone: "Europe/Madrid" });

  return (
    <main className="anv">
      <style>{CSS}</style>
      <AdminCabecera
        eyebrow="Contenido"
        titulo="Novedades"
        lede="Lo nuevo que ven las alumnas al entrar. Se arma solo con lo que publicás; acá decidís cuánto dura y qué no mostrar."
        acciones={<AdminBoton href="/dashboard"><Eye size={15} strokeWidth={2} aria-hidden="true" /> Ver como alumna</AdminBoton>}
      />
      <AdminAviso mensaje={typeof sp.success === "string" ? sp.success : null} tono="ok" />
      <AdminAviso mensaje={typeof sp.error === "string" ? sp.error : null} tono="error" />

      <form action={guardarNovedadesAction} className="anv-caja">
        <label className="pf-switch">
          <input type="checkbox" role="switch" name="activo" defaultChecked={ajuste.activo} />
          <span className="pf-switch-pista" aria-hidden="true"><span /></span>
          <span className="pf-switch-txt">Mostrar Novedades <small>si lo apagás, la sección no aparece</small></span>
        </label>
        <div className="anv-dos">
          <label className="anv-campo">
            <span>Título de la sección</span>
            <input name="titulo" maxLength={40} defaultValue={ajuste.titulo} placeholder="Novedades" />
          </label>
          <label className="anv-campo">
            <span>Cuántos días es novedad</span>
            <input name="dias" type="number" min={1} max={180} required defaultValue={ajuste.dias} />
          </label>
        </div>
        <div className="anv-campo">
          <span>Qué se muestra</span>
          <SelectorMultiple name="tipos" opciones={TIPOS_EN_NOVEDADES} inicial={ajuste.tipos} requerido mensajeRequerido="Elegí al menos una cosa, o apagá la sección." />
        </div>
        <BotonEnviar className="ad-btn ad-btn--lleno" pendingLabel="Guardando…">Guardar</BotonEnviar>
      </form>

      <h2 className="anv-h2">Lo de los últimos {ajuste.dias} días <span>{recientes.length}</span></h2>
      <p className="anv-txt">A la alumna se le muestran hasta {MAXIMO_NOVEDADES}, lo más nuevo primero. Ocultar algo acá no lo borra ni lo despublica.</p>
      {recientes.length === 0 ? (
        <p className="anv-vacio">No hay nada publicado en ese tiempo, así que la sección no aparece.</p>
      ) : (
        <ul className="anv-lista">
          {recientes.map((n) => {
            const oculta = ajuste.ocultas.includes(n.clave);
            return (
              <li key={n.clave} className={"anv-fila" + (oculta ? " es-oculta" : "")}>
                <span className="anv-img" aria-hidden="true">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {n.imagen ? <img src={n.imagen} alt="" /> : n.tipo === "pack" ? <Package size={20} /> : n.tipo === "plan" ? <ListChecks size={20} /> : <PlayCircle size={20} />}
                </span>
                <span className="anv-datos">
                  <strong>{n.titulo}</strong>
                  <small>{ETIQUETA[n.tipo]} · {fecha.format(new Date(n.fecha))} · {oculta ? "Oculta" : !ajuste.activo ? "La sección está apagada" : visibles.has(n.clave) ? "Se está mostrando" : "Queda afuera: hay otras más nuevas"}</small>
                </span>
                <form action={alternarNovedadAction}>
                  <input type="hidden" name="clave" value={n.clave} />
                  <input type="hidden" name="ocultar" value={oculta ? "0" : "1"} />
                  <BotonEnviar className="ad-btn" pendingLabel="…">
                    {oculta ? <><Eye size={14} strokeWidth={2.2} aria-hidden="true" /> Mostrar</> : <><EyeOff size={14} strokeWidth={2.2} aria-hidden="true" /> Ocultar</>}
                  </BotonEnviar>
                </form>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}

const CSS = `
.anv { display: flex; flex-direction: column; gap: 12px; }
.anv-caja { display: flex; flex-direction: column; align-items: flex-start; gap: 18px; padding: 22px; border-radius: var(--radio); background: #fff; border: 1px solid var(--linea); box-shadow: var(--sombra); }
.anv-dos { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 14px; width: 100%; max-width: 620px; }
.anv-campo { display: flex; flex-direction: column; gap: 7px; min-width: 0; }
.anv-campo > span { font-size: 12.5px; font-weight: 800; color: var(--ink); }
.anv-campo > input { min-height: 46px; padding: 10px 14px; border-radius: 14px; border: 1.5px solid var(--linea-fuerte); background: #fff; font: inherit; font-size: 14px; }
.anv-campo > input:focus { outline: none; border-color: var(--pink); box-shadow: 0 0 0 4px rgba(230,79,85,.1); }
.anv-h2 { margin-top: 14px; font-size: 19px; font-weight: 900; color: var(--ink); }
.anv-h2 span { margin-left: 6px; padding: 2px 10px; border-radius: 99px; background: var(--rubor); color: var(--pink-deep); font-size: 13px; }
.anv-txt { font-size: 13.5px; color: var(--muted); }
.anv-vacio { padding: 22px; border-radius: 22px; border: 1.5px dashed var(--linea-fuerte); background: var(--crema); color: var(--muted); text-align: center; }
.anv-lista { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.anv-fila { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; padding: 12px 16px; border-radius: 20px; background: #fff; border: 1px solid var(--linea); }
.anv-fila.es-oculta { background: var(--crema); }
.anv-fila.es-oculta .anv-img, .anv-fila.es-oculta strong { opacity: .55; }
.anv-img { width: 76px; height: 48px; flex-shrink: 0; border-radius: 14px; overflow: hidden; display: grid; place-items: center; background: var(--rubor); color: var(--pink-deep); }
.anv-img img { width: 100%; height: 100%; object-fit: cover; }
.anv-datos { flex: 1 1 220px; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.anv-datos strong { font-size: 14.5px; font-weight: 800; color: var(--ink); }
.anv-datos small { font-size: 12.5px; color: var(--muted); }
`;
