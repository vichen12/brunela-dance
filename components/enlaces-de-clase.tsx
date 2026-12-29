"use client";

import { useState } from "react";
import { Link2, Music2, Play, Plus, Trash2 } from "lucide-react";
import { MAXIMO_DE_ENLACES, limpiarEnlace, sitioDe, type EnlaceDeClase } from "@/src/features/studio/enlaces-de-clase";

const ICONO = { musica: Music2, video: Play, otro: Link2 } as const;

/** Para Brunela: pegar enlaces a la clase. Viaja como JSON en un campo oculto. */
export function EnlacesEditor({ name, inicial = [] }: { name: string; inicial?: EnlaceDeClase[] }) {
  const [filas, setFilas] = useState<EnlaceDeClase[]>(inicial);
  const poner = (i: number, x: Partial<EnlaceDeClase>) => setFilas((f) => f.map((e, j) => (j === i ? { ...e, ...x } : e)));

  return (
    <div className="enl">
      <style>{CSS_EDITOR}</style>
      <input type="hidden" name={name} value={JSON.stringify(filas.filter((f) => f.url.trim()))} />
      <p className="enl-tit">Enlaces <small>opcional</small></p>
      <p className="enl-ayuda">La playlist de Spotify, un video de YouTube o lo que le sume a la clase. Lo ve quien puede ver la clase, debajo del video.</p>
      {filas.map((f, i) => {
        const url = limpiarEnlace(f.url);
        const sitio = url ? sitioDe(url) : null;
        const Icono = ICONO[sitio?.tipo ?? "otro"];
        const mal = Boolean(f.url.trim()) && !url;
        return (
          <div key={i} className="enl-fila">
            <span className="enl-ico" aria-hidden="true"><Icono size={17} strokeWidth={2.2} /></span>
            <div className="enl-campos">
              <input value={f.url} inputMode="url" autoCapitalize="none" spellCheck={false} placeholder="Pegá el enlace" aria-label={`Enlace ${i + 1}`} aria-invalid={mal || undefined} onChange={(e) => poner(i, { url: e.target.value })} />
              <input value={f.titulo} maxLength={120} placeholder="Título, por ejemplo: Música de la clase" aria-label={`Título del enlace ${i + 1}`} onChange={(e) => poner(i, { titulo: e.target.value })} />
              {mal ? <small className="enl-mal">Eso no parece un enlace, así que no se va a guardar.</small> : sitio && <small>{sitio.nombre}{sitio.incrustado ? ": se abre ahí mismo, sin salir de la clase." : ": se abre en otra pestaña."}</small>}
            </div>
            <button type="button" onClick={() => setFilas(filas.filter((_, j) => j !== i))} aria-label={`Quitar el enlace ${i + 1}`}><Trash2 size={16} strokeWidth={2.2} aria-hidden="true" /></button>
          </div>
        );
      })}
      {filas.length < MAXIMO_DE_ENLACES && (
        <button type="button" className="ad-btn" onClick={() => setFilas([...filas, { titulo: "", url: "" }])}><Plus size={15} strokeWidth={2.2} aria-hidden="true" /> Agregar enlace</button>
      )}
    </div>
  );
}

/**
 * Para la alumna. Spotify y YouTube se abren en la misma ficha, pero recien al
 * tocar: asi la clase no carga mas lento ni entran cookies ajenas sin pedirlo.
 */
export function EnlacesDeClase({ enlaces }: { enlaces: EnlaceDeClase[] }) {
  const [abierto, setAbierto] = useState<string | null>(null);
  return (
    <ul className="env">
      <style>{CSS_VISTA}</style>
      {enlaces.map((e) => {
        const s = sitioDe(e.url);
        const Icono = ICONO[s.tipo];
        const titulo = e.titulo || (s.tipo === "musica" ? "Música para la clase" : s.tipo === "video" ? "Video" : s.nombre);
        const dentro = <><span className="env-ico" aria-hidden="true"><Icono size={18} strokeWidth={2.2} /></span><span className="env-txt"><strong>{titulo}</strong><small>{s.nombre}</small></span></>;
        const viendo = abierto === e.url && s.incrustado;
        return (
          <li key={e.url}>
            {s.incrustado
              ? <button type="button" className="env-fila" aria-expanded={Boolean(viendo)} onClick={() => setAbierto(viendo ? null : e.url)}>{dentro}<span className="env-hacer">{viendo ? "Cerrar" : s.tipo === "musica" ? "Escuchar" : "Ver"}</span></button>
              : <a className="env-fila" href={e.url} target="_blank" rel="noopener noreferrer">{dentro}<span className="env-hacer">Abrir</span></a>}
            {viendo && (
              <div className="env-marco">
                <iframe src={s.incrustado!} title={titulo} style={s.alto ? { height: s.alto } : { aspectRatio: "16 / 9" }} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />
                <a href={e.url} target="_blank" rel="noopener noreferrer">Abrir en {s.nombre}</a>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

const CSS_EDITOR = `
.enl { display: flex; flex-direction: column; align-items: flex-start; gap: 10px; }
.enl-tit { font-size: 15px; font-weight: 800; color: var(--ink); }
.enl-tit small { margin-left: 4px; font-size: 12.5px; font-weight: 700; color: var(--muted); }
.enl-ayuda { font-size: 13px; line-height: 1.5; color: var(--muted); }
.enl-fila { width: 100%; display: flex; align-items: flex-start; gap: 10px; padding: 12px; border-radius: 18px; background: var(--crema); border: 1px solid var(--linea); }
.enl-ico { flex: none; width: 38px; height: 38px; margin-top: 4px; display: grid; place-items: center; border-radius: 50%; background: var(--rubor); color: var(--pink-deep); }
.enl-campos { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 8px; }
.enl-campos input { width: 100%; min-height: 46px; padding: 10px 14px; border-radius: 14px; border: 1.5px solid var(--linea-fuerte); background: #fff; font: inherit; font-size: 14.5px; color: var(--ink); }
.enl-campos input:focus { outline: none; border-color: var(--pink); box-shadow: 0 0 0 4px rgba(230,79,85,.1); }
.enl-campos small { font-size: 12.5px; color: var(--muted); }
.enl-campos .enl-mal { color: var(--pink-deep); font-weight: 700; }
.enl-fila > button { flex: none; width: 44px; height: 44px; display: grid; place-items: center; border: 0; border-radius: 50%; background: none; color: var(--pink-deep); cursor: pointer; }
.enl-fila > button:hover { background: var(--rubor); }
`;
const CSS_VISTA = `
.env { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
.env-fila { width: 100%; display: flex; align-items: center; gap: 13px; padding: 12px 14px; border-radius: 18px; border: 1px solid var(--linea); background: #fff; color: var(--ink); font: inherit; text-align: left; text-decoration: none; cursor: pointer; transition: background .2s, border-color .2s; }
.env-fila:hover { background: var(--rubor); border-color: var(--pink-line); }
.env-fila:focus-visible { outline: 2px solid var(--pink); outline-offset: 3px; }
.env-ico { flex: none; width: 42px; height: 42px; display: grid; place-items: center; border-radius: 50%; background: var(--rubor); color: var(--pink-deep); }
.env-txt { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.env-txt strong { font-size: 15px; font-weight: 800; overflow-wrap: anywhere; }
.env-txt small { font-size: 13px; color: var(--muted); }
.env-hacer { font-size: 13.5px; font-weight: 800; color: var(--pink-deep); }
.env-marco { margin-top: 10px; }
.env-marco iframe { display: block; width: 100%; border: 0; border-radius: 14px; background: var(--rubor); }
.env-marco a { display: inline-block; margin-top: 4px; padding: 10px 2px; font-size: 13px; font-weight: 700; color: var(--pink-deep); }
`;
