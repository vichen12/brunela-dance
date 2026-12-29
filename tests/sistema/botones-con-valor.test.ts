import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Un <input name="id"> tapa form.id: React le pone form="[object ...]" al campo
 * temporal del boton apretado y su valor no viaja. Asi "Asistió" no guardaba.
 */
function tsx(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const r = join(dir, n);
    return statSync(r).isDirectory() ? tsx(r) : r.endsWith(".tsx") ? [r] : [];
  });
}

const roto = (form: string) => /<(?:BotonEnviar|button)\b[^>]*\sname=/.test(form) && /<input\b[^>]*\sname="id"/.test(form);

describe("botones que mandan su valor", () => {
  it("detecta la combinacion que falla", () => {
    expect(roto('<input type="hidden" name="id" /><BotonEnviar name="a" value="b">')).toBe(true);
    expect(roto('<input type="hidden" name="claseId" /><BotonEnviar name="a" value="b">')).toBe(false);
  });
  it("ningun boton con formAction depende de su valor", () => {
    const malos = [...tsx("app"), ...tsx("components")].filter((f) =>
      (readFileSync(f, "utf8").match(/<(?:BotonEnviar|button)\b[^>]*>/g) ?? []).some((b) => /\sformAction=/.test(b) && /\sname="/.test(b)));
    expect(malos).toEqual([]);
  });
  it("ningun formulario la tiene", () => {
    const malos = [...tsx("app"), ...tsx("components")].filter((f) =>
      (readFileSync(f, "utf8").match(/<form\b[\s\S]*?<\/form>/g) ?? []).some(roto));
    expect(malos).toEqual([]);
  });
});
