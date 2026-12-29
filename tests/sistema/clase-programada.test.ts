import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { claseEnVivoProgramada, sesionPrivadaAgendada } from "../../src/lib/email/mensajes";
import { avisaVivoProgramado, claves } from "../../src/features/correos/reglas";
import { mandarVivoProgramado, prepararAvisoDeVivo, prepararVivoProgramado } from "../../src/features/correos/clase-en-vivo";
import type { CorreoAEnviar } from "../../src/lib/email/enviar";

const leer = (r: string) => readFileSync(join(__dirname, "../..", r), "utf8");
const AHORA = Date.now();
const FUTURO = new Date(AHORA + 5 * 86400000).toISOString();

type Fila = Record<string, unknown>;
/** Base de mentira que aplica los filtros de verdad (eq, in, not null, or de la baja). */
function base(tablas: Record<string, Fila[]>) {
  const enviados = new Set<string>();
  const db = {
    from(t: string) {
      if (t === "correos_enviados") {
        return {
          select: () => ({ in: async (_: string, l: string[]) => ({ data: l.filter((c) => enviados.has(c)).map((clave) => ({ clave })), error: null }) }),
          upsert: (filas: { clave: string; tipo: string }[]) => {
            const nuevas = filas.filter((f) => !enviados.has(f.clave));
            const r = { data: nuevas, error: null };
            filas.forEach((f) => { expect(f.tipo).toBe("clase_nueva"); enviados.add(f.clave); });
            return { select: async () => r, then: (ok: (v: unknown) => unknown) => Promise.resolve(r).then(ok) };
          },
        };
      }
      let filas = tablas[t] ?? [];
      const q: Record<string, unknown> = {
        select: () => q, order: () => q, returns: () => q,
        range: (a: number, b: number) => ((filas = filas.slice(a, b + 1)), q),
        eq: (c: string, v: unknown) => ((filas = filas.filter((f) => f[c] === v)), q),
        in: (c: string, l: unknown[]) => ((filas = filas.filter((f) => l.includes(f[c]))), q),
        not: (c: string) => ((filas = filas.filter((f) => f[c] != null)), q),
        or: () => ((filas = filas.filter((f) => f.marketing_opt_out_at == null || f.marketing_opt_in === true)), q),
        maybeSingle: async () => ({ data: filas[0] ?? null, error: null }),
        then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: filas, error: null }).then(ok),
      };
      return q;
    },
  };
  return db as unknown as SupabaseClient;
}
const alumna = (id: string, extra: Fila = {}): Fila => ({
  id, email: `${id}@example.com`, full_name: id, is_admin: false, membership_tier: "solista",
  marketing_opt_in: false, marketing_opt_out_at: null, unsubscribe_token: `tok-${id}`, ...extra,
});
const sesion = (extra: Fila = {}): Fila => ({
  id: "s1", slug: "ballet-lunes", title_i18n: { es: "Ballet" }, starts_at: FUTURO, status: "scheduled",
  membership_tier_required: "solista", planes_permitidos: ["solista"], booking_opens_at: null, ...extra,
});
const gente = [
  alumna("sol"), alumna("corps", { membership_tier: "corps_de_ballet" }), alumna("sinplan", { membership_tier: "none" }),
  alumna("invitada", { membership_tier: "none" }), alumna("baja", { marketing_opt_out_at: FUTURO }),
  alumna("admin", { is_admin: true }), alumna("sinmail", { email: null }),
];
const invitaciones = [{ live_session_id: "s1", user_id: "invitada" }, { live_session_id: "otra", user_id: "sinplan" }];

describe("clase en vivo programada", () => {
  it("avisa solo al publicarla y si no empezo", () => {
    expect(avisaVivoProgramado(null, "scheduled", FUTURO)).toBe(true);
    expect(avisaVivoProgramado("draft", "scheduled", FUTURO)).toBe(true);
    expect(avisaVivoProgramado("scheduled", "scheduled", FUTURO)).toBe(false);
    expect(avisaVivoProgramado(null, "draft", FUTURO)).toBe(false);
    expect(avisaVivoProgramado("draft", "scheduled", new Date(AHORA - 1000).toISOString())).toBe(false);
  });

  it("le llega a las del plan y a las invitadas; no a otras, bajas, admins ni sin correo", async () => {
    const p = await prepararVivoProgramado(base({ live_sessions: [sesion()], live_session_invitations: invitaciones, profiles: gente }), "s1");
    expect(p?.destinatarias.map((d) => d.id).sort()).toEqual(["invitada", "sol"]);
  });

  it("sin planes marcados usa el plan minimo; borrador o pasada, nadie", async () => {
    const con = (s: Fila) => base({ live_sessions: [s], live_session_invitations: [], profiles: gente });
    const p = await prepararVivoProgramado(con(sesion({ planes_permitidos: [], membership_tier_required: "corps_de_ballet" })), "s1");
    expect(p?.destinatarias.map((d) => d.id).sort()).toEqual(["corps", "sol"]);
    expect(await prepararVivoProgramado(con(sesion({ status: "draft" })), "s1")).toBeNull();
    expect(await prepararVivoProgramado(con(sesion({ starts_at: "2020-01-01T00:00:00Z" })), "s1")).toBeNull();
  });

  it("manda uno por alumna, con baja, y nunca dos veces", async () => {
    const db = base({ live_sessions: [sesion()], live_session_invitations: invitaciones, profiles: gente });
    const mandados: CorreoAEnviar[] = [];
    const deps = { pausaMs: 0, appUrl: "https://bruneladance.com", enviar: async (c: CorreoAEnviar[]) => { mandados.push(...c); return { ok: true as const, ids: c.map(() => "x") }; } };
    const p = (await prepararVivoProgramado(db, "s1"))!;
    expect((await mandarVivoProgramado(db, p, deps)).enviados).toBe(2);
    expect((await mandarVivoProgramado(db, p, deps)).yaEnviados).toBe(2);
    expect(await prepararAvisoDeVivo(db, "s1")).toBeNull();
    expect(mandados.length).toBe(2);
    expect(mandados[0].asunto).toBe("Nueva clase en vivo: Ballet");
    expect(mandados[0].html).toContain("https://bruneladance.com/dashboard/live/ballet-lunes");
    expect(mandados[0].encabezados?.["List-Unsubscribe"]).toContain("/baja?token=tok-");
  });

  it("si las reservas no abrieron, no promete reservar", () => {
    const d = { titulo: "B", fecha: "Lunes 5 de enero", hora: "18:00", urlClase: "https://b/x", urlBaja: "https://b/baja" };
    expect(claseEnVivoProgramada(d).texto).toContain("Reservar mi lugar");
    const c = claseEnVivoProgramada({ ...d, abrenReservas: "Domingo 4 de enero, 10:00" });
    expect(c.texto).not.toContain("Reservar mi lugar");
    expect(c.texto).toContain("Domingo 4 de enero, 10:00");
  });

  it("las tres acciones que publican avisan, despues de guardar", () => {
    const a = leer("src/features/admin/live-actions.ts");
    expect(a.match(/await avisarSiSePublico\(/g)?.length).toBe(3);
    expect(a).toContain("after(aviso.mandar)");
    for (const p of ["app/admin/live/page.tsx", "app/admin/live/[id]/page.tsx"]) expect(leer(p)).toContain("export const maxDuration = 60;");
  });
});

describe("sesion privada agendada", () => {
  it("una suelta y una semanal", () => {
    const u = "https://bruneladance.com/dashboard/sesiones-privadas";
    const una = sesionPrivadaAgendada({ nombre: "Ana Ruiz", fecha: "Jueves 8 de enero", hora: "18:00 (hora de Madrid)", conEnlace: false, urlSesiones: u });
    expect(una.asunto).toBe("Te agendé una sesión privada: Jueves 8 de enero");
    expect(una.texto).toContain("Hola, Ana");
    expect(una.html).toContain(u);
    expect(una.texto).not.toContain("Desde");
    const semanal = sesionPrivadaAgendada({ fecha: "Todos los lunes y jueves", hora: "18:00", desde: "Jueves 8 de enero", conEnlace: true, urlSesiones: u });
    expect(semanal.asunto).toBe("Te agendé tus sesiones privadas");
    expect(semanal.texto).toContain("Todos los lunes y jueves");
    expect(semanal.texto).toContain("Desde");
  });

  it("no pisa las claves de los recordatorios, y respeta el interruptor", () => {
    expect(claves.privadaAgendada("a")).not.toBe(claves.recordatorioPrivada("a", FUTURO));
    const d = leer("src/features/correos/disparadores.ts");
    const f = d.slice(d.indexOf("export async function enviarPrivadaAgendada"), d.indexOf("export function avisoDelCorreo"));
    expect(f).toContain('tipoDesactivado(p.correos_desactivados, "recordatorio_vivo")');
    expect(leer("src/features/admin/sesiones-privadas-actions.ts").match(/enviarPrivadaAgendada\(db/g)?.length).toBe(2);
  });
});
