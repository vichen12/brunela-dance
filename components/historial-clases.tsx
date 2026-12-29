import { Check, ChevronDown, Clock, Lock, NotebookPen, Plus, Video, X } from "lucide-react";
import { BotonEnviar } from "@/components/boton-enviar";
import { CampoFecha } from "@/components/campo-fecha";
import { CampoHora } from "@/components/campo-hora";
import { Desplegable } from "@/components/desplegable";
import { cargarPrivadaDadaAction, marcarClaseAction } from "@/src/features/admin/asistencia-actions";
import { ASISTENCIAS, MAX_TITULO, textoAsistencia, vino, yaSeDio, type Asistencia, type ClaseConAlumna } from "@/src/features/studio/asistencia-reglas";
import { DURACIONES, DURACION_POR_DEFECTO, fechaHoraLarga } from "@/src/features/studio/sesiones-privadas-reglas";

/*
 * El historial de clases con Brunela: cuando fue, si asistio y que paso. Cada
 * fila se toca y se abre. De SERVIDOR, sin estado (<details>). Lo usan la ficha
 * de la alumna y /admin/sesiones-privadas.
 */

function ElegirAsistencia({ actual, opcional = false }: { actual?: Asistencia | null; /** Se puede guardar solo la nota. */ opcional?: boolean }) {
  return (
    <fieldset className="hc-opciones">
      <legend>¿Qué pasó?</legend>
      {ASISTENCIAS.map((a) => (
        <label key={a.slug} className={"hc-op es-" + a.slug}>
          <input type="radio" name="asistencia" value={a.slug} defaultChecked={actual === a.slug} required={!opcional} />
          <span>{a.label}</span>
        </label>
      ))}
    </fieldset>
  );
}

/** Que clase le dio: con esto sabe de un vistazo que ya trabajo con cada una. */
function CampoTitulo({ inicial }: { inicial?: string | null }) {
  return (
    <label className="hc-campo hc-campo--ancho">
      <span>Título de la clase <small>(solo lo ves vos)</small></span>
      <input type="text" name="titulo" maxLength={MAX_TITULO} autoComplete="off" defaultValue={inicial ?? ""} placeholder="Ej.: Giros y port de bras" />
    </label>
  );
}

function CampoResumen({ inicial }: { inicial?: string | null }) {
  return (
    <label className="hc-campo hc-campo--ancho">
      <span>Nota: qué trabajaron, qué pasó <small>(solo la ves vos)</small></span>
      <textarea name="resumen" rows={3} maxLength={2000} defaultValue={inicial ?? ""} placeholder="Ej.: port de bras y giros. Le molesta el tobillo derecho; la próxima, barra suave." />
    </label>
  );
}

export function HistorialClases({
  clases, volverA, nombreDe, vacio,
}: {
  clases: ClaseConAlumna[];
  volverA: string;
  /** Si viene, cada fila dice de quien es. */
  nombreDe?: Record<string, string>;
  vacio: string;
}) {
  if (clases.length === 0) return <><style>{CSS}</style><p className="hc-vacio">{vacio}</p></>;
  const ahora = Date.now();
  return (
    <>
      <style>{CSS}</style>
      <ul className="hc-lista">
        {clases.map((c) => {
          const dada = yaSeDio(c, ahora);
          const cuerpo = (
            <>
              <span className="hc-ico" aria-hidden="true">{c.tipo === "privada" ? <Lock size={15} strokeWidth={2.3} /> : <Video size={15} strokeWidth={2.3} />}</span>
              <span className="hc-txt">
                <span className="hc-titulo">{c.titulo}</span>
                <span className="hc-cuando">{fechaHoraLarga(c.empieza)}</span>
                <span className="hc-meta">
                  {nombreDe?.[c.alumnaId] && <b>{nombreDe[c.alumnaId]}</b>}
                  {c.tipo === "privada" ? "Privada" : "En vivo"} <Clock size={12} strokeWidth={2.4} aria-hidden="true" /> {c.duracionMinutos} min
                </span>
                {c.resumen && <span className="hc-resumen">{c.resumen}</span>}
              </span>
              <span className={"hc-chip es-" + (c.asistencia ? (vino(c.asistencia) ? "asistio" : "falto") : dada ? "falta" : "proxima")}>
                {vino(c.asistencia) && <Check size={12} strokeWidth={3} aria-hidden="true" />}
                {c.asistencia && !vino(c.asistencia) && <X size={12} strokeWidth={3} aria-hidden="true" />}
                {c.asistencia ? textoAsistencia(c.asistencia) : dada ? "Sin marcar" : "Próxima"}
              </span>
            </>
          );
          return (
            <li key={c.tipo + c.id} className="hc-fila">
              {/* Un toque para lo de siempre; lo demas, abriendo la fila. */}
              {dada || c.tipo === "privada" ? (
                <>
                <details>
                  <summary className="hc-cab">{cuerpo}<ChevronDown size={16} strokeWidth={2.2} className="hc-flecha" aria-hidden="true" /></summary>
                  <form action={marcarClaseAction} className="hc-form">
                    <input type="hidden" name="tipo" value={c.tipo} />
                    <input type="hidden" name="claseId" value={c.id} />
                    <input type="hidden" name="volverA" value={volverA} />
                    {c.tipo === "privada" && <CampoTitulo inicial={c.tituloPropio} />}
                    {dada && <ElegirAsistencia actual={c.asistencia} opcional />}
                    <CampoResumen inicial={c.resumen} />
                    <BotonEnviar className="hc-btn" pendingLabel="Guardando…"><NotebookPen size={15} strokeWidth={2.3} aria-hidden="true" /> Guardar</BotonEnviar>
                  </form>
                </details>
                {dada && c.asistencia === null && (
                  <form action={marcarClaseAction} className="hc-rapido">
                    <input type="hidden" name="tipo" value={c.tipo} />
                    <input type="hidden" name="claseId" value={c.id} />
                    <input type="hidden" name="volverA" value={volverA} />
                    <BotonEnviar name="asistencia" value="asistio" className="hc-si" pendingLabel="Guardando…"><Check size={15} strokeWidth={2.8} aria-hidden="true" /> Asistió</BotonEnviar>
                    <BotonEnviar name="asistencia" value="falto" className="hc-no" pendingLabel="Guardando…"><X size={15} strokeWidth={2.8} aria-hidden="true" /> No asistió</BotonEnviar>
                    <span className="hc-pista">Más opciones: tocá la clase.</span>
                  </form>
                )}
                </>
              ) : (
                <div className="hc-cab">{cuerpo}</div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** "Cargar una clase que ya diste": la que nunca se habia agendado. */
export function FormClaseDada({ alumnaId, volverA }: { alumnaId: string; volverA: string }) {
  return (
    <form action={cargarPrivadaDadaAction} className="hc-form hc-form--suelto">
      <input type="hidden" name="alumnaId" value={alumnaId} />
      <input type="hidden" name="volverA" value={volverA} />
      <div className="hc-campo"><span>Día</span><CampoFecha name="fecha" required defaultValue="" /></div>
      <div className="hc-campo"><span>Hora <small>(España)</small></span><CampoHora name="hora" required defaultValue="" /></div>
      <label className="hc-campo">
        <span>Duración</span>
        <Desplegable name="duracion" defaultValue={String(DURACION_POR_DEFECTO)} opciones={DURACIONES.map((m) => ({ value: String(m), label: `${m} min` }))} />
      </label>
      <CampoTitulo />
      <ElegirAsistencia actual="asistio" />
      <CampoResumen />
      <BotonEnviar className="hc-btn" pendingLabel="Guardando…"><Plus size={15} strokeWidth={2.4} aria-hidden="true" /> Cargar clase</BotonEnviar>
    </form>
  );
}

const CSS = `
.hc-lista { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.hc-fila { border-radius: 18px; background: #fff; border: 1px solid var(--linea); }
.hc-cab { display: flex; align-items: center; gap: 12px; padding: 12px 14px; list-style: none; border-radius: 18px; }
summary.hc-cab { cursor: pointer; transition: background .2s; }
summary.hc-cab:hover { background: var(--crema); }
summary.hc-cab::-webkit-details-marker { display: none; }
.hc-ico { width: 34px; height: 34px; border-radius: 12px; flex-shrink: 0; display: grid; place-items: center; background: #FFF4E8; color: var(--melocoton-deep); }
.hc-txt { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.hc-titulo { font-size: 14.5px; font-weight: 900; color: var(--ink); overflow-wrap: anywhere; }
.hc-cuando { font-size: 13px; font-weight: 700; color: var(--ink); }
.hc-rapido { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 0 14px 14px 60px; }
.hc-si, .hc-no { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; padding: 0 18px; border-radius: 99px; font: inherit; font-size: 13.5px; font-weight: 800; cursor: pointer; }
.hc-si { border: 1.5px solid var(--pink); background: var(--pink); color: #fff; }
.hc-no { border: 1.5px solid var(--linea-fuerte); background: #fff; color: var(--ink); }
.hc-pista { font-size: 12.5px; color: var(--muted); }
.hc-cuando::first-letter { text-transform: uppercase; }
.hc-meta { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; font-size: 12.5px; color: var(--muted); }
.hc-meta b { color: var(--ink); }
.hc-resumen { font-size: 13px; color: var(--ink); overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.hc-chip { display: inline-flex; align-items: center; gap: 4px; flex-shrink: 0; padding: 4px 11px; border-radius: 99px; font-size: 12px; font-weight: 800; white-space: nowrap; background: var(--crema); color: var(--muted); }
.hc-chip.es-asistio { background: var(--rubor); color: var(--pink-deep); }
.hc-chip.es-falta { background: var(--melocoton); color: var(--melocoton-deep); }
.hc-flecha { flex-shrink: 0; color: var(--muted); transition: transform .3s var(--curva); }
details[open] > .hc-cab .hc-flecha { transform: rotate(180deg); }
.hc-form { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; padding: 4px 14px 14px; }
.hc-form--suelto { padding: 16px; border-radius: 20px; background: var(--crema); border: 1px solid var(--linea); }
.hc-opciones { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 8px; margin: 0; padding: 0; border: 0; }
.hc-opciones legend, .hc-campo > span { padding: 0; margin-bottom: 6px; font-size: 12.5px; font-weight: 800; color: var(--ink); }
.hc-op { position: relative; cursor: pointer; }
.hc-op input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
.hc-op span { display: inline-flex; align-items: center; min-height: 44px; padding: 0 18px; border-radius: 99px; border: 1.5px solid var(--linea-fuerte); background: #fff; font-size: 13.5px; font-weight: 800; color: var(--ink); transition: background .2s, border-color .2s; }
.hc-op input:checked + span { background: var(--pink); border-color: var(--pink); color: #fff; }
.hc-op input:focus-visible + span { outline: 3px solid rgba(230,79,85,.35); outline-offset: 2px; }
.hc-campo { display: flex; flex-direction: column; min-width: 0; }
.hc-campo--ancho { grid-column: 1 / -1; }
.hc-campo small { font-weight: 600; color: var(--muted); }
.hc-campo input[type="text"] { width: 100%; min-height: 44px; border-radius: 14px; border: 1.5px solid var(--linea-fuerte); padding: 10px 14px; font: inherit; font-size: 14px; color: var(--ink); background: #fff; outline: none; }
.hc-campo textarea { width: 100%; resize: vertical; border-radius: 14px; border: 1.5px solid var(--linea-fuerte); padding: 11px 14px; font: inherit; font-size: 14px; color: var(--ink); background: #fff; outline: none; }
.hc-campo input[type="text"]:focus, .hc-campo textarea:focus { border-color: var(--pink); box-shadow: 0 0 0 4px rgba(230,79,85,.1); }
.hc-btn { justify-self: start; display: inline-flex; align-items: center; justify-content: center; gap: 7px; height: 44px; padding: 0 20px; border-radius: 99px; border: 0; background: var(--pink); color: #fff; font: inherit; font-size: 13.5px; font-weight: 800; white-space: nowrap; }
.hc-vacio { padding: 14px 16px; border-radius: 16px; background: var(--crema); font-size: 13.5px; color: var(--muted); }
@media (max-width: 640px) {
  .hc-form { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
  .hc-cab { flex-wrap: wrap; }
  .hc-txt { flex-basis: calc(100% - 80px); }
  .hc-chip { margin-left: 46px; }
  .hc-rapido { padding-left: 14px; }
  .hc-btn { grid-column: 1 / -1; justify-self: stretch; }
}
`;
