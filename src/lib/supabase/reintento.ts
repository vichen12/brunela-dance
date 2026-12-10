/**
 * `fetch` para los clientes de Supabase del servidor, con UN reintento cuando
 * la base rechaza el pedido por un desfase de reloj.
 *
 * POR QUE EXISTE (2026-11-11)
 *   En los registros de produccion aparecia, cada tanto, "JWT issued at
 *   future": el servidor que firma la credencial y el que la revisa tienen
 *   relojes distintos por menos de un segundo, y el segundo la ve "emitida en
 *   el futuro". No es un problema de permisos y se va solo al instante, pero
 *   ese pedido falla: en /packs la pagina publica mostraba "todavia no hay
 *   packs" (y quedaba asi un minuto, por la cache), y en el estudio una lista
 *   llegaba vacia.
 *
 * QUE HACE
 *   Si la respuesta es un error Y el cuerpo dice "issued at future", espera un
 *   momento y repite el MISMO pedido, hasta dos veces. Cualquier otra respuesta
 *   pasa tal cual. Repetir es seguro: el pedido rechazado no llego a ejecutarse.
 */
const ESPERAS_MS = [400, 900];

/**
 * TOPE DE ESPERA (2026-12-10)
 *   `fetch` sin limite espera hasta 5 minutos a una conexion colgada: Brunela
 *   cambiaba un plan, el cambio se guardaba y el boton seguia en "Guardando…"
 *   hasta que recargaba. Una lectura se corta y se repite una vez; una
 *   escritura se corta y NO se repite (pudo haber llegado).
 *   Solo base y sesion: subir un archivo puede tardar mas con razon.
 */
export const TOPE_LECTURA_MS = 8_000;
export const TOPE_ESCRITURA_MS = 15_000;

async function fetchConTope(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = input instanceof Request ? input.url : String(input);
  if (!/\/(rest|auth)\/v1\//.test(url)) return fetch(input, init);
  const metodo = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
  const lectura = metodo === "GET" || metodo === "HEAD";
  const una = () => {
    const tope = AbortSignal.timeout(lectura ? TOPE_LECTURA_MS : TOPE_ESCRITURA_MS);
    return fetch(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, tope]) : tope });
  };
  try {
    return await una();
  } catch (e) {
    const porTope = e instanceof Error && e.name === "TimeoutError";
    if (porTope) console.warn(`[lento] supabase ${metodo} ${new URL(url).pathname}: cortado por tope`);
    if (!porTope || !lectura || init?.signal?.aborted) throw e;
    return una();
  }
}

export async function fetchConReintento(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  let respuesta = await fetchConTope(input, init);
  // Un cuerpo que es un flujo no se puede mandar dos veces.
  if (init?.body instanceof ReadableStream || input instanceof Request) return respuesta;

  for (const espera of ESPERAS_MS) {
    if (respuesta.ok || respuesta.status >= 500) return respuesta;
    const texto = await respuesta.clone().text().catch(() => "");
    if (!/issued at future/i.test(texto)) return respuesta;
    await new Promise((r) => setTimeout(r, espera));
    respuesta = await fetchConTope(input, init);
  }
  return respuesta;
}
