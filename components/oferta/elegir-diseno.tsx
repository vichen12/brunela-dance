"use client";

import { Check } from "lucide-react";
import { PaginaOferta } from "@/components/oferta/pagina-oferta";
import { contenidoMuestra, PRODUCTO_MUESTRA } from "@/components/oferta/muestra";
import { DISENOS } from "@/src/features/ofertas/reglas";

/** Los diez diseños, cada uno dibujado de verdad en chico (no son capturas: no envejecen). */
export function ElegirDiseno({ name, valor, onCambio }: { name?: string; valor?: string; onCambio?: (slug: string) => void }) {
  return (
    <div className="edi" role="radiogroup" aria-label="Diseño">
      <style>{CSS}</style>
      {DISENOS.map((d, i) => (
        <label key={d.slug} className="edi-op">
          <input
            type="radio" name={name ?? "diseno-editor"} value={d.slug}
            {...(onCambio ? { checked: valor === d.slug, onChange: () => onCambio(d.slug) } : { defaultChecked: i === 0 })}
          />
          <span className="edi-marco" aria-hidden="true" inert>
            <span className="edi-pagina"><PaginaOferta contenido={contenidoMuestra(d.slug)} producto={PRODUCTO_MUESTRA} vista /></span>
            <span className="edi-ok"><Check size={14} strokeWidth={3} /></span>
          </span>
          <strong>{d.nombre}</strong>
          <small>{d.para}</small>
        </label>
      ))}
    </div>
  );
}

const CSS = `
.edi { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 18px 14px; }
.edi-op { position: relative; display: flex; flex-direction: column; gap: 2px; cursor: pointer; min-width: 0; }
.edi-op input { position: absolute; opacity: 0; width: 1px; height: 1px; }
.edi-marco { position: relative; display: block; aspect-ratio: 3 / 4; margin-bottom: 8px; border-radius: 18px; overflow: hidden; container-type: inline-size; box-shadow: 0 0 0 1px var(--linea); transition: box-shadow .2s; }
.edi-pagina { position: absolute; left: 0; top: 0; display: block; width: 390px; height: 1000px; overflow: hidden; transform-origin: 0 0; transform: scale(calc(100cqw / 390px)); pointer-events: none; }
.edi .of--escenario .of-hero { min-height: 520px; padding-top: 90px; }
.edi-op:hover .edi-marco { box-shadow: 0 0 0 2px var(--pink-line); }
.edi-op input:checked + .edi-marco { box-shadow: 0 0 0 3px var(--pink); }
.edi-op input:focus-visible + .edi-marco { outline: 3px solid var(--pink); outline-offset: 5px; }
.edi-ok { position: absolute; right: 8px; top: 8px; display: none; place-items: center; width: 26px; height: 26px; border-radius: 50%; background: var(--pink); color: #fff; }
.edi-op input:checked + .edi-marco .edi-ok { display: grid; }
.edi-op > strong { font-size: 14px; font-weight: 800; color: var(--ink); }
.edi-op > small { font-size: 12.5px; line-height: 1.4; color: var(--muted); }
`;
