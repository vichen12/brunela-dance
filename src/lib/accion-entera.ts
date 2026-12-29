/**
 * La respuesta de una server action se le da a Next ENTERA, no de a pedazos.
 *
 * POR QUE: con redirect() a una pagina pesada (la ficha de una alumna), Next
 * 15.5 a veces deja la transicion sin terminar: la base ya guardo, pero el
 * boton queda en "Guardando..." para siempre y la pantalla muestra lo viejo.
 * Medido el 2026-12-29 editando una privada desde la ficha: 4 de 4 colgadas
 * leyendo el cuerpo por partes, 0 de 6 con el mismo cuerpo entero. Actualizar a
 * Next 15.5.31 no alcanza (4 de 8).
 *
 * TAMBIEN AL NAVEGAR (2026-12-29): tocar una categoria de la biblioteca (misma
 * pantalla, otro ?category=) pedia los datos, llegaban en 40 ms y la pantalla
 * no cambiaba nunca. Misma causa, misma salida. El esqueleto de loading.tsx no
 * depende de esto: viene de la precarga. Las precargas y el resto de los fetch
 * no se tocan.
 */
export function esAccion(init?: { method?: string; headers?: HeadersInit }): boolean {
  return init?.method?.toUpperCase() === "POST" && !!init.headers && new Headers(init.headers).has("next-action");
}

/** Los datos de una pantalla al navegar (no la precarga). */
export function esNavegacion(init?: { method?: string; headers?: HeadersInit }): boolean {
  if (!init?.headers || (init.method ?? "GET").toUpperCase() !== "GET") return false;
  const h = new Headers(init.headers);
  return h.has("rsc") && !h.has("next-router-prefetch") && !h.has("next-router-segment-prefetch");
}

export function conAccionesEnteras(original: typeof fetch): typeof fetch {
  return async (entrada, init) => {
    const r = await original(entrada, init);
    if (!(esAccion(init) || esNavegacion(init)) || !r.body) return r;
    const cuerpo = await r.arrayBuffer();
    const entera = new Response(cuerpo, { status: r.status, statusText: r.statusText, headers: r.headers });
    // Next mira `url` y `redirected` para saber si el servidor la mando a otra
    // pantalla (al login, por ejemplo); una Response nueva los trae vacios.
    Object.defineProperty(entera, "url", { value: r.url });
    Object.defineProperty(entera, "redirected", { value: r.redirected });
    return entera;
  };
}
