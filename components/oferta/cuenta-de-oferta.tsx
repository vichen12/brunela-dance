"use client";

import { useEffect, useState } from "react";

/**
 * Dias, horas, minutos y segundos. Arranca vacia: la hora del servidor y la del
 * celular no coinciden (hidratacion). Al llegar a cero desaparece: nada de
 * relojes que vuelven a empezar.
 */
export function CuentaDeOferta({ hasta }: { hasta: string }) {
  const [resta, setResta] = useState<number | null>(null);
  useEffect(() => {
    const fin = Date.parse(hasta);
    const tic = () => setResta(Math.max(0, fin - Date.now()));
    tic();
    const t = window.setInterval(tic, 1000);
    return () => window.clearInterval(t);
  }, [hasta]);

  if (resta === 0) return null;
  const s = Math.floor((resta ?? 0) / 1000);
  const partes: [number, string][] = [[Math.floor(s / 86400), "días"], [Math.floor((s % 86400) / 3600), "horas"], [Math.floor((s % 3600) / 60), "min"], [s % 60, "seg"]];
  return (
    <div className="of-cuenta" role="timer" aria-label="Tiempo que queda" style={{ visibility: resta === null ? "hidden" : undefined }}>
      {partes.map(([n, que]) => <span key={que}><b>{String(n).padStart(2, "0")}</b>{que}</span>)}
    </div>
  );
}
