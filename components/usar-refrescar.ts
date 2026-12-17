"use client";

import { useCallback, useEffect, useRef, useTransition } from "react";
import { useRouter } from "next/navigation";

/** Si la lista no llega en este tiempo, se recarga la pagina entera. */
const ESPERA_MS = 8_000;

/**
 * Refresca la pantalla DESPUES de guardar, por detras.
 *
 * Con revalidatePath o redirect, la respuesta de una action trae la pantalla
 * vuelta a armar y el boton sigue en "Publicando…" hasta que termina; a veces
 * no terminaba nunca y habia que recargar a mano. Asi el boton se libera al
 * confirmar el guardado, y si el refresco se traba, la recarga la hace esto.
 */
export function useRefrescar() {
  const router = useRouter();
  const [refrescando, empezar] = useTransition();
  const reloj = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!refrescando) return;
    reloj.current = window.setTimeout(() => window.location.reload(), ESPERA_MS);
    return () => window.clearTimeout(reloj.current);
  }, [refrescando]);

  return useCallback(() => empezar(() => router.refresh()), [router]);
}
