"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";

/**
 * Lo que aparece solo en una pagina de oferta: los avisos de la esquina, la
 * ventana y, en el celular, la barra con el precio cuando el boton de arriba ya
 * no se ve.
 *
 * Los textos los escribe Brunela. Nada de "Maria acaba de comprar" inventado por
 * el sistema: en España es publicidad engañosa.
 */
export function FlotantesDeOferta({ avisos, cada, ventanaTitulo, ventanaTexto, ventanaEn, precio, boton, href, afuera, vista }: {
  avisos: string[]; cada: number; ventanaTitulo: string; ventanaTexto: string; ventanaEn: number;
  precio: string | null; boton: string; href: string; afuera: boolean; vista: boolean;
}) {
  const [aviso, setAviso] = useState<number | null>(null);
  const [callados, setCallados] = useState(false);
  const [ventana, setVentana] = useState(false);
  const [barra, setBarra] = useState(false);
  const dialogo = useRef<HTMLDialogElement>(null);
  const hayVentana = !!(ventanaTitulo || ventanaTexto);
  const n = avisos.length;

  // Uno a la vez: se ve 6 s, descansa, y viene el siguiente. Una sola vuelta.
  useEffect(() => {
    if (!n || callados) return;
    const relojes: number[] = [];
    for (let i = 0; i < n; i++) {
      const en = (vista ? 1 : 4) * 1000 + i * (cada + 6) * 1000;
      relojes.push(window.setTimeout(() => setAviso(i), en), window.setTimeout(() => setAviso(null), en + 6000));
    }
    return () => relojes.forEach((r) => window.clearTimeout(r));
  }, [n, cada, callados, vista]);

  // La ventana, una vez por visita.
  useEffect(() => {
    if (!hayVentana || vista) return;
    const clave = "oferta-ventana:" + window.location.pathname;
    try { if (sessionStorage.getItem(clave)) return; } catch {}
    const t = window.setTimeout(() => {
      try { sessionStorage.setItem(clave, "1"); } catch {}
      setVentana(true);
    }, ventanaEn * 1000);
    return () => window.clearTimeout(t);
  }, [hayVentana, ventanaEn, vista]);
  useEffect(() => { if (ventana) dialogo.current?.showModal(); }, [ventana]);

  useEffect(() => {
    if (vista) return;
    const el = document.getElementById("comprar");
    if (!el) return;
    const o = new IntersectionObserver(([e]) => setBarra(!e.isIntersecting && e.boundingClientRect.top < 0));
    o.observe(el);
    return () => o.disconnect();
  }, [vista]);

  const enlace = { href, ...(afuera ? { target: "_blank", rel: "noopener noreferrer" } : {}) };
  return (
    <>
      <div className={"of-avisos" + (barra ? " con-barra" : "")} role="status" aria-live="polite">
        {aviso !== null && avisos[aviso] && (
          <p key={aviso} className="of-aviso">
            <span>{avisos[aviso]}</span>
            <button type="button" onClick={() => { setAviso(null); setCallados(true); }} aria-label="Cerrar avisos"><X size={16} strokeWidth={2.2} aria-hidden="true" /></button>
          </p>
        )}
      </div>

      {barra && (
        <div className="of-fija">
          {precio && <strong>{precio}</strong>}
          <a className="of-btn of-btn--chico" {...enlace}>{boton}</a>
        </div>
      )}

      {ventana && (
        <dialog ref={dialogo} className="of-ventana" aria-label={ventanaTitulo || "Aviso"} onClose={() => setVentana(false)} onClick={(e) => { if (e.target === e.currentTarget) dialogo.current?.close(); }}>
          <div>
            <button type="button" className="of-ventana-x" onClick={() => dialogo.current?.close()} aria-label="Cerrar"><X size={20} strokeWidth={2} aria-hidden="true" /></button>
            {ventanaTitulo && <h2>{ventanaTitulo}</h2>}
            {ventanaTexto && <p>{ventanaTexto}</p>}
            <a className="of-btn" {...enlace}>{boton}</a>
          </div>
        </dialog>
      )}
    </>
  );
}
