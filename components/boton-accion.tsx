"use client";

import { useState } from "react";
import { useRefrescar } from "@/components/usar-refrescar";

export type ResultadoAccion = { ok: boolean; mensaje?: string };

const ESPERA_MAXIMA_MS = 20_000;

/**
 * Un boton que hace UNA cosa (publicar, destacar, archivar) sin <form>.
 *
 * Se libera apenas el servidor confirma, y la lista se refresca por detras
 * (usar-refrescar.ts). Si el servidor no contesta, lo dice.
 */
export function BotonAccion({
  accion, datos, children, pendingLabel, className, title, confirmar,
}: {
  accion: (fd: FormData) => Promise<ResultadoAccion>;
  datos: Record<string, string>;
  children: React.ReactNode;
  pendingLabel: string;
  className?: string;
  title?: string;
  confirmar?: string;
}) {
  const refrescar = useRefrescar();
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<ResultadoAccion | null>(null);

  async function hacer() {
    if (ocupado || (confirmar && !window.confirm(confirmar))) return;
    const fd = new FormData();
    for (const [k, v] of Object.entries(datos)) fd.set(k, v);
    setOcupado(true);
    setAviso(null);
    let reloj: number | undefined;
    try {
      const tope = new Promise<never>((_, no) => { reloj = window.setTimeout(() => no(new Error("tope")), ESPERA_MAXIMA_MS); });
      const r = await Promise.race([accion(fd), tope]);
      if (r.mensaje) setAviso(r);
      if (r.ok) refrescar();
    } catch {
      setAviso({ ok: false, mensaje: "Está tardando más de lo normal. Recargá la página para ver si quedó." });
    } finally {
      window.clearTimeout(reloj);
      setOcupado(false);
    }
  }

  return (
    <>
      <button type="button" onClick={hacer} disabled={ocupado} className={className} title={title} style={{ cursor: ocupado ? "progress" : "pointer", opacity: ocupado ? 0.65 : 1 }}>
        {ocupado ? pendingLabel : children}
      </button>
      {aviso?.mensaje && (
        <span role="status" style={{ flexBasis: "100%", fontSize: 12.5, fontWeight: 700, color: aviso.ok ? "var(--pink-deep)" : "#8A2E32" }}>{aviso.mensaje}</span>
      )}
    </>
  );
}
