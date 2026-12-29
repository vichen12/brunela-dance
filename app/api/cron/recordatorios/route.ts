import { NextResponse } from "next/server";
import { mandarRecordatorios } from "@/src/features/correos/recordatorios-de-clase";
import { claveDelReloj, mismaClave, MIGRACION_RELOJ } from "@/src/features/correos/reloj";
import { createSupabaseAdminClient } from "@/src/lib/supabase/admin";

/**
 * Los recordatorios de clase (un dia antes y una hora antes).
 *
 * EL RELOJ ES DE SUPABASE, no de Vercel (pedido del dueño, 2026-12-29): pg_cron
 * llama a esta ruta cada 10 minutos con una clave que genero la propia base
 * (20261229_3_recordatorios_por_mail.sql). No hay ninguna variable que cargar.
 *
 * POST y no GET: nadie la dispara abriendo una direccion.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const db = createSupabaseAdminClient();
  const esperada = await claveDelReloj(db);
  if (!esperada) return NextResponse.json({ error: `Falta la migracion ${MIGRACION_RELOJ}.` }, { status: 503 });
  const recibida = (request.headers.get("authorization") ?? "").replace(/^Bearer /, "");
  if (!mismaClave(recibida, esperada)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const resumen = await mandarRecordatorios(db);
  // Se anota solo si esta andando de verdad: si se rompe, el cron diario ve el
  // reloj parado y vuelve a mandar el de la mañana. Un correo mal escrito entre
  // otros que si salieron no cuenta como roto.
  if (!resumen.omitido && (resumen.fallos === 0 || resumen.enviados + resumen.yaEnviados > 0)) {
    await db.from("reloj_recordatorios").update({ ultima_corrida: new Date().toISOString() }).eq("id", true);
  }
  return NextResponse.json({ ok: true, ...resumen });
}
