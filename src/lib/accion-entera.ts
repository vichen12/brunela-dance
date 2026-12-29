/**
 * La respuesta de una server action se le da a Next ENTERA, no de a pedazos.
 *
 * POR QUE: con redirect() a una pagina pesada (la ficha de una alumna), Next
 * 15.5 a veces deja la transicion sin terminar: la base ya guardo, pero el
 * boton queda en "Guardando..." para siempre y la pantalla muestra lo viejo.
 * Medido el 2026-12-29 editando una privada desde la ficha: 4 de 4 colgadas
 * leyendo el cuerpo por partes, 0 de 6 con el mismo cuerpo entero. Actualizar a
 * Next 15.5.31 no alcanza (4 de 8). Solo toca los POST con cabecera
 * `next-action`; navegar y cargar datos siguen llegando de a partes.
 */
export function esAccion(init?: { method?: string; headers?: HeadersInit }): boolean {
  return init?.method?.toUpperCase() === "POST" && !!init.headers && new Headers(init.headers).has("next-action");
}

export function conAccionesEnteras(original: typeof fetch): typeof fetch {
  return async (entrada, init) => {
    const r = await original(entrada, init);
    if (!esAccion(init) || !r.body) return r;
    const cuerpo = await r.arrayBuffer();
    return new Response(cuerpo, { status: r.status, statusText: r.statusText, headers: r.headers });
  };
}
