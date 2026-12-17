import { BotonEnviar } from "@/components/boton-enviar";
import { Desplegable } from "@/components/desplegable";
import { requireAdmin } from "@/src/features/auth/guards";
import {
  Check, ChevronDown, Download, Eye, Search, FileText, FileType, Image, Link2, Music, Paperclip, Pencil, Plus, Tag, Trash2, Upload, Users, Video,
  type LucideIcon,
} from "lucide-react";
import { createSupabaseServerClient } from "@/src/lib/supabase/server";
import { upsertDocumentAction, deleteDocumentAction } from "@/src/features/admin/document-actions";
import { AdminDocumentUpload } from "@/components/admin-document-upload";
import { AdminAviso, AdminBoton, AdminCabecera, AdminCifras, AdminNueva, AdminGuia, AdminVacio } from "@/components/admin-ui";
import { AdminBuscador } from "@/components/admin-buscador";
import { Paginacion, hrefConPagina } from "@/components/paginacion";
import { AbrirFicha } from "@/components/abrir-ficha";
import { leerCategorias } from "@/src/lib/categorias";
import type { Opcion } from "@/src/features/studio/catalogo-clases";

export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

type Doc = {
  id: string;
  title: string;
  description: string | null;
  file_url: string;
  file_type: string;
  file_size_kb: number | null;
  membership_tier_required: string;
  category_slug: string | null;
  video_slug: string | null;
  is_published: boolean;
  sort_order: number;
};

type ClaseCorta = { slug: string; title_i18n: Record<string, string> | null };

// Iconos de lucide en vez de emojis: los emojis los dibuja cada sistema
// operativo distinto, no heredan el color de la marca y no se pueden alinear
// con el resto de la interfaz.
const FILE_ICONS: Record<string, LucideIcon> = {
  pdf: FileText, image: Image, video: Video, audio: Music, doc: FileType, other: Paperclip,
};
const TIPO_LABEL: Record<string, string> = {
  pdf: "PDF", image: "Imagen", video: "Video", audio: "Audio", doc: "Word", other: "Archivo",
};

const PLANES = [
  { value: "none", label: "Todas las alumnas" },
  { value: "corps_de_ballet", label: "Desde Corps de Ballet" },
  { value: "solista", label: "Desde Solista" },
  { value: "principal", label: "Solo Principal" },
];
const PLAN_CORTO: Record<string, string> = {
  none: "Todas", corps_de_ballet: "Corps", solista: "Solista", principal: "Principal",
};

/** Documentos por pagina del listado. */
const POR_PAGINA_NORMAL = 10;

function peso(kb: number | null) {
  if (!kb) return null;
  return kb >= 1000 ? `${(kb / 1000).toFixed(1)} MB` : `${kb} KB`;
}

/**
 * Los campos de un documento, iguales para crear y para editar.
 *
 * ⚠️ Antes, editar un documento solo dejaba cambiar titulo, archivo, plan y
 *    estado: descripcion, categoria, clase y orden viajaban en <input hidden>
 *    con el valor viejo, o sea que quedaban fijos para siempre.
 *
 * Categoria y clase son LISTAS y no texto libre: la pantalla de la alumna
 * agrupa por el slug exacto, y "ballet " con un espacio era otra categoria.
 */
function Campos({ doc, clases, categorias }: { doc?: Doc; clases: ClaseCorta[]; categorias: Opcion[] }) {
  const opcionesClase = [
    { value: "", label: "Ninguna" },
    ...clases.map((c) => ({ value: c.slug, label: c.title_i18n?.es ?? c.slug })),
  ];
  // Un documento viejo puede apuntar a un slug que ya no esta en la lista: se
  // conserva como opcion para no perderlo al guardar otra cosa.
  if (doc?.video_slug && !clases.some((c) => c.slug === doc.video_slug)) {
    opcionesClase.push({ value: doc.video_slug, label: `${doc.video_slug} (ya no existe)` });
  }
  const opcionesCategoria = [
    { value: "", label: "Ninguna" },
    ...categorias.map((c) => ({ value: c.slug, label: c.label })),
  ];
  if (doc?.category_slug && !categorias.some((c) => c.slug === doc.category_slug)) {
    opcionesCategoria.push({ value: doc.category_slug, label: `${doc.category_slug} (vieja)` });
  }

  return (
    <div className="pf doc-campos">
      <fieldset className="pf-seccion">
        <legend><span className="pf-num">01</span> El archivo</legend>
        <div className="pf-campo" style={{ marginBottom: 14 }}>
          {/* El tipo y el peso los deduce el componente del archivo real. */}
          <AdminDocumentUpload valorInicial={doc?.file_url} />
        </div>
        <div className="pf-grilla">
          <label className="pf-campo">
            <span className="pf-etq">Título <small>como lo va a ver la alumna</small></span>
            <input name="title" defaultValue={doc?.title ?? ""} required placeholder="Guía de alineación postural" />
          </label>
          <label className="pf-campo">
            <span className="pf-etq">Descripción <small>opcional</small></span>
            <input name="description" defaultValue={doc?.description ?? ""} placeholder="Para qué sirve, en una línea" />
          </label>
        </div>
      </fieldset>

      <fieldset className="pf-seccion">
        <legend><span className="pf-num">02</span> Quién lo ve</legend>
        <div className="pf-planes doc-planes" role="radiogroup" aria-label="Quién lo ve">
          {[
            { value: "none", titulo: "Todas", sub: "Cualquier alumna con cuenta" },
            { value: "corps_de_ballet", titulo: "Corps de Ballet", sub: "Corps, Solista y Principal" },
            { value: "solista", titulo: "Solista", sub: "Solista y Principal" },
            { value: "principal", titulo: "Principal", sub: "Solo Principal" },
          ].map((p) => (
            <label key={p.value} className="pf-plan">
              <input type="radio" name="membershipTierRequired" value={p.value} defaultChecked={(doc?.membership_tier_required ?? "none") === p.value} />
              <span className="pf-plan-caja">
                <span className="pf-plan-titulo">{p.titulo}</span>
                <span className="pf-plan-sub">{p.sub}</span>
                <span className="pf-plan-tilde" aria-hidden="true"><Check size={13} strokeWidth={3} /></span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="pf-seccion">
        <legend><span className="pf-num">03</span> Dónde aparece <small>opcional</small></legend>
        <div className="pf-grilla doc-donde">
          <label className="pf-campo">
            <span className="pf-etq">Categoría</span>
            <Desplegable name="categorySlug" defaultValue={doc?.category_slug ?? ""} opciones={opcionesCategoria} />
          </label>
          <label className="pf-campo">
            <span className="pf-etq">Clase relacionada</span>
            <Desplegable name="videoSlug" defaultValue={doc?.video_slug ?? ""} opciones={opcionesClase} />
          </label>
          <label className="pf-campo">
            <span className="pf-etq">Orden <small>el más bajo va primero</small></span>
            <input name="sortOrder" type="number" min={0} defaultValue={doc?.sort_order ?? 0} />
          </label>
        </div>
      </fieldset>

      <label className="pf-switch doc-publicar">
        <input name="isPublished" type="checkbox" role="switch" defaultChecked={doc?.is_published ?? false} />
        <span className="pf-switch-pista" aria-hidden="true"><span /></span>
        <span className="pf-switch-txt">Publicado <small>si lo dejás apagado, queda guardado pero las alumnas no lo ven</small></span>
      </label>
    </div>
  );
}

export default async function AdminDocumentsPage({ searchParams }: { searchParams?: SearchParams }) {
  await requireAdmin();
  const { opciones: categorias, etiquetas: CATEGORIA_LABEL } = await leerCategorias();
  const supabase = await createSupabaseServerClient();
  const params = (await searchParams) ?? {};
  const success = typeof params.success === "string" ? params.success : null;
  const error = typeof params.error === "string" ? params.error : null;
  // ?todos=1: se llega tocando una cifra, y se ve la lista entera sin paginas.
  const POR_PAGINA = params.todos === "1" ? 1000 : POR_PAGINA_NORMAL;
  const abrirNueva = params.nueva === "1";

  const [{ data }, { data: clasesData }] = await Promise.all([
    supabase
      .from("documents")
      .select("id, title, description, file_url, file_type, file_size_kb, membership_tier_required, category_slug, video_slug, is_published, sort_order")
      .order("sort_order")
      .order("created_at", { ascending: false }),
    supabase.from("videos").select("slug, title_i18n").order("title_i18n->>es"),
  ]);

  const docs = (data ?? []) as Doc[];
  const clases = (clasesData ?? []) as ClaseCorta[];
  const tituloClase = new Map(clases.map((c) => [c.slug, c.title_i18n?.es ?? c.slug]));
  const publicados = docs.filter((d) => d.is_published).length;
  const pesoTotal = docs.reduce((a, d) => a + (d.file_size_kb ?? 0), 0);

  // Buscador y filtros. La tabla es chica y las cifras de arriba necesitan el
  // total igual, asi que se filtra en memoria sobre lo ya traido y se pagina
  // DESPUES de filtrar (paginar antes dejaria paginas a medio llenar).
  const uno = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
  const q = uno(params.q).trim();
  const fPlan = uno(params.plan);
  const fCategoria = uno(params.categoria);
  const fEstado = ["publicados", "borradores"].includes(uno(params.estado)) ? uno(params.estado) : "";
  const porPeso = params.orden === "peso";
  const qMin = q.toLocaleLowerCase("es");
  const filtrados = docs.filter((d) =>
    (!qMin || d.title.toLocaleLowerCase("es").includes(qMin) || (d.description ?? "").toLocaleLowerCase("es").includes(qMin)) &&
    (!fPlan || d.membership_tier_required === fPlan) &&
    (!fEstado || d.is_published === (fEstado === "publicados")) &&
    (!fCategoria || (fCategoria === "-" ? !d.category_slug : d.category_slug === fCategoria))
  );
  if (porPeso) filtrados.sort((a, b) => (b.file_size_kb ?? 0) - (a.file_size_kb ?? 0));
  const hayFiltro = Boolean(q || fPlan || fCategoria || fEstado);
  const paginaPedida = Math.max(0, Math.min(1000, Math.floor(Number(params.pagina)) || 0));
  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA));
  const pagina = Math.min(paginaPedida, totalPaginas - 1);
  const enPagina = filtrados.slice(pagina * POR_PAGINA, pagina * POR_PAGINA + POR_PAGINA);
  const slugsUsados = [...new Set(docs.map((d) => d.category_slug).filter((c): c is string => Boolean(c)))];
  const opcionesCategoriaFiltro = [
    { key: "", label: "Cualquier categoría" },
    ...categorias.map((c) => ({ key: c.slug, label: c.label })),
    ...slugsUsados.filter((c) => !categorias.some((x) => x.slug === c)).map((c) => ({ key: c, label: CATEGORIA_LABEL[c] ?? c })),
    { key: "-", label: "Sin categoría" },
  ];

  return (
    <main className="doc">
      <style>{CSS}</style>

      <AdminCabecera
        eyebrow="Gestión de contenido"
        titulo="Documentos"
        lede="Guías, PDFs y material de apoyo. Cada documento lo ven las alumnas del plan que elijas, y puede ir atado a una clase o a una categoría."
        acciones={<>
          <AdminBoton href="/admin/documents?nueva=1#nueva" lleno><Plus size={16} strokeWidth={2.2} aria-hidden="true" /> Subir documento</AdminBoton>
          <AdminBoton href="/dashboard/documents"><Eye size={15} strokeWidth={2} aria-hidden="true" /> Ver como alumna</AdminBoton>
        </>}
      />

      <AdminAviso mensaje={success} tono="ok" />
      <AdminAviso mensaje={error} tono="error" />

      {docs.length === 0 ? (
        <>
          {/* Sin documentos, las cifras en cero no dicen nada: en su lugar,
              como los ve la alumna y los tres pasos para subir el primero. */}
          <AdminGuia
            rotuloEjemplo="Así los ve la alumna"
            ejemplo={
              <div className="ad-guia-flota doc-ejemplo">
                {[
                  { Icono: FileText, titulo: "Guía de alineación postural", meta: "PDF · 2,4 MB", plan: "Todas" },
                  { Icono: Image, titulo: "Mapa de estiramientos", meta: "Imagen · 860 KB", plan: "Solista" },
                  { Icono: Music, titulo: "Respiración guiada", meta: "Audio · 6,1 MB", plan: "Principal" },
                ].map((d, i) => (
                  <div key={d.titulo} className="doc-ejemplo-fila" style={{ animationDelay: `${0.3 + i * 0.18}s` }}>
                    <span className="doc-ejemplo-ico"><d.Icono size={18} strokeWidth={1.8} /></span>
                    <span className="doc-ejemplo-txt">
                      <span className="doc-ejemplo-titulo">{d.titulo}</span>
                      <span className="doc-ejemplo-meta">{d.meta} · {d.plan}</span>
                    </span>
                    <span className="doc-ejemplo-bajar"><Download size={15} strokeWidth={2} /></span>
                  </div>
                ))}
              </div>
            }
            eyebrow="Tu primer documento"
            titulo="Subilo en tres pasos."
            pasos={[
              { icono: <Upload size={18} strokeWidth={2} />, titulo: "Subí el archivo", texto: "PDF, imagen, audio, video o Word, hasta 50 MB. El tipo y el peso se completan solos." },
              { icono: <Users size={18} strokeWidth={2} />, titulo: "Elegí quién lo ve", texto: "Todas las alumnas o desde un plan. Si querés, atalo a una clase o a una categoría." },
              { icono: <Eye size={18} strokeWidth={2} />, titulo: "Publicalo", texto: "Aparece en «Documentos» de las alumnas que lo pueden ver, listo para leer o descargar." },
            ]}
            cta={<AdminBoton href="/admin/documents?nueva=1#nueva" lleno><Plus size={16} strokeWidth={2.2} aria-hidden="true" /> Subir el primero</AdminBoton>}
          />
      <AdminNueva abierto={abrirNueva} titulo="Subir un documento" sub="Archivo, quién lo ve y, si querés, a qué clase o categoría va atado">
        <form action={upsertDocumentAction}>
          <input name="id" type="hidden" value="" />
          <Campos clases={clases} categorias={categorias} />
          <div className="doc-pie">
            <BotonEnviar className="ad-btn ad-btn--lleno" pendingLabel="Guardando…">Guardar documento</BotonEnviar>
          </div>
        </form>
      </AdminNueva>

        </>
      ) : (
        <>
      <AdminCifras items={[
        { label: "Documentos", value: docs.length, sub: "en total", href: "/admin/documents?todos=1#lista", activa: params.todos === "1" && !fEstado && !porPeso },
        { label: "Publicados", value: publicados, sub: "visibles para las alumnas", href: "/admin/documents?estado=publicados&todos=1#lista", activa: fEstado === "publicados" },
        { label: "Borradores", value: docs.length - publicados, sub: "guardados sin publicar", href: "/admin/documents?estado=borradores&todos=1#lista", activa: fEstado === "borradores" },
        { label: "Espacio", value: peso(pesoTotal) ?? "0 KB", sub: "tocá para ver los más pesados", href: "/admin/documents?orden=peso&todos=1#lista", activa: porPeso },
      ]} />

      <AdminNueva abierto={abrirNueva} titulo="Subir un documento" sub="Archivo, quién lo ve y, si querés, a qué clase o categoría va atado">
        <form action={upsertDocumentAction}>
          <input name="id" type="hidden" value="" />
          <Campos clases={clases} categorias={categorias} />
          <div className="doc-pie">
            <BotonEnviar className="ad-btn ad-btn--lleno" pendingLabel="Guardando…">Guardar documento</BotonEnviar>
          </div>
        </form>
      </AdminNueva>

      <div id="lista" className="ad-ancla" />
      <AdminBuscador
        action="/admin/documents"
        q={q}
        placeholder="Buscar por título"
        total={docs.length}
        mostrando={filtrados.length}
        filtros={[
          { name: "estado", valor: fEstado, etiqueta: "Estado", opciones: [{ key: "", label: "Cualquier estado" }, { key: "publicados", label: "Publicados" }, { key: "borradores", label: "Borradores" }] },
          { name: "plan", valor: fPlan, etiqueta: "Plan", opciones: [{ key: "", label: "Cualquier plan" }, ...PLANES.map((p) => ({ key: p.value, label: p.label }))] },
          { name: "categoria", valor: fCategoria, etiqueta: "Categoría", opciones: opcionesCategoriaFiltro },
        ]}
      />

      {enPagina.length === 0 ? (
        <AdminVacio titulo={hayFiltro ? "Ningún documento coincide." : "Todavía no hay documentos."}>
          <span className="doc-vacio-ico" aria-hidden="true"><Search size={22} strokeWidth={2} /></span>
          <p>Probá con otra palabra o sacá algún filtro.</p>
          <AdminBoton href="/admin/documents">Ver todos</AdminBoton>
        </AdminVacio>
      ) : (
        <ul className="doc-lista">
          {enPagina.map((doc) => {
            const Icono = FILE_ICONS[doc.file_type] ?? Paperclip;
            return (
              <li key={doc.id} className={"doc-card" + (doc.is_published ? "" : " es-borrador")}>
                <div className="doc-fila">
                  <span className="doc-ico" aria-hidden="true"><Icono size={22} strokeWidth={1.8} /></span>
                  <div className="doc-info">
                    <div className="doc-linea">
                      <span className={"doc-estado" + (doc.is_published ? " es-pub" : "")}>
                        <span className="doc-punto" aria-hidden="true" />{doc.is_published ? "Publicado" : "Borrador"}
                      </span>
                      <span className="doc-tipo">{TIPO_LABEL[doc.file_type] ?? doc.file_type}{peso(doc.file_size_kb) ? ` · ${peso(doc.file_size_kb)}` : ""}</span>
                    </div>
                    <h2 className="doc-titulo"><AbrirFicha objetivo={`editar-${doc.id}`} etiqueta={`Abrir ${doc.title}`}>{doc.title}</AbrirFicha></h2>
                    {doc.description && <p className="doc-desc">{doc.description}</p>}
                    <ul className="doc-datos">
                      <li><Users size={14} strokeWidth={2} aria-hidden="true" /> {PLAN_CORTO[doc.membership_tier_required] ?? doc.membership_tier_required}</li>
                      {doc.category_slug && <li><Tag size={14} strokeWidth={2} aria-hidden="true" /> {CATEGORIA_LABEL[doc.category_slug] ?? doc.category_slug}</li>}
                      {doc.video_slug && <li><Link2 size={14} strokeWidth={2} aria-hidden="true" /> {tituloClase.get(doc.video_slug) ?? doc.video_slug}</li>}
                    </ul>
                  </div>
                </div>

                <details className="doc-editar" id={`editar-${doc.id}`}>
                  <summary>
                    <Pencil size={14} strokeWidth={2} aria-hidden="true" /> Editar
                    <ChevronDown size={15} strokeWidth={2} className="ad-flecha" aria-hidden="true" />
                  </summary>
                  <form action={upsertDocumentAction}>
                    <input name="id" type="hidden" value={doc.id} />
                    <Campos doc={doc} clases={clases} categorias={categorias} />
                    <div className="doc-pie">
                      <BotonEnviar className="ad-btn ad-btn--lleno" pendingLabel="Guardando…">Guardar cambios</BotonEnviar>
                      <BotonEnviar
                        className="ad-btn doc-borrar"
                        pendingLabel="Borrando…"
                        formAction={deleteDocumentAction}
                        confirmar={`¿Borrar «${doc.title}»? Se borra también el archivo. No se puede deshacer.`}
                      >
                        <Trash2 size={14} strokeWidth={2} aria-hidden="true" /> Borrar
                      </BotonEnviar>
                    </div>
                  </form>
                </details>
              </li>
            );
          })}
        </ul>
      )}
      <Paginacion pagina={pagina} total={filtrados.length} porPagina={POR_PAGINA} href={hrefConPagina("/admin/documents", { q, estado: fEstado, plan: fPlan, categoria: fCategoria })} />
        </>
      )}
    </main>
  );
}

const CSS = `
.doc { display: flex; flex-direction: column; }
.doc-campos { padding-top: 0; }
.doc-planes { grid-template-columns: repeat(auto-fit, minmax(min(100%, 170px), 1fr)); }
.doc-donde { grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr)); }
.doc-publicar { padding: 18px 0 4px; }
.doc-pie { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; padding-top: 18px; }
.doc-borrar { margin-left: auto; color: var(--pink-deep) !important; border-color: var(--pink-line) !important; }
.doc-borrar:hover { background: var(--pink-wash) !important; border-color: var(--pink) !important; }

.doc-lista { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 14px; }
.doc-card {
  border: 1px solid var(--linea); border-radius: 28px; background: #fff; box-shadow: var(--sombra);
  transition: transform .35s var(--curva), box-shadow .35s, border-color .25s;
}
.doc-card:hover { transform: translateY(-2px); border-color: var(--linea-fuerte); box-shadow: var(--sombra-alta); }
.doc-card:has(.doc-editar[open]) { transform: none; }
.doc-fila { display: flex; gap: 16px; align-items: flex-start; padding: 20px 22px 16px; }
.doc-ico {
  width: 56px; height: 56px; border-radius: 18px; flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center;
  background: linear-gradient(145deg, #FFF1EC, #FDE3E0); color: var(--pink-deep);
  transition: transform .4s var(--curva);
}
.doc-card:hover .doc-ico { transform: rotate(-6deg) scale(1.04); }
.doc-card.es-borrador .doc-ico { background: #FFF4E8; color: var(--melocoton-deep); }
.doc-info { flex: 1; min-width: 0; }
.doc-linea { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 6px; }
.doc-estado { display: inline-flex; align-items: center; gap: 7px; padding: 5px 12px 5px 10px; border-radius: 99px; font-size: 12.5px; font-weight: 800; color: var(--melocoton-deep); background: #FFEBDF; }
.doc-estado.es-pub { color: var(--pink-deep); background: var(--rubor); }
.doc-vacio-ico { width: 48px; height: 48px; border-radius: 16px; display: inline-flex; align-items: center; justify-content: center; background: var(--rubor); color: var(--pink-deep); }
.doc-punto { width: 7px; height: 7px; border-radius: 50%; background: currentColor; }
.doc-tipo { font-size: 12.5px; font-weight: 800; color: #A0472F; background: #FFF0EA; padding: 5px 12px; border-radius: 99px; }
.doc-titulo { font-weight: 900; font-size: 20px; line-height: 1.2; letter-spacing: -0.02em; color: var(--ink); overflow-wrap: anywhere; }
.doc-desc { margin-top: 4px; font-size: 14px; line-height: 1.55; color: var(--muted); }
.doc-datos { list-style: none; margin: 10px 0 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
.doc-datos li { display: inline-flex; align-items: center; gap: 6px; padding: 5px 11px 5px 9px; border-radius: 99px; font-size: 13px; font-weight: 700; color: #6E5550; background: var(--crema); border: 1px solid var(--linea); }
.doc-datos svg { color: var(--pink); }
.doc-editar { margin: 0 14px 14px; border-radius: 20px; background: var(--crema); border: 1px solid var(--linea); transition: background .2s; }
.doc-editar[open] { background: #fff; }
.doc-editar > summary {
  list-style: none; cursor: pointer; display: flex; align-items: center; gap: 8px; padding: 0 16px; min-height: 48px;
  font-size: 14px; font-weight: 800; color: var(--ink); user-select: none; border-radius: 20px; transition: background .2s;
}
.doc-editar > summary:hover { background: var(--rubor); }
.doc-editar > summary svg:first-child { color: var(--pink-deep); }
.doc-editar > summary::-webkit-details-marker { display: none; }
.doc-editar > summary .ad-flecha { margin-left: auto; }
.doc-editar > form { padding: 0 18px 18px; }

.doc-ejemplo { padding: 8px; transform: rotate(-1.5deg); }
.doc-ejemplo-fila {
  display: flex; align-items: center; gap: 12px; padding: 12px; border-radius: 16px;
  animation: ad-entra .6s cubic-bezier(.16,1,.3,1) both;
}
.doc-ejemplo-fila + .doc-ejemplo-fila { border-top: 1px solid var(--linea); border-radius: 0 0 16px 16px; }
.doc-ejemplo-ico {
  width: 42px; height: 42px; border-radius: 14px; flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center;
  background: var(--rubor); color: var(--pink-deep);
}
.doc-ejemplo-txt { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.doc-ejemplo-titulo { font-weight: 800; font-size: 14px; color: var(--ink); }
.doc-ejemplo-meta { font-size: 12px; color: #B39189; }
.doc-ejemplo-bajar {
  width: 34px; height: 34px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center;
  background: var(--pink); color: #fff; box-shadow: 0 8px 16px -8px rgba(230,79,85,.8);
}
@media (max-width: 560px) {
  .doc-fila { padding: 16px 16px 12px; gap: 12px; }
  .doc-ico { width: 46px; height: 46px; border-radius: 15px; }
  .doc-editar { margin: 0 10px 10px; }
  .doc-editar > form { padding: 0 12px 14px; }
}
@media (prefers-reduced-motion: reduce) { .doc-ejemplo-fila { animation: none; } .doc-card:hover { transform: none; } }
`;
