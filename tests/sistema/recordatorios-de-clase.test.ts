import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { avisoQueToca, claves, hoyOManana } from "../../src/features/correos/reglas";
import { mismaClave, relojActivo } from "../../src/features/correos/reloj";
import { recordatorioDeClase } from "../../src/lib/email/mensajes";

const CLASE = "2026-12-20T18:00:00.000Z"; // 19:00 en Madrid
const antes = (minutos: number) => Date.parse(CLASE) - minutos * 60_000;

describe("recordatorios de un dia y una hora antes", () => {
  it("con el reloj cada 10 minutos, cada clase cae en las dos ventanas", () => {
    // Sea cual sea el minuto en que arranque el reloj.
    for (let desfase = 0; desfase < 10; desfase++) {
      const avisos = new Set<string>();
      let primeroHora = 0;
      for (let m = 30 * 60 + desfase; m > 0; m -= 10) {
        const a = avisoQueToca(CLASE, antes(m));
        if (a === "hora" && !avisos.has("hora")) primeroHora = m;
        if (a) avisos.add(a);
      }
      expect([...avisos].sort()).toEqual(["dia", "hora"]);
      expect(primeroHora).toBeGreaterThan(60);
      expect(primeroHora).toBeLessThanOrEqual(70);
    }
  });

  it("fuera de las ventanas no avisa, ni despues de empezar", () => {
    expect(avisoQueToca(CLASE, antes(25 * 60))).toBeNull();
    expect(avisoQueToca(CLASE, antes(24 * 60))).toBe("dia");
    expect(avisoQueToca(CLASE, antes(10 * 60))).toBeNull();
    expect(avisoQueToca(CLASE, antes(5))).toBe("hora");
    expect(avisoQueToca(CLASE, antes(0))).toBeNull();
    expect(avisoQueToca(CLASE, antes(-30))).toBeNull();
  });

  it("hoy o mañana lo decide el calendario de Madrid", () => {
    expect(hoyOManana(CLASE, antes(24 * 60))).toBe("Mañana");
    expect(hoyOManana(CLASE, antes(60))).toBe("Hoy");
    // 00:30 de Madrid, una hora antes: todavia es "el dia anterior".
    expect(hoyOManana("2026-12-20T23:30:00Z", Date.parse("2026-12-20T22:30:00Z"))).toBe("Mañana");
  });

  it("mover la clase vuelve a avisar; el mismo instante escrito distinto, no", () => {
    const k = (iso: string) => claves.recordatorioCerca("privada", "s1", iso, "hora");
    expect(k("2026-12-20T18:00:00+00:00")).toBe(k(CLASE));
    expect(k("2026-12-20T19:00:00Z")).not.toBe(k(CLASE));
    expect(claves.recordatorioCerca("privada", "s1", CLASE, "dia")).not.toBe(k(CLASE));
  });

  it("el boton entra directo si hay enlace; si no, lleva a la clase", () => {
    const base = { nombre: "Ana", privada: false, titulo: "Barra", fecha: "Domingo 20 de diciembre", hora: "19:00 (hora de Madrid)", cuando: "hora", dia: "Hoy", urlClase: "https://bruneladance.com/dashboard/live/barra" } as const;
    const con = recordatorioDeClase({ ...base, enlace: "https://meet.google.com/abc-defg-hij", codigo: "1234" });
    expect(con.html).toContain('href="https://meet.google.com/abc-defg-hij"');
    expect(con.texto).toContain("1234");
    expect(con.asunto).toBe("En un rato empieza Barra (19:00)");
    const sin = recordatorioDeClase({ ...base, cuando: "dia", dia: "Mañana", codigo: "1234" });
    expect(sin.html).not.toContain("meet.google.com");
    expect(sin.texto).not.toContain("1234");
    expect(sin.html).toContain("/dashboard/live/barra");
    expect(sin.asunto).toBe("Mañana a las 19:00: Barra");
  });
});

describe("el reloj de Supabase", () => {
  const db = (fila: unknown, error: unknown = null) => ({ from: () => ({ select: () => ({ maybeSingle: async () => ({ data: fila, error }) }) }) }) as never;

  it("parado, nunca corrido o sin migracion: el recordatorio de la mañana sigue saliendo", async () => {
    const ahora = Date.parse(CLASE);
    expect(await relojActivo(db({ ultima_corrida: new Date(ahora - 600_000).toISOString() }), ahora)).toBe(true);
    expect(await relojActivo(db({ ultima_corrida: new Date(ahora - 3 * 3600_000).toISOString() }), ahora)).toBe(false);
    expect(await relojActivo(db({ ultima_corrida: null }), ahora)).toBe(false);
    expect(await relojActivo(db(null, { code: "PGRST205" }), ahora)).toBe(false);
  });

  it("la clave se compara entera y no la lee nadie desde el navegador", () => {
    expect(mismaClave("abc", "abc")).toBe(true);
    expect(mismaClave("", "abc")).toBe(false);
    expect(mismaClave("abcd", "abc")).toBe(false);
    const sql = readFileSync("supabase/migrations/20261229_3_recordatorios_por_mail.sql", "utf8");
    expect(sql).toContain("revoke all on public.reloj_recordatorios from anon, authenticated;");
    expect(sql).toContain("revoke all on function public.avisar_recordatorios() from public, anon, authenticated;");
    expect(sql).not.toMatch(/grant [^;]*reloj_recordatorios to (anon|authenticated)/);
  });
});
