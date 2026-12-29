"use server";

import { legible } from "@/src/features/admin/mensaje-legible";
import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { medir } from "@/src/lib/medir";
import { normalizarPlanes } from "@/src/features/studio/planes-de-sesion";
import { CLAVE_PLANES_PRIVADAS } from "@/src/features/studio/sesiones-privadas-config";
import { requireAdmin } from "@/src/features/auth/guards";
import { createSupabaseAdminClient } from "@/src/lib/supabase/admin";
import { avisoDelCorreo, enviarPrivadaAgendada } from "@/src/features/correos/disparadores";
import { escribirleALaAlumna } from "@/src/features/admin/chat-directo";
import { crearSesionesDeSeries, esFaltaDeSeries, leerSeries } from "@/src/features/admin/series-privadas";
import {
  AVISO_FALTA_MIGRACION_SERIES, COLUMNAS_SERIE, diasElegidos, diasEnTexto, diasYaRepetidos, mensajeSerieAgendada, mensajeSerieEnlace, mensajeSerieTerminada, sesionesDeSerie,
  type SeriePrivada,
} from "@/src/features/studio/series-privadas-reglas";
import { AVISO_FALTA_MIGRACION_REGISTRO, limpiarTitulo } from "@/src/features/studio/asistencia-reglas";
import { detectarProveedor, validarEnlace } from "@/src/features/studio/enlace-clase";
import {
  AVISO_FALTA_MIGRACION_PRIVADAS, choqueDeHorario, esFaltaDeTabla, fechaHoraLarga, mensajeAgendada, mensajeCambio, mensajeCancelada, validarAgenda,
} from "@/src/features/studio/sesiones-privadas-reglas";

/**
 * Agendar, cambiar y cancelar sesiones privadas 1 a 1.
 *
 * requireAdmin() va PRIMERO en cada una: una server action es un endpoint POST
 * publico y estas escriben con service_role, que saltea RLS (trampa 4). La
 * tabla no tiene NINGUNA policy de escritura: este archivo es el unico camino.
 *
 * Cada cambio que la alumna tiene que saber se lo cuenta por el chat privado.
 * Si el mensaje falla, la sesion igual queda guardada y se avisa: deshacer una
 * cita por un chat caido seria peor.
 */

const UUID = z.string().uuid();

/** Solo se vuelve a pantallas del panel que muestran sesiones privadas. */
function volverA(fd: FormData) {
  const v = String(fd.get("volverA") ?? "");
  const ok = /^\/admin\/(users\/[0-9a-f-]{36}|sesiones-privadas|calendario)(\?[^#]*)?(#[\w-]+)?$/i.test(v);
  return ok ? v : "/admin/sesiones-privadas";
}

/** Agrega ?success= o ?error= respetando lo que ya traiga la URL y el ancla. */
function ir(base: string, clave: "success" | "error", texto: string): never {
  const [sinAncla, ancla] = base.split("#");
  const sep = sinAncla.includes("?") ? "&" : "?";
  redirect(`${sinAncla}${sep}${clave}=${encodeURIComponent(texto)}${ancla ? "#" + ancla : "#privadas"}` as never);
}

function datos(fd: FormData) {
  return {
    fecha: String(fd.get("fecha") ?? ""),
    hora: String(fd.get("hora") ?? ""),
    duracion: String(fd.get("duracion") ?? ""),
    enlace: String(fd.get("enlace") ?? ""),
    nota: String(fd.get("nota") ?? ""),
  };
}

/**
 * El motivo para no agendar ahi, o null. Sin esto, tocar dos veces "Agendar" (o
 * agendar suelta una que ya venia de una repeticion) dejaba la sesion duplicada
 * en recordatorios, calendario y el lado de la alumna.
 */
async function motivoDeChoque(
  db: ReturnType<typeof createSupabaseAdminClient>, alumnaId: string, startsAt: string, duracion: number, menosId?: string,
): Promise<string | null> {
  const ini = Date.parse(startsAt);
  let c = db.from("sesiones_privadas").select("alumna_id, starts_at, duracion_minutos")
    .eq("alumna_id", alumnaId).eq("estado", "agendada")
    .gte("starts_at", new Date(ini - 240 * 60000).toISOString())
    .lt("starts_at", new Date(ini + duracion * 60000).toISOString());
  if (menosId) c = c.neq("id", menosId);
  const { data, error } = await c;
  if (error) return esFaltaDeTabla(error) ? AVISO_FALTA_MIGRACION_PRIVADAS : legible(error);
  const choque = choqueDeHorario({ alumna_id: alumnaId, starts_at: startsAt, duracion_minutos: duracion }, data ?? []);
  return choque ? yaTieneUna(choque.starts_at) : null;
}

/**
 * El titulo de la clase vive en clases_registro (solo lo ve Brunela). Devuelve
 * el motivo si no se pudo guardar; la sesion ya quedo bien igual.
 */
async function guardarTitulo(db: ReturnType<typeof createSupabaseAdminClient>, privadaId: string, alumnaId: string, fd: FormData, userId: string): Promise<string | null> {
  if (!fd.has("titulo")) return null;
  const titulo = limpiarTitulo(fd.get("titulo"));
  if (!titulo) {
    // Borrar el titulo de una que lo tenia; si no hay registro, no hay nada que hacer.
    const { error } = await db.from("clases_registro").update({ titulo: null, updated_by: userId }).eq("privada_id", privadaId).not("titulo", "is", null);
    return error && !esFaltaDeTabla(error) ? legible(error) : null;
  }
  const { error } = await db.from("clases_registro").upsert({ privada_id: privadaId, alumna_id: alumnaId, titulo, updated_by: userId }, { onConflict: "privada_id" });
  return error ? (esFaltaDeTabla(error) ? AVISO_FALTA_MIGRACION_REGISTRO : legible(error)) : null;
}

const yaTieneUna = (iso: string) => `Ya tiene una sesión privada el ${fechaHoraLarga(iso)}. Editá o cancelá esa en vez de agendar otra encima.`;

/** Dos envios a la vez pasan el control de arriba; ahi frena el indice unico. */
const esRepetida = (e: { code?: string }) => e.code === "23505";

function revalidar(alumnaId: string) {
  revalidatePath(`/admin/users/${alumnaId}`);
  revalidatePath("/admin/sesiones-privadas");
  revalidatePath("/admin/calendario");
  revalidatePath("/admin");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/sesiones-privadas");
  revalidatePath("/dashboard/chat");
}

/**
 * Que planes traen sesiones privadas (por defecto, solo Principal). Es la
 * lista de "Agendar" y el menu de la alumna; no es un permiso de la base.
 */
export async function guardarPlanesPrivadasAction(fd: FormData) {
  const { user } = await requireAdmin();
  const planes = normalizarPlanes(fd.getAll("planes"));
  if (planes.length === 0) ir("/admin/sesiones-privadas#config", "error", "Elegí al menos un plan.");
  const db = createSupabaseAdminClient();
  const { error } = await db.from("site_settings").upsert({
    setting_key: CLAVE_PLANES_PRIVADAS,
    category: "sesiones_privadas",
    value: { planes },
    description: "Planes que traen sesiones privadas. src/features/studio/sesiones-privadas-config.ts",
    is_public: false,
    updated_by: user.id,
    updated_at: new Date().toISOString(),
  }, { onConflict: "setting_key" });
  if (error) ir("/admin/sesiones-privadas#config", "error", legible(error));
  revalidatePath("/admin/sesiones-privadas");
  revalidatePath("/dashboard", "layout");
  ir("/admin/sesiones-privadas#config", "success", "Listo: guardé qué planes tienen sesiones privadas.");
}

export async function agendarSesionPrivadaAction(fd: FormData) {
  const { user } = await requireAdmin();
  const destino = volverA(fd);
  const alumnaId = String(fd.get("alumnaId") ?? "");
  if (!UUID.safeParse(alumnaId).success) ir(destino, "error", "Elegí a la alumna.");

  const v = validarAgenda(datos(fd));
  if ("fallo" in v) ir(destino, "error", v.fallo);

  const db = createSupabaseAdminClient();

  // Todas las semanas: una serie por dia elegido (tres dias = tres series, y
  // cada una se frena por separado).
  if (fd.get("repetir") === "semanal") {
    const { fecha, hora } = datos(fd);
    const pedidos = diasElegidos(fd.getAll("dias").map(String), fecha.trim());
    const repetidos = diasYaRepetidos(pedidos, hora.trim(), v.ok.duracion, (await leerSeries(db, { alumnaId })) ?? []);
    const dias = pedidos.filter((d) => !repetidos.includes(d));
    if (dias.length === 0) ir(destino, "error", `Ya tiene una sesión que se repite ${diasEnTexto(repetidos)} en ese horario.`);
    const { data: series, error: errSerie } = await db.from("sesiones_privadas_series").insert(dias.map((dia) => ({
      alumna_id: alumnaId,
      dia_semana: dia,
      hora: hora.trim(),
      desde: fecha.trim(),
      duracion_minutos: v.ok.duracion,
      enlace: v.ok.enlace,
      proveedor: v.ok.proveedor,
      nota: v.ok.nota,
      created_by: user.id,
    }))).select(COLUMNAS_SERIE);
    if (errSerie) ir(destino, "error", esFaltaDeSeries(errSerie) ? AVISO_FALTA_MIGRACION_SERIES : esRepetida(errSerie) ? "Esa repetición ya estaba agendada." : legible(errSerie));

    let falloCrear: string | null = null;
    try { await crearSesionesDeSeries(db, (series ?? []) as SeriePrivada[], user.id); }
    catch (e) { falloCrear = (e as Error).message; }
    // La primera de verdad: "desde" puede caer en un dia que no se repite.
    const primera = ((series ?? []) as SeriePrivada[]).flatMap((s) => sesionesDeSerie(s, Date.now()).slice(0, 1).map((x) => ({ id: s.id, inicio: x.startsAt })))
      .sort((a, b) => Date.parse(a.inicio) - Date.parse(b.inicio))[0];
    const [falloChat, correo] = await Promise.all([
      medir("agendar semanal: aviso por chat", escribirleALaAlumna(db, user.id, alumnaId, mensajeSerieAgendada(dias, hora.trim(), !!v.ok.enlace))),
      primera ? enviarPrivadaAgendada(db, alumnaId, { ...primera, conEnlace: !!v.ok.enlace, semanal: diasEnTexto(dias) }) : null,
    ]);
    revalidar(alumnaId);
    if (falloCrear) ir(destino, "error", "La repetición quedó guardada, pero las sesiones van a aparecer recién mañana: " + falloCrear);
    if (falloChat) ir(destino, "error", "Las sesiones quedaron agendadas, pero no se le pudo avisar por el chat: " + falloChat);
    ir(destino, "success", `Listo: todos ${diasEnTexto(dias)} a las ${hora.trim()}. Le avisamos por su chat privado.` + (correo ? avisoDelCorreo(correo) : "") +
      (repetidos.length ? ` (${diasEnTexto(repetidos)} ya estaban agendados.)` : ""));
  }

  const choque = await motivoDeChoque(db, alumnaId, v.ok.startsAt, v.ok.duracion);
  if (choque) ir(destino, "error", choque);

  const { data: creada, error } = await db.from("sesiones_privadas").insert({
    alumna_id: alumnaId,
    starts_at: v.ok.startsAt,
    duracion_minutos: v.ok.duracion,
    enlace: v.ok.enlace,
    proveedor: v.ok.proveedor,
    nota: v.ok.nota,
    estado: "agendada",
    created_by: user.id,
  }).select("id").single<{ id: string }>();
  if (error) ir(destino, "error", esFaltaDeTabla(error) ? AVISO_FALTA_MIGRACION_PRIVADAS : esRepetida(error) ? yaTieneUna(v.ok.startsAt) : legible(error));

  const falloTitulo = await guardarTitulo(db, creada.id, alumnaId, fd, user.id);
  const [fallo, correo] = await Promise.all([
    medir("agendar privada: aviso por chat", escribirleALaAlumna(db, user.id, alumnaId, mensajeAgendada(v.ok.startsAt, !!v.ok.enlace))),
    enviarPrivadaAgendada(db, alumnaId, { id: creada.id, inicio: v.ok.startsAt, conEnlace: !!v.ok.enlace }),
  ]);
  revalidar(alumnaId);
  if (fallo) ir(destino, "error", "La sesión quedó agendada, pero no se le pudo avisar por el chat: " + fallo);
  if (falloTitulo) ir(destino, "error", "La sesión quedó agendada y le avisamos, pero el título no se guardó: " + falloTitulo);
  ir(destino, "success", "Sesión agendada. Le avisamos por su chat privado." + avisoDelCorreo(correo));
}

export async function editarSesionPrivadaAction(fd: FormData) {
  const { user } = await requireAdmin();
  const destino = volverA(fd);
  const id = String(fd.get("id") ?? "");
  if (!UUID.safeParse(id).success) ir(destino, "error", "No se encontró la sesión.");

  const db = createSupabaseAdminClient();
  const { data: actual, error: errLeer } = await db
    .from("sesiones_privadas").select("id, alumna_id, starts_at, enlace, estado").eq("id", id).maybeSingle();
  if (errLeer) ir(destino, "error", esFaltaDeTabla(errLeer) ? AVISO_FALTA_MIGRACION_PRIVADAS : errLeer.message);
  if (!actual) ir(destino, "error", "No se encontró la sesión.");
  if (actual.estado === "cancelada") ir(destino, "error", "Esa sesión está cancelada. Agendá una nueva.");

  // Una sesion que ya paso se puede editar (la nota, el enlace) sin que la
  // fecha tenga que ser futura.
  const v = validarAgenda(datos(fd), { permitirPasado: true });
  if ("fallo" in v) ir(destino, "error", v.fallo);
  const cambioFecha = new Date(actual.starts_at).getTime() !== new Date(v.ok.startsAt).getTime();
  if (cambioFecha && Date.parse(v.ok.startsAt) + v.ok.duracion * 60000 <= Date.now()) {
    ir(destino, "error", "La nueva fecha ya pasó. Elegí un día y una hora que todavía no hayan llegado.");
  }

  // Solo al mover: una que ya estaba repetida se tiene que poder editar igual.
  const choque = cambioFecha ? await motivoDeChoque(db, actual.alumna_id as string, v.ok.startsAt, v.ok.duracion, id) : null;
  if (choque) ir(destino, "error", choque);

  const { error } = await db.from("sesiones_privadas").update({
    starts_at: v.ok.startsAt,
    duracion_minutos: v.ok.duracion,
    enlace: v.ok.enlace,
    proveedor: v.ok.proveedor,
    nota: v.ok.nota,
  }).eq("id", id);
  if (error) ir(destino, "error", esRepetida(error) ? yaTieneUna(v.ok.startsAt) : legible(error));

  const falloTitulo = await guardarTitulo(db, id, actual.alumna_id as string, fd, user.id);
  const enlaceNuevo = !!v.ok.enlace && v.ok.enlace !== actual.enlace;
  const futura = Date.parse(v.ok.startsAt) + v.ok.duracion * 60000 > Date.now();
  const texto = futura ? mensajeCambio(v.ok.startsAt, cambioFecha, enlaceNuevo) : null;
  const fallo = texto ? await escribirleALaAlumna(db, user.id, actual.alumna_id as string, texto) : null;
  revalidar(actual.alumna_id as string);
  if (fallo) ir(destino, "error", "Los cambios se guardaron, pero no se le pudo avisar por el chat: " + fallo);
  if (falloTitulo) ir(destino, "error", "Los cambios se guardaron, pero el título no: " + falloTitulo);
  ir(destino, "success", texto ? "Cambios guardados. Le avisamos por su chat privado." : "Cambios guardados.");
}

export async function cancelarSesionPrivadaAction(fd: FormData) {
  const { user } = await requireAdmin();
  const destino = volverA(fd);
  const id = String(fd.get("id") ?? "");
  if (!UUID.safeParse(id).success) ir(destino, "error", "No se encontró la sesión.");

  const db = createSupabaseAdminClient();
  const { data: actual, error: errLeer } = await db
    .from("sesiones_privadas").select("id, alumna_id, starts_at, duracion_minutos, estado").eq("id", id).maybeSingle();
  if (errLeer) ir(destino, "error", esFaltaDeTabla(errLeer) ? AVISO_FALTA_MIGRACION_PRIVADAS : errLeer.message);
  if (!actual) ir(destino, "error", "No se encontró la sesión.");
  if (actual.estado === "cancelada") ir(destino, "success", "Esa sesión ya estaba cancelada.");

  // Se marca, no se borra: queda el rastro y el X/2 del mes deja de contarla.
  const { error } = await db.from("sesiones_privadas").update({ estado: "cancelada" }).eq("id", id);
  if (error) ir(destino, "error", legible(error));

  // Solo se avisa si todavia no paso: cancelar una de la semana pasada es
  // ordenar la agenda, no una noticia para ella.
  const futura = new Date(actual.starts_at).getTime() + Number(actual.duracion_minutos) * 60000 > Date.now();
  const fallo = futura ? await escribirleALaAlumna(db, user.id, actual.alumna_id as string, mensajeCancelada(actual.starts_at as string)) : null;
  revalidar(actual.alumna_id as string);
  if (fallo) ir(destino, "error", "La sesión quedó cancelada, pero no se le pudo avisar por el chat: " + fallo);
  ir(destino, "success", futura ? "Sesión cancelada. Le avisamos por su chat privado." : "Sesión cancelada.");
}

/** "Dejar de repetir": frena la serie y cancela las que todavia no pasaron. */
export async function frenarSeriePrivadaAction(fd: FormData) {
  const { user } = await requireAdmin();
  const destino = volverA(fd);
  const id = String(fd.get("id") ?? "");
  if (!UUID.safeParse(id).success) ir(destino, "error", "No se encontró la repetición.");

  const db = createSupabaseAdminClient();
  const { data: serie, error } = await db.from("sesiones_privadas_series").update({ activa: false }).eq("id", id).eq("activa", true).select(COLUMNAS_SERIE).maybeSingle<SeriePrivada>();
  if (error) ir(destino, "error", esFaltaDeSeries(error) ? AVISO_FALTA_MIGRACION_SERIES : legible(error));
  if (!serie) ir(destino, "success", "Esa repetición ya estaba frenada.");

  const { error: errCancelar } = await db.from("sesiones_privadas").update({ estado: "cancelada" })
    .eq("serie_id", id).eq("estado", "agendada").gt("starts_at", new Date().toISOString());
  if (errCancelar) ir(destino, "error", "No se va a repetir más, pero las que ya estaban agendadas hay que cancelarlas a mano: " + legible(errCancelar));

  const fallo = await escribirleALaAlumna(db, user.id, serie.alumna_id, mensajeSerieTerminada(serie.dia_semana, serie.hora));
  revalidar(serie.alumna_id);
  if (fallo) ir(destino, "error", "No se repite más, pero no se le pudo avisar por el chat: " + fallo);
  ir(destino, "success", "Listo: no se repite más y se cancelaron las que faltaban. Le avisamos por su chat privado.");
}

/** El enlace de Meet o Zoom para TODAS las que faltan de una serie. */
export async function enlaceDeSeriePrivadaAction(fd: FormData) {
  const { user } = await requireAdmin();
  const destino = volverA(fd);
  const id = String(fd.get("id") ?? "");
  if (!UUID.safeParse(id).success) ir(destino, "error", "No se encontró la repetición.");
  const texto = String(fd.get("enlace") ?? "").trim();
  if (!texto) ir(destino, "error", "Pegá el enlace de Meet o Zoom.");
  const v = validarEnlace(texto);
  if ("fallo" in v) ir(destino, "error", v.fallo);

  const db = createSupabaseAdminClient();
  const cambio = { enlace: v.url, proveedor: detectarProveedor(v.url) };
  const { data: serie, error } = await db.from("sesiones_privadas_series").update(cambio).eq("id", id).eq("activa", true).select(COLUMNAS_SERIE).maybeSingle<SeriePrivada>();
  if (error) ir(destino, "error", esFaltaDeSeries(error) ? AVISO_FALTA_MIGRACION_SERIES : legible(error));
  if (!serie) ir(destino, "error", "Esa repetición ya no está activa.");

  const { error: errSesiones } = await db.from("sesiones_privadas").update(cambio)
    .eq("serie_id", id).eq("estado", "agendada").gt("starts_at", new Date().toISOString());
  if (errSesiones) ir(destino, "error", legible(errSesiones));

  const fallo = await escribirleALaAlumna(db, user.id, serie.alumna_id, mensajeSerieEnlace(serie.dia_semana, serie.hora));
  revalidar(serie.alumna_id);
  if (fallo) ir(destino, "error", "El enlace se guardó, pero no se le pudo avisar por el chat: " + fallo);
  ir(destino, "success", "Enlace guardado en todas las que faltan. Le avisamos por su chat privado.");
}
