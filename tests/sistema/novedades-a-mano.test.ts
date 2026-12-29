import { describe, expect, it } from "vitest";
import { destacadaVigente, normalizarNovedades, ordenarNovedades, type Novedad } from "../../src/features/studio/novedades-reglas";

const AHORA = Date.parse("2026-12-29T12:00:00Z");
const hace = (dias: number) => new Date(AHORA - dias * 86_400_000).toISOString();
const n = (clave: string, tipo: Novedad["tipo"], dias: number): Novedad => ({ clave, tipo, titulo: clave, detalle: null, href: null, imagen: null, fecha: hace(dias), gratis: false });
const ver = (lista: Novedad[], ajuste: unknown) => ordenarNovedades(lista, AHORA, normalizarNovedades(ajuste)).map((x) => x.clave);

describe("traer a Novedades algo que ya existia", () => {
  const viejo = n("pack-rehecho", "pack", 200);
  const clase = n("clase-ayer", "clase", 1);

  it("un pack viejo no aparece solo, pero si puesto a mano, y arriba de todo", () => {
    expect(ver([viejo, clase], {})).toEqual(["clase-ayer"]);
    expect(ver([viejo, clase], { destacadas: { "pack-rehecho": hace(0) } })).toEqual(["pack-rehecho", "clase-ayer"]);
  });
  it("vence a los dias que ella eligio", () => {
    const a = { dias: 7, destacadas: { "pack-rehecho": hace(8) } };
    expect(ver([viejo, clase], a)).toEqual(["clase-ayer"]);
    expect(destacadaVigente("pack-rehecho", normalizarNovedades(a), AHORA)).toBe(false);
  });
  it("aparece aunque ese tipo este apagado; ocultarlo gana", () => {
    const destacadas = { "pack-rehecho": hace(1) };
    expect(ver([viejo], { tipos: ["clase"], destacadas })).toEqual(["pack-rehecho"]);
    expect(ver([viejo], { destacadas, ocultas: ["pack-rehecho"] })).toEqual([]);
  });
  it("lo guardado roto no rompe nada", () => {
    expect(normalizarNovedades({ destacadas: ["x"] }).destacadas).toEqual({});
    expect(normalizarNovedades({ destacadas: { "otro-x": hace(1), "pack-a": "ayer", "pack-b": 3 } }).destacadas).toEqual({});
  });
});
