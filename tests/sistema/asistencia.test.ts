import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ASISTENCIAS, asistenciaDeReserva, esAsistencia, filtrarHistorial, limpiarTitulo, vino, yaSeDio, type ClaseConAlumna,
} from "../../src/features/studio/asistencia-reglas";

const AHORA = Date.parse("2026-12-20T12:00:00Z");
const clase = (c: Partial<ClaseConAlumna>): ClaseConAlumna => ({
  tipo: "privada", id: "a", alumnaId: "x", titulo: "Sesión privada", tituloPropio: null,
  empieza: "2026-12-10T10:00:00Z", duracionMinutos: 60, asistencia: null, resumen: null, ...c,
});

describe("asistencia a las clases", () => {
  it("llegar tarde cuenta como que vino; cancelar o avisar, no", () => {
    expect(ASISTENCIAS.filter((a) => vino(a.slug)).map((a) => a.slug)).toEqual(["asistio", "llego_tarde"]);
    expect(vino(null)).toBe(false);
    expect(esAsistencia("asistio")).toBe(true);
    expect(esAsistencia("cualquiera")).toBe(false);
  });

  it("la reserva manda: un detalle que la contradice no se muestra", () => {
    expect(asistenciaDeReserva("attended", "llego_tarde")).toBe("llego_tarde");
    expect(asistenciaDeReserva("attended", "falto")).toBe("asistio");
    expect(asistenciaDeReserva("missed", "aviso_a_tiempo")).toBe("aviso_a_tiempo");
    expect(asistenciaDeReserva("missed", "asistio")).toBe("falto");
    expect(asistenciaDeReserva("reserved", null)).toBeNull();
  });

  it("los contadores de la ficha salen del mismo filtro que la lista", () => {
    const todas = [
      clase({ id: "1", asistencia: "asistio" }), clase({ id: "2", asistencia: "llego_tarde" }),
      clase({ id: "3", asistencia: "cancelo_tarde" }), clase({ id: "4" }), clase({ id: "5", empieza: "2026-12-25T10:00:00Z" }),
    ];
    const ids = (f: Parameters<typeof filtrarHistorial>[1]) => filtrarHistorial(todas, f, AHORA).map((c) => c.id);
    expect(ids("reservadas")).toHaveLength(5);
    expect(ids("asistio")).toEqual(["1", "2"]);
    expect(ids("falto")).toEqual(["3"]);
    expect(ids("sin-marcar")).toEqual(["4"]);
    expect(yaSeDio(todas[4], AHORA)).toBe(false);
  });

  it("el titulo queda en una linea y con tope", () => {
    expect(limpiarTitulo("  Giros \n y   port de bras ")).toBe("Giros y port de bras");
    expect(limpiarTitulo("   ")).toBeNull();
    expect(limpiarTitulo("x".repeat(300))).toHaveLength(120);
  });

  it("la base acepta exactamente las opciones de la pantalla", () => {
    const sql = readFileSync("supabase/migrations/20261229_2_registro_de_clases.sql", "utf8");
    const lista = sql.match(/asistencia in \(([^)]*)\)/)![1].split(",").map((s) => s.trim().replace(/'/g, ""));
    expect(lista.sort()).toEqual(ASISTENCIAS.map((a) => a.slug).sort());
  });
});
