"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/src/features/auth/guards";
import { createSupabaseAdminClient } from "@/src/lib/supabase/admin";
import { legible } from "@/src/features/admin/mensaje-legible";
import { AVISO_FALTA_MIGRACION_REGISTRO, esAsistencia, limpiarTitulo, textoAsistencia, vino, type Asistencia } from "@/src/features/studio/asistencia-reglas";
import {
  AVISO_FALTA_MIGRACION_PRIVADAS, choqueDeHorario, esFaltaDeTabla, fechaHoraLarga, validarAgenda,
} from "@/src/features/studio/sesiones-privadas-reglas";

/**
 * Registrar que paso en una clase: titulo, asistencia y nota de Brunela.
 *
 * requireAdmin() PRIMERO en cada una: escriben con service_role (trampa 4).
 * Nada de esto le escribe a la alumna: es el cuaderno de Brunela.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function volverA(fd: FormData) {
  const v = String(fd.get("volverA") ?? "");
  return /^\/admin\/(users\/[0-9a-f-]{36}|live\/[0-9a-f-]{36}|sesiones-privadas)(\?[^#]*)?(#[\w-]+)?$/i.test(v) ? v : "/admin/sesiones-privadas";
}

function ir(base: string, clave: "success" | "error", texto: string): never {
  const [ruta, ancla] = base.split("#");
  redirect(`${ruta}${ruta.includes("?") ? "&" : "?"}${clave}=${encodeURIComponent(texto)}${ancla ? "#" + ancla : ""}` as never);
}

function revalidar(alumnaId: string) {
  revalidatePath(`/admin/users/${alumnaId}`);
  revalidatePath("/admin/sesiones-privadas");
  revalidatePath("/admin/calendario");
  revalidatePath("/admin/live", "layout");
  revalidatePath("/admin");
  revalidatePath("/dashboard", "layout");
}

const resumenDe = (fd: FormData) => String(fd.get("resumen") ?? "").trim().slice(0, 2000) || null;

export async function marcarClaseAction(fd: FormData) {
  const { user } = await requireAdmin();
  const destino = volverA(fd);
  const tipo = String(fd.get("tipo") ?? "");
  // "claseId" y no "id": un campo llamado id tapa form.id, y React pierde el
  // valor del boton apretado (Asistió / No asistió llegaban vacios).
  const id = String(fd.get("claseId") ?? "");
  const cruda = fd.get("asistencia");
  const asistencia: Asistencia | null = esAsistencia(cruda) ? cruda : null;
  if (!UUID.test(id) || (tipo !== "privada" && tipo !== "vivo")) ir(destino, "error", "No se encontró la clase.");
  if (!asistencia && !fd.has("resumen") && !fd.has("titulo")) ir(destino, "error", "Elegí si asistió o no.");

  const db = createSupabaseAdminClient();
  let alumnaId: string;
  let empieza: string;
  let estadoPrivada: string | null = null;
  if (tipo === "privada") {
    const { data } = await db.from("sesiones_privadas").select("alumna_id, starts_at, estado").eq("id", id)
      .maybeSingle<{ alumna_id: string; starts_at: string; estado: string }>();
    if (!data) ir(destino, "error", "No se encontró la sesión.");
    if (data.estado === "cancelada") {
      // Solo se puede corregir la que cancelo esta misma pantalla.
      const { data: reg } = await db.from("clases_registro").select("asistencia").eq("privada_id", id).maybeSingle<{ asistencia: string | null }>();
      if (!reg?.asistencia) ir(destino, "error", "Esa sesión está cancelada.");
    }
    estadoPrivada = data.estado;
    alumnaId = data.alumna_id;
    empieza = data.starts_at;
  } else {
    const { data } = await db.from("live_session_bookings").select("user_id, status, live_sessions(starts_at)").eq("id", id)
      .maybeSingle<{ user_id: string; status: string; live_sessions: { starts_at: string } | { starts_at: string }[] | null }>();
    const s = Array.isArray(data?.live_sessions) ? data.live_sessions[0] : data?.live_sessions;
    if (!data || !s || !["reserved", "attended", "missed"].includes(data.status)) ir(destino, "error", "No se encontró esa reserva.");
    alumnaId = data.user_id;
    empieza = s.starts_at;
  }

  // Antes de empezar solo se puede saber una cosa: que cancelo.
  const futura = Date.parse(empieza) > Date.now();
  if (futura && asistencia && asistencia !== "cancelo_tarde") ir(destino, "error", "Esa clase todavía no empezó.");

  // Primero el registro: si falta la migracion, no se toca nada mas. Solo se
  // escribe lo que mando el formulario (los botones rapidos no traen la nota).
  const { error } = await db.from("clases_registro").upsert({
    alumna_id: alumnaId,
    [tipo === "privada" ? "privada_id" : "reserva_id"]: id,
    ...(asistencia ? { asistencia } : {}),
    ...(fd.has("resumen") ? { resumen: resumenDe(fd) } : {}),
    ...(fd.has("titulo") ? { titulo: limpiarTitulo(fd.get("titulo")) } : {}),
    updated_by: user.id,
  }, { onConflict: tipo === "privada" ? "privada_id" : "reserva_id" });
  if (error) ir(destino, "error", esFaltaDeTabla(error) ? AVISO_FALTA_MIGRACION_REGISTRO : legible(error));

  if (tipo === "vivo" && asistencia) {
    const { error: e } = await db.from("live_session_bookings")
      .update(vino(asistencia) ? { status: "attended" } : { status: "missed", attended_at: null }).eq("id", id);
    if (e) ir(destino, "error", legible(e));
  }
  // "Avisó con tiempo" = cancelada: no cuenta en sus sesiones del mes. Lo demas
  // cuenta, aunque no haya venido: deja de estar agendada (sin recordatorio ni
  // mail) pero queda como dada.
  const estadoNuevo = asistencia === "aviso_a_tiempo" ? "cancelada" : "hecha";
  if (tipo === "privada" && asistencia && estadoPrivada !== estadoNuevo) {
    const { error: e } = await db.from("sesiones_privadas").update({ estado: estadoNuevo }).eq("id", id);
    if (e) ir(destino, "error", legible(e));
  }

  revalidar(alumnaId);
  ir(destino, "success", asistencia ? `Guardado: ${textoAsistencia(asistencia).toLowerCase()}.` : "Guardado.");
}

/**
 * El boton "Canceló tarde" del formulario de editar. Va aparte porque React no
 * manda el name/value de un boton con formAction: la marca se pone aca.
 */
export async function cancelarTardeAction(fd: FormData) {
  await requireAdmin();
  const datos = new FormData();
  datos.set("tipo", "privada");
  datos.set("claseId", String(fd.get("id") ?? ""));
  datos.set("volverA", String(fd.get("volverA") ?? ""));
  datos.set("asistencia", "cancelo_tarde");
  await marcarClaseAction(datos);
}

/** Una privada que ya se dio y nunca se habia agendado. No le avisa a la alumna. */
export async function cargarPrivadaDadaAction(fd: FormData) {
  const { user } = await requireAdmin();
  const destino = volverA(fd);
  const alumnaId = String(fd.get("alumnaId") ?? "");
  const asistencia = fd.get("asistencia");
  if (!UUID.test(alumnaId)) ir(destino, "error", "No se encontró a la alumna.");
  if (!esAsistencia(asistencia)) ir(destino, "error", "Elegí si asistió o no.");

  const v = validarAgenda({
    fecha: String(fd.get("fecha") ?? ""), hora: String(fd.get("hora") ?? ""), duracion: String(fd.get("duracion") ?? ""), enlace: "", nota: "",
  }, { permitirPasado: true });
  if ("fallo" in v) ir(destino, "error", v.fallo);
  const { startsAt, duracion } = v.ok;
  if (Date.parse(startsAt) > Date.now()) ir(destino, "error", "Esa fecha todavía no llegó. Para agendarla usá «Agendar una sesión privada».");

  const db = createSupabaseAdminClient();
  // Se comprueba antes de crear nada: sin la tabla del registro quedaria una
  // sesion suelta sin su asistencia.
  const { error: sinRegistro } = await db.from("clases_registro").select("id").limit(1);
  if (sinRegistro) ir(destino, "error", esFaltaDeTabla(sinRegistro) ? AVISO_FALTA_MIGRACION_REGISTRO : legible(sinRegistro));

  const ini = Date.parse(startsAt);
  const { data: cerca, error: errLeer } = await db.from("sesiones_privadas").select("alumna_id, starts_at, duracion_minutos")
    .eq("alumna_id", alumnaId).neq("estado", "cancelada")
    .gte("starts_at", new Date(ini - 240 * 60000).toISOString()).lt("starts_at", new Date(ini + duracion * 60000).toISOString());
  if (errLeer) ir(destino, "error", esFaltaDeTabla(errLeer) ? AVISO_FALTA_MIGRACION_PRIVADAS : legible(errLeer));
  const choque = choqueDeHorario({ alumna_id: alumnaId, starts_at: startsAt, duracion_minutos: duracion }, cerca ?? []);
  if (choque) ir(destino, "error", `Ya está cargada una sesión el ${fechaHoraLarga(choque.starts_at)}. Tocala en la lista para marcarla.`);

  const { data: creada, error } = await db.from("sesiones_privadas")
    .insert({ alumna_id: alumnaId, starts_at: startsAt, duracion_minutos: duracion, estado: asistencia === "aviso_a_tiempo" ? "cancelada" : "hecha", created_by: user.id })
    .select("id").single<{ id: string }>();
  if (error) ir(destino, "error", legible(error));
  const { error: errReg } = await db.from("clases_registro")
    .insert({ alumna_id: alumnaId, privada_id: creada.id, asistencia, titulo: limpiarTitulo(fd.get("titulo")), resumen: resumenDe(fd), updated_by: user.id });
  revalidar(alumnaId);
  if (errReg) ir(destino, "error", "La clase quedó cargada, pero sin la asistencia: tocala en la lista para marcarla.");
  ir(destino, "success", "Clase cargada.");
}
