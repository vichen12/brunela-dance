"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { useRefrescar } from "@/components/usar-refrescar";
import { Desplegable } from "@/components/desplegable";
import { updateProfileAdminAction } from "@/src/features/admin/actions";

/**
 * "Editar accesos" de una alumna: plan, nivel, onboarding y admin.
 *
 * Con onSubmit y no con <form action>: el boton se libera apenas el servidor
 * confirma que guardo, y la lista se refresca por detras. Y si el servidor no
 * contesta, a los 20 segundos lo dice en vez de quedarse en "Guardando…".
 */

const ESPERA_MAXIMA_MS = 20_000;

export function EditarAccesos({ alumna }: {
  alumna: { id: string; membership_tier: string; technical_level: string | null; onboarding_completed: boolean; is_admin: boolean };
}) {
  const refrescar = useRefrescar();
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; mensaje: string } | null>(null);

  async function guardar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (guardando) return;
    const datos = new FormData(e.currentTarget);
    setGuardando(true);
    setAviso(null);
    let reloj: number | undefined;
    try {
      const tope = new Promise<never>((_, no) => { reloj = window.setTimeout(() => no(new Error("tope")), ESPERA_MAXIMA_MS); });
      const r = await Promise.race([updateProfileAdminAction(datos), tope]);
      setAviso(r);
      if (r.ok) refrescar();
    } catch {
      setAviso({ ok: false, mensaje: "Está tardando más de lo normal. Recargá la página para ver si se guardó." });
    } finally {
      window.clearTimeout(reloj);
      setGuardando(false);
    }
  }

  return (
    <form onSubmit={guardar} className="au-form">
      <input name="profileId" type="hidden" value={alumna.id} />
      <label className="au-campo">
        <span>Plan</span>
        <Desplegable defaultValue={alumna.membership_tier} name="membershipTier" opciones={[
          { value: "none", label: "Sin plan" },
          { value: "corps_de_ballet", label: "Corps de Ballet" },
          { value: "solista", label: "Solista" },
          { value: "principal", label: "Principal" },
        ]} />
      </label>
      <label className="au-campo">
        <span>Nivel técnico</span>
        <Desplegable defaultValue={alumna.technical_level ?? undefined} name="technicalLevel" opciones={[
          { value: "principiante", label: "Principiante" },
          { value: "intermedio", label: "Intermedio" },
          { value: "avanzado", label: "Avanzado" },
          { value: "profesional", label: "Profesional" },
          { value: "maestro", label: "Maestro" },
        ]} />
      </label>
      <label className="pf-switch au-switch">
        <input defaultChecked={alumna.onboarding_completed} name="onboardingCompleted" type="checkbox" role="switch" />
        <span className="pf-switch-pista" aria-hidden="true"><span /></span>
        <span className="pf-switch-txt">Onboarding completo</span>
      </label>
      <label className="pf-switch au-switch">
        <input defaultChecked={alumna.is_admin} name="isAdmin" type="checkbox" role="switch" />
        <span className="pf-switch-pista" aria-hidden="true"><span /></span>
        <span className="pf-switch-txt">Es admin <small>entra al panel</small></span>
      </label>
      <button type="submit" className="pf-guardar au-guardar" disabled={guardando} style={{ opacity: guardando ? 0.65 : 1 }}>
        <Check size={16} strokeWidth={2.4} aria-hidden="true" /> {guardando ? "Guardando…" : "Guardar"}
      </button>
      {aviso && (
        <p role="status" style={{ gridColumn: "1 / -1", margin: 0, fontSize: 13.5, fontWeight: 800, color: aviso.ok ? "var(--pink-deep)" : "#8A2E32" }}>
          {aviso.mensaje}
        </p>
      )}
    </form>
  );
}
