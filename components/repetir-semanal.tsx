"use client";

import { useState } from "react";
import { SelectorMultiple } from "@/components/selector-multiple";
import { DIAS_SEMANA } from "@/src/features/studio/series-privadas-reglas";

/** "Repetir todas las semanas" al agendar una sesion privada. */
export function RepetirSemanal() {
  const [repite, setRepite] = useState(false);
  return (
    <div className="spa-campo spa-campo--ancho">
      <label className="pf-switch">
        <input type="checkbox" role="switch" name="repetir" value="semanal" checked={repite} onChange={(e) => setRepite(e.target.checked)} />
        <span className="pf-switch-pista" aria-hidden="true"><span /></span>
        <span className="pf-switch-txt">Repetir todas las semanas <small>hasta que vos la frenes</small></span>
      </label>
      {repite && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 8 }}>
          <span style={{ fontSize: 12.5, fontWeight: 800, color: "var(--ink)" }}>¿Qué más días, a la misma hora? <small>(el de arriba ya cuenta)</small></span>
          <SelectorMultiple name="dias" opciones={DIAS_SEMANA} />
          <p className="spa-ayuda" style={{ flex: "none", margin: 0 }}>La mañana de cada sesión le llega un correo. Si otro día es a otra hora, agendala aparte.</p>
        </div>
      )}
    </div>
  );
}
