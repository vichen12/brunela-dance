import Link from "next/link";
import { AlertTriangle, CreditCard, Euro, Home, ListChecks, Mail, PlayCircle, Plus, Rocket, Sparkles, ShoppingBag, Star, Zap } from "lucide-react";
import { AbrirFicha } from "@/components/abrir-ficha";
import { AdminAviso, AdminBoton, AdminCabecera, AdminCifras, AdminGuia, AdminNueva } from "@/components/admin-ui";
import { requireAdmin } from "@/src/features/auth/guards";
import { BotonAccion } from "@/components/boton-accion";
import { ponerPackEnNovedadesAction } from "@/src/features/admin/novedades-actions";
import { CLAVE_NOVEDADES, destacadaVigente, normalizarNovedades } from "@/src/features/studio/novedades-reglas";
import { leerAjuste } from "@/src/lib/settings";
import { BotonEnviar } from "@/components/boton-enviar";
import { createSupabaseServerClient } from "@/src/lib/supabase/server";
import { verificarPrecio, estadoDelCobro } from "@/src/lib/stripe/verificar-precio";
import { avisarLanzamientoDePackAction, createPackAction, togglePackAction } from "@/src/features/admin/packs-actions";
import { CopiarEnlacePack } from "@/components/copiar-enlace-pack";
import { medir } from "@/src/lib/medir";
import { EditarPack, type ClaseElegible, type PackAdmin } from "@/components/admin-pack-drawer";
import { esFaltaDeColumnaOferta, ofertaVigente } from "@/src/features/studio/ofertas";
import { isoAMadrid } from "@/src/features/studio/sesiones-privadas-reglas";
import { Paginacion, hrefConPagina } from "@/components/paginacion";
import { esFaltaDeColumnaPlanes, normalizarPlanesDeCompra, planesDeCompraEnTexto } from "@/src/features/studio/packs-reglas";

export const dynamic = "force-dynamic";
// Avisar un pack nuevo manda mails en after(): con margen para terminarlos.
export const maxDuration = 60;

/**
 * Packs de clases.
 *
 * Un pack se vende con pago UNICO y da acceso PERMANENTE a las clases que trae,
 * sin suscripcion. Es la unica cosa del sistema, junto con las invitaciones, que
 * da acceso sin mirar el plan.
 *
 * El precio esta en /admin/precios, con la comprobacion contra Stripe.
 */

/** Packs por pagina del listado. */
const POR_PAGINA_NORMAL = 10;

/** Un interruptor que es un formulario de una linea. */
function Toggle({ id, campo, valor, activo, inactivo, icono }: {
  id: string; campo: string; valor: boolean; activo: string; inactivo: string; icono?: React.ReactNode;
}) {
  return (
    <BotonAccion accion={togglePackAction} datos={{ id, campo, valor: String(!valor) }} pendingLabel="Guardando…" className={"pk-toggle" + (valor ? " es-on" : "")}>
      {icono}{valor ? activo : inactivo}
    </BotonAccion>
  );
}

type VideoFila = { id: string; title_i18n: Record<string, string>; slug: string };

/** "2026-10-30T23:59" (hora de Madrid) -> "30 oct, 23:59". */
function finDeOferta(hastaLocal: string) {
  const [f, h] = hastaLocal.split("T");
  const [, mes, dia] = f.split("-").map(Number);
  const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  return `${dia} ${MESES[mes - 1]}, ${h}`;
}

export default async function AdminPacksPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const params = (await searchParams) ?? {};
  const error = typeof params.error === "string" ? params.error : null;
  // Las acciones de oferta vuelven con ?success= (src/features/admin/ofertas-actions.ts).
  // Sin mostrarlo, el panel se cerraba sin ningun "listo" y la tarjeta seguia
  // con el precio normal: parecia que no se habia guardado.
  const success = typeof params.success === "string" ? params.success : null;

  const supabase = await createSupabaseServerClient();

  // Todo en paralelo: encadenarlas son cuatro viajes a Fráncfort en serie.
  const [{ data: packsData }, { data: relaciones }, { data: videosData }, { data: comprasData }, planesRes, ofertasRes, novedadesCrudo] =
    await Promise.all([
      supabase
        .from("packs")
        .select("id, slug, name_i18n, description_i18n, price_cents, currency, cover_image_url, display_order, is_published, show_on_landing, is_featured, stripe_price_id_test, stripe_price_id_live")
        .order("display_order"),
      supabase.from("pack_videos").select("pack_id, video_id, display_order"),
      supabase.from("videos").select("id, slug, title_i18n").eq("status", "published").order("published_at", { ascending: false }),
      supabase.from("pack_purchases").select("pack_id"),
      // "Quien lo puede comprar" (20261009_4). APARTE del select de packs: sin
      // la migracion la columna no existe (42703) y, metida arriba, dejaria la
      // pantalla sin ningun pack. Asi, sin ella, el control avisa y listo.
      supabase.from("packs").select("id, planes_que_pueden_comprar"),
      // La oferta, aparte y tolerante (20261026_3), por la misma razon.
      supabase.from("packs").select("id, price_cents, oferta_precio_cents, oferta_hasta"),
      leerAjuste<unknown>(CLAVE_NOVEDADES),
    ]);
  const novedades = normalizarNovedades(novedadesCrudo);
  const faltaMigracionOferta = !!ofertasRes.error && esFaltaDeColumnaOferta(ofertasRes.error);
  const ofertaDe = new Map(
    ((ofertasRes.data ?? []) as { id: string; price_cents: number; oferta_precio_cents: number | null; oferta_hasta: string | null }[])
      .filter((f) => f.oferta_precio_cents && f.oferta_hasta)
      .map((f) => {
        const m = isoAMadrid(f.oferta_hasta!);
        return [f.id, { precioCentimos: f.oferta_precio_cents!, hastaLocal: `${m.fecha}T${m.hora}`, vigente: !!ofertaVigente(f) }];
      })
  );

  const faltaMigracionPlanes = !!planesRes.error && esFaltaDeColumnaPlanes(planesRes.error);
  if (planesRes.error && !faltaMigracionPlanes) console.error("[admin/packs] planes que pueden comprar:", planesRes.error.message);
  const planesDe = new Map(
    ((planesRes.data ?? []) as { id: string; planes_que_pueden_comprar: string[] | null }[])
      .map((f) => [f.id, normalizarPlanesDeCompra(f.planes_que_pueden_comprar)])
  );

  const videos = (videosData ?? []) as VideoFila[];
  const tituloDe = new Map(videos.map((v) => [v.id, v.title_i18n?.es ?? v.slug]));

  const elegibles: ClaseElegible[] = videos.map((v) => ({
    id: v.id,
    titulo: v.title_i18n?.es ?? v.slug,
  }));

  const clasesPorPack = new Map<string, { id: string; titulo: string }[]>();
  for (const r of (relaciones ?? []) as { pack_id: string; video_id: string }[]) {
    // Una clase despublicada sigue en el pack pero ya no aparece en la lista de
    // videos. Se muestra igual, con el aviso, para que no desaparezca en
    // silencio de la pantalla de Brunela.
    const lista = clasesPorPack.get(r.pack_id) ?? [];
    lista.push({ id: r.video_id, titulo: tituloDe.get(r.video_id) ?? "(clase despublicada)" });
    clasesPorPack.set(r.pack_id, lista);
  }

  const comprasPorPack = ((comprasData ?? []) as { pack_id: string }[]).reduce<Record<string, number>>(
    (acc, c) => { acc[c.pack_id] = (acc[c.pack_id] ?? 0) + 1; return acc; },
    {}
  );

  // ⚠️ El Omit lista TODO lo que se agrega abajo. Si faltara uno, el `as` le
  //    afirmaria a tsc que el dato ya viene de la base y no habria error: el
  //    aviso quedaria en undefined y simplemente no se dibujaria nunca. Un cast
  //    de mas es una comprobacion de menos.
  type PackCrudo = Omit<PackAdmin, "clases" | "compras" | "cobro" | "planesQuePuedenComprar" | "faltaMigracionPlanes" | "oferta" | "faltaMigracionOferta">;

  // Los avisos se resuelven ACA, en el servidor, y bajan como objeto plano.
  // Todos en paralelo: en serie serian dos viajes a Stripe por cada pack.
  // El modo activo sale de la clave, igual que en el checkout.
  const modoEsLive = /^(?:sk|rk)_live_/.test((process.env.STRIPE_SECRET_KEY ?? "").trim());

  const packs: PackAdmin[] = await medir("packs: verificar precios en Stripe", () => Promise.all(
    ((packsData ?? []) as PackCrudo[]).map(async (p) => {
      // Solo el modo que cobra: el otro no le dice nada a Brunela.
      const idDelModo = modoEsLive ? p.stripe_price_id_live : p.stripe_price_id_test;
      const r = idDelModo ? await verificarPrecio(idDelModo, modoEsLive ? "live" : "test") : null;
      return {
        ...p,
        clases: clasesPorPack.get(p.id) ?? [],
        compras: comprasPorPack[p.id] ?? 0,
        cobro: estadoDelCobro(r, p.price_cents),
        planesQuePuedenComprar: planesDe.get(p.id) ?? null,
        faltaMigracionPlanes,
        oferta: ofertaDe.get(p.id) ?? null,
        faltaMigracionOferta,
      };
    })
  ));

  const abrirNueva = params.nueva === "1";
  // ?todos=1: se llega tocando una cifra, y se ve la lista entera sin paginas.
  const POR_PAGINA = params.todos === "1" ? 1000 : POR_PAGINA_NORMAL;
  const fVer = ["publicados", "portada", "vendidos"].includes(String(params.ver)) ? String(params.ver) : "";
  const modo = modoEsLive ? "producción" : "prueba";
  const publicados = packs.filter((p) => p.is_published).length;
  const enPortada = packs.filter((p) => p.show_on_landing).length;
  const vendidos = packs.reduce((a, p) => a + p.compras, 0);
  const lista = packs.filter((p) =>
    fVer === "publicados" ? p.is_published : fVer === "portada" ? p.show_on_landing : fVer === "vendidos" ? p.compras > 0 : true
  );
  if (fVer === "vendidos") lista.sort((a, b) => b.compras - a.compras);
  // Las cifras de arriba cuentan TODOS los packs; la grilla, solo la pagina.
  const paginaPedida = Math.max(0, Math.min(1000, Math.floor(Number(params.pagina)) || 0));
  const pagina = Math.min(paginaPedida, Math.max(1, Math.ceil(lista.length / POR_PAGINA)) - 1);
  const enPagina = lista.slice(pagina * POR_PAGINA, pagina * POR_PAGINA + POR_PAGINA);
  const euros = (c: number) => (c / 100).toLocaleString("es-ES", { minimumFractionDigits: c % 100 === 0 ? 0 : 2 });

  const formNuevo = (
    <form action={createPackAction} className="pk-nuevo">
      <label className="pk-campo">
        <span className="pk-etq">Nombre del pack</span>
        <input name="nombreEs" required placeholder="Pack Iniciación" />
      </label>
      <label className="pk-campo">
        <span className="pk-etq">Precio</span>
        <span className="pk-precio">
          {/* Solo un numero positivo con hasta dos decimales, con punto o coma:
              "abc" o "-5" no llegan a la accion. */}
          <input name="precio" required inputMode="decimal" pattern={"\\d+([.,]\\d{1,2})?"} title="Un importe como 24,90 (sin signo menos)" placeholder="24,90" />
          <span aria-hidden="true">€</span>
        </span>
      </label>
      <BotonEnviar className="ad-btn ad-btn--lleno pk-crear" pendingLabel="Creando…">
        <Plus size={16} strokeWidth={2.2} aria-hidden="true" /> Crear pack
      </BotonEnviar>
      <p className="pk-nota">Nace sin publicar. Después le elegís las clases; el cobro en Stripe se crea solo.</p>
    </form>
  );

  return (
    <main className="pk">
      <style>{CSS}</style>

      <AdminCabecera
        eyebrow="Ventas"
        titulo="Packs de clases"
        lede={<>Un pack se paga <strong>una sola vez</strong> y da acceso a sus clases <strong>para siempre</strong>, sin suscripción. Para quien no quiere un plan mensual.</>}
        acciones={<>
          <AdminBoton href="/admin/packs?nueva=1#nueva" lleno><Plus size={16} strokeWidth={2.2} aria-hidden="true" /> Nuevo pack</AdminBoton>
          <AdminBoton href="/admin/precios"><Euro size={15} strokeWidth={2} aria-hidden="true" /> Precios</AdminBoton>
        </>}
      />

      <AdminAviso mensaje={success} tono="ok" />
      <AdminAviso mensaje={error} tono="error" />

      {packs.length === 0 ? (
        <>
          <AdminGuia
            rotuloEjemplo="Así se ve en la portada"
            ejemplo={
              <div className="ad-guia-flota pk-ejemplo">
                <div className="pk-ejemplo-portada">
                  <span className="pk-ejemplo-clases">5 clases</span>
                </div>
                <div className="pk-ejemplo-cuerpo">
                  <p className="pk-ejemplo-titulo">Pack Iniciación</p>
                  <p className="pk-ejemplo-desc">Las bases de la barra, en cinco clases para hacer a tu ritmo.</p>
                  <div className="pk-ejemplo-pie">
                    <span className="pk-ejemplo-precio">24,90 €<small>pago único · para siempre</small></span>
                    <span className="pk-ejemplo-btn">Comprar</span>
                  </div>
                </div>
              </div>
            }
            eyebrow="Tu primer pack"
            titulo="Listo para vender en tres pasos."
            pasos={[
              { icono: <Plus size={18} strokeWidth={2.2} />, titulo: "Creá el pack", texto: "Nombre y precio. Nace sin publicar, así que nadie lo ve mientras lo armás." },
              { icono: <ListChecks size={18} strokeWidth={2} />, titulo: "Elegí las clases", texto: "Desde «Editar y clases». Quien lo compra las ve para siempre, aunque no tenga plan." },
              { icono: <CreditCard size={18} strokeWidth={2} />, titulo: "Publicalo", texto: "El cobro en Stripe se crea solo. Con al menos una clase adentro, ya lo podés publicar." },
            ]}
            cta={<AdminBoton href="/admin/packs?nueva=1#nueva" lleno><Plus size={16} strokeWidth={2.2} aria-hidden="true" /> Crear el primero</AdminBoton>}
          />
          <AdminNueva abierto={abrirNueva} titulo="Crear un pack" sub="Nombre y precio. Las clases van después.">
            {formNuevo}
          </AdminNueva>
        </>
      ) : (
        <>
          <AdminCifras items={[
            { label: "Packs", value: packs.length, sub: "creados", href: "/admin/packs?todos=1#lista", activa: params.todos === "1" && !fVer },
            { label: "Publicados", value: publicados, sub: "a la venta", href: "/admin/packs?ver=publicados&todos=1#lista", activa: fVer === "publicados" },
            { label: "En la portada", value: enPortada, sub: "los ve quien no tiene cuenta", href: "/admin/packs?ver=portada&todos=1#lista", activa: fVer === "portada" },
            { label: "Vendidos", value: vendidos, sub: "en total", href: "/admin/packs?ver=vendidos&todos=1#lista", activa: fVer === "vendidos" },
          ]} />

          <AdminNueva abierto={abrirNueva} titulo="Crear un pack" sub="Nombre y precio. Las clases van después.">
            {formNuevo}
          </AdminNueva>

          {lista.length === 0 && <div className="ad-vacio"><p className="ad-vacio-titulo">No hay ningún pack acá.</p><AdminBoton href="/admin/packs">Ver todos</AdminBoton></div>}
          <ul className="pk-grilla ad-ancla" id="lista">
            {enPagina.map((p) => {
              // ⚠️ Se mira el price del MODO ACTIVO, no "alguno de los dos".
              //    Con solo el de prueba, en produccion la alumna ve el pack y
              //    al comprarlo recibe un error.
              const tieneStripe = Boolean(modoEsLive ? p.stripe_price_id_live : p.stripe_price_id_test);
              const aviso = p.cobro;
              return (
                <li key={p.id} className={"pk-card" + (p.is_published ? "" : " es-borrador")}>
                  <div className="pk-portada">
                    <AbrirFicha objetivo={`editar-${p.id}`} etiqueta={`Abrir ${p.name_i18n?.es ?? p.slug}`} />
                    {p.cover_image_url && <img src={p.cover_image_url} alt="" />}
                    <span className="pk-precio-grande">
                      {p.oferta?.vigente && <s className="pk-precio-antes">{euros(p.price_cents)}</s>}
                      {euros(p.oferta?.vigente ? p.oferta.precioCentimos : p.price_cents)} <small>{p.currency.toUpperCase()}</small>
                    </span>
                    {p.is_featured && <span className="pk-dest"><Star size={12} strokeWidth={2.4} fill="currentColor" aria-hidden="true" /> Destacado</span>}
                  </div>
                  <div className="pk-cuerpo">
                    <div className="pk-linea">
                      <span className={"pk-estado" + (p.is_published ? " es-pub" : "")}><span className="pk-punto" aria-hidden="true" />{p.is_published ? "A la venta" : "Borrador"}</span>
                      {p.show_on_landing && <span className="pk-tag">En la portada</span>}
                      {p.oferta?.vigente && <span className="pk-tag pk-tag--oferta"><Zap size={12} strokeWidth={2.4} aria-hidden="true" /> En oferta hasta el {finDeOferta(p.oferta.hastaLocal)}</span>}
                      {p.planesQuePuedenComprar && <span className="pk-tag pk-tag--solo">Solo {planesDeCompraEnTexto(p.planesQuePuedenComprar)}</span>}
                    </div>
                    <h2 className="pk-titulo"><AbrirFicha objetivo={`editar-${p.id}`} etiqueta={`Abrir ${p.name_i18n?.es ?? p.slug}`}>{p.name_i18n?.es ?? p.slug}</AbrirFicha></h2>
                    <ul className="pk-datos">
                      <li><PlayCircle size={14} strokeWidth={2} aria-hidden="true" /> {p.clases.length === 1 ? "1 clase" : `${p.clases.length} clases`}</li>
                      <li><ShoppingBag size={14} strokeWidth={2} aria-hidden="true" /> {p.compras === 1 ? "1 vendido" : `${p.compras} vendidos`}</li>
                    </ul>

                    <p className={"pk-stripe " + (!tieneStripe ? (p.is_published ? "es-mal" : "es-falta") : aviso?.tono === "ok" ? "es-ok" : aviso?.tono === "aviso" ? "es-mal" : "es-falta")}>
                      {!tieneStripe ? (
                        <><AlertTriangle size={14} strokeWidth={2.2} aria-hidden="true" />
                          {p.is_published
                            ? "Todavía no está en Stripe: guardalo y se crea solo"
                            : "Se pone en Stripe solo al guardar o al publicar"}</>
                      ) : (
                        <><CreditCard size={14} strokeWidth={2.2} aria-hidden="true" /> {aviso.texto}</>
                      )}
                    </p>
                    {p.clases.length === 0 && (
                      <p className="pk-stripe es-falta"><AlertTriangle size={14} strokeWidth={2.2} aria-hidden="true" /> Todavía no tiene clases</p>
                    )}

                    <div className="pk-pie">
                      <EditarPack pack={p} elegibles={elegibles} />
                      <Toggle id={p.id} campo="is_published" valor={p.is_published} activo="A la venta" inactivo="Publicar" icono={<Rocket size={14} strokeWidth={2} aria-hidden="true" />} />
                      <Toggle id={p.id} campo="show_on_landing" valor={p.show_on_landing} activo="En la portada web" inactivo="Mostrar en la portada web" icono={<Home size={14} strokeWidth={2} aria-hidden="true" />} />
                      {p.is_published && (() => {
                        const puesto = destacadaVigente("pack-" + p.slug, novedades);
                        return (
                          <BotonAccion accion={ponerPackEnNovedadesAction} datos={{ clave: "pack-" + p.slug, poner: puesto ? "0" : "1" }} pendingLabel="Guardando…" className={"pk-toggle" + (puesto ? " es-on" : "")} title="Lo que ven tus alumnas al entrar">
                            <Sparkles size={14} strokeWidth={2} aria-hidden="true" /> {puesto ? "En Novedades" : "Poner en Novedades"}
                          </BotonAccion>
                        );
                      })()}
                    </div>
                    {p.is_published && (
                      <div className="pk-difundir">
                        <p className="pk-difundir-etq">Para difundirlo (el enlace se ve sin cuenta):</p>
                        <CopiarEnlacePack slug={p.slug} />
                        <form action={avisarLanzamientoDePackAction}>
                          <input type="hidden" name="id" value={p.id} />
                          <BotonEnviar
                            className="ad-btn"
                            pendingLabel="Avisando…"
                            confirmar={`¿Avisarles a tus alumnas que salió "${p.name_i18n?.es ?? p.slug}"? Les llega un mail con el nombre y el precio. Sale una sola vez por pack.`}
                          >
                            <Mail size={14} strokeWidth={2.2} aria-hidden="true" /> Avisar a las alumnas
                          </BotonEnviar>
                        </form>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <Paginacion pagina={pagina} total={lista.length} porPagina={POR_PAGINA} href={hrefConPagina("/admin/packs", { ver: fVer })} />
        </>
      )}
    </main>
  );
}

const CSS = `
.pk { display: flex; flex-direction: column; }
.pk-difundir { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 12px; padding-top: 12px; border-top: 1px dashed var(--linea-fuerte, #E9CFC5); }
.pk-difundir-etq { flex-basis: 100%; font-size: 12.5px; font-weight: 800; color: var(--muted); }
.pk-nuevo { display: grid; grid-template-columns: minmax(0, 1.4fr) 160px auto; gap: 14px 16px; align-items: end; padding-top: 18px; }
.pk-campo { display: flex; flex-direction: column; gap: 7px; min-width: 0; }
.pk-etq { font-size: 12.5px; font-weight: 800; color: var(--ink); }
.pk-etq small { margin-left: 6px; font-size: 11.5px; font-weight: 800; color: var(--muted); background: var(--rubor); padding: 2px 9px; border-radius: 99px; }
.pk-campo input { border-radius: 16px; border: 1.5px solid var(--linea-fuerte); padding: 0.75rem 0.95rem; font-size: 14px; background: #fff; }
.pk-campo input:focus { border-color: var(--pink); box-shadow: 0 0 0 4px rgba(230,79,85,.1); }
.pk-campo input:invalid:not(:placeholder-shown) { border-color: var(--pink-line); background: var(--pink-wash); }
.pk-precio { position: relative; display: block; }
.pk-precio input { width: 100%; padding-right: 2rem; font-weight: 800; }
.pk-precio span { position: absolute; right: 14px; top: 50%; transform: translateY(-50%); font-weight: 800; color: var(--pink-deep); }
.pk-crear { height: 48px; }
.pk-nota { grid-column: 1 / -1; font-size: 13px; color: var(--muted); }
.pk-nota a { color: var(--pink-deep); font-weight: 800; }

.pk-ejemplo-portada { position: relative; aspect-ratio: 16 / 8; background: radial-gradient(180px 120px at 85% 10%, rgba(255,205,185,.95), transparent 70%), linear-gradient(140deg, #FFF1EC 0%, #FDE3E0 55%, #FFC9B8 120%); }
.pk-ejemplo-clases { position: absolute; left: 14px; top: 14px; font-size: 12px; font-weight: 800; color: var(--pink-deep); background: #fff; padding: 4px 11px; border-radius: 99px; }
.pk-ejemplo-cuerpo { padding: 16px 18px 18px; }
.pk-ejemplo-titulo { font-weight: 900; font-size: 20px; letter-spacing: -0.02em; color: var(--ink); }
.pk-ejemplo-desc { margin-top: 4px; font-size: 13px; line-height: 1.5; color: #6E5550; }
.pk-ejemplo-pie { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; margin-top: 14px; }
.pk-ejemplo-precio { display: flex; flex-direction: column; font-weight: 900; font-size: 24px; letter-spacing: -0.02em; color: var(--ink); }
.pk-ejemplo-precio small { font-size: 11.5px; font-weight: 700; letter-spacing: 0; color: var(--muted); }
.pk-ejemplo-btn { padding: 9px 18px; border-radius: 99px; background: var(--pink); color: #fff; font-size: 13px; font-weight: 800; box-shadow: 0 10px 20px -10px rgba(230,79,85,0.85); }

.pk-grilla { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr)); gap: 18px; }
.pk-card {
  display: flex; flex-direction: column; border: 1px solid var(--linea); border-radius: 28px; background: #fff; overflow: hidden;
  box-shadow: var(--sombra);
  transition: transform .35s var(--curva), box-shadow .35s, border-color .25s;
}
.pk-card:hover { transform: translateY(-3px); border-color: var(--linea-fuerte); box-shadow: var(--sombra-alta); }
.pk-portada {
  position: relative; aspect-ratio: 16 / 7; overflow: hidden; margin: 10px 10px 0; border-radius: 20px;
  background: radial-gradient(180px 120px at 85% 10%, rgba(255,205,185,.95), transparent 70%), linear-gradient(140deg, #FFF1EC 0%, #FDE3E0 55%, #FFD3C4 120%);
}
.pk-portada img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; transition: transform .8s var(--curva); }
.pk-card:hover .pk-portada img { transform: scale(1.05); }
.pk-card.es-borrador .pk-portada { filter: saturate(0.55); }
.pk-precio-grande {
  position: absolute; left: 12px; bottom: 12px; padding: 6px 14px; border-radius: 99px; background: rgba(255,255,255,0.94);
  font-weight: 900; font-size: 19px; letter-spacing: -0.02em; color: var(--ink);
}
.pk-precio-antes { margin-right: 7px; font-size: 13px; font-weight: 700; color: var(--muted); text-decoration-color: rgba(230,79,85,.8); text-decoration-thickness: 2px; }
.pk-tag--oferta { display: inline-flex; align-items: center; gap: 4px; background: var(--pink) !important; color: #fff !important; }
.pk-precio-grande small { font-size: 11.5px; font-weight: 800; color: var(--pink-deep); letter-spacing: 0; }
.pk-dest { position: absolute; right: 12px; top: 12px; display: inline-flex; align-items: center; gap: 5px; font-size: 12px; font-weight: 800; color: var(--melocoton-deep); padding: 5px 11px; border-radius: 99px; background: #fff; }
.pk-cuerpo { display: flex; flex-direction: column; flex: 1; padding: 16px 20px 20px; }
.pk-linea { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 8px; }
.pk-estado { display: inline-flex; align-items: center; gap: 7px; padding: 5px 12px 5px 10px; border-radius: 99px; font-size: 12.5px; font-weight: 800; color: var(--melocoton-deep); background: #FFEBDF; }
.pk-estado.es-pub { color: var(--pink-deep); background: var(--rubor); }
.pk-punto { width: 7px; height: 7px; border-radius: 50%; background: currentColor; }
.pk-tag { font-size: 12.5px; font-weight: 800; color: #A0472F; padding: 5px 12px; border-radius: 99px; background: #FFF0EA; }
.pk-tag--solo { background: #FFF4E8; color: #7A3E24; border: 1px solid #FFE2D3; }
.pk-titulo { font-weight: 900; font-size: 21px; line-height: 1.2; letter-spacing: -0.02em; color: var(--ink); }
.pk-datos { list-style: none; margin: 10px 0 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
.pk-datos li { display: inline-flex; align-items: center; gap: 6px; padding: 5px 11px 5px 9px; border-radius: 99px; font-size: 13px; font-weight: 700; color: #6E5550; background: var(--crema); border: 1px solid var(--linea); }
.pk-datos svg { color: var(--pink); }
.pk-stripe { display: flex; align-items: center; flex-wrap: wrap; gap: 7px; margin-top: 10px; padding: 9px 13px; border-radius: 16px; font-size: 13px; font-weight: 700; line-height: 1.45; }
.pk-stripe svg { flex-shrink: 0; }
.pk-stripe a { margin-left: auto; font-weight: 800; color: inherit; background: #fff; padding: 3px 11px; border-radius: 99px; text-decoration: none; }
.pk-stripe.es-ok { background: #FFF4E8; color: var(--pink-deep); }
.pk-stripe.es-falta { background: #FFF4E8; color: #8A4A2E; }
.pk-stripe.es-mal { background: var(--pink-wash); color: var(--pink-deep); }
.pk-pie { margin-top: auto; padding-top: 16px; display: flex; flex-wrap: wrap; gap: 8px; }
.pk-pie form { display: contents; }
.pk .ad-editar, .pk-toggle {
  display: inline-flex; align-items: center; gap: 7px; height: 42px; padding: 0 16px; border-radius: 99px; cursor: pointer;
  border: 1.5px solid var(--linea-fuerte); background: #fff; color: var(--ink); font: inherit; font-size: 13.5px; font-weight: 800; white-space: nowrap;
  transition: border-color .2s, background .2s, color .2s, transform .3s var(--curva);
}
.pk .ad-editar svg { color: var(--pink-deep); }
.pk .ad-editar:hover, .pk-toggle:hover { background: var(--rubor); border-color: var(--pink-line); color: var(--ink); transform: translateY(-2px); }
.pk-toggle.es-on { border-color: var(--pink-line); background: var(--rubor); color: var(--pink-deep); }
.pk-toggle.es-on:hover { background: var(--pink-wash); color: var(--pink-deep); border-color: var(--pink); }

@media (max-width: 820px) {
  .pk-nuevo { grid-template-columns: minmax(0, 1fr); }
}
@media (prefers-reduced-motion: reduce) { .pk-card:hover { transform: none; } }
`;
