import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { diasElegidos, diasEnTexto, sesionesDeSerie } from "../../src/features/studio/series-privadas-reglas";
import { fetchConReintento } from "../../src/lib/supabase/reintento";

/** Pedidos de Brunela de diciembre de 2026. */

const leer = (p: string) => readFileSync(p, "utf8");

describe("sesiones privadas semanales", () => {
  // Miercoles 9 de diciembre de 2026, 10:00 en Madrid.
  const ahora = Date.parse("2026-12-09T09:00:00Z");

  it("todos los viernes a las 13:00: cuatro viernes, a las 12:00 UTC", () => {
    const s = sesionesDeSerie({ dia_semana: 5, hora: "13:00", desde: "2026-12-09" }, ahora);
    expect(s.map((x) => x.startsAt)).toEqual([
      "2026-12-11T12:00:00.000Z", "2026-12-18T12:00:00.000Z", "2026-12-25T12:00:00.000Z", "2027-01-01T12:00:00.000Z",
    ]);
  });

  it("sigue siendo a las 13:00 de Madrid despues del cambio de hora", () => {
    // El 28 de marzo de 2027 Madrid pasa de UTC+1 a UTC+2.
    const s = sesionesDeSerie({ dia_semana: 5, hora: "13:00", desde: "2027-03-22" }, Date.parse("2027-03-22T09:00:00Z"));
    expect(s[0].startsAt).toBe("2027-03-26T12:00:00.000Z");
    expect(s[1].startsAt).toBe("2027-04-02T11:00:00.000Z");
  });

  it("la de hoy que ya paso no se crea, y no arranca antes de la fecha elegida", () => {
    expect(sesionesDeSerie({ dia_semana: 3, hora: "09:00", desde: "2026-12-09" }, ahora)[0].fecha).toBe("2026-12-16");
    expect(sesionesDeSerie({ dia_semana: 5, hora: "13:00", desde: "2027-02-05" }, ahora)[0].fecha).toBe("2027-02-05");
  });

  it("el dia de la fecha siempre cuenta, y lo raro se ignora", () => {
    expect(diasElegidos(["1", "3", "9", "x"], "2026-12-11")).toEqual([1, 3, 5]);
    expect(diasEnTexto([1, 3, 5])).toBe("los lunes, miércoles y viernes");
  });

  it("una sesion movida o cancelada no se vuelve a crear", () => {
    expect(leer("src/features/admin/series-privadas.ts")).toMatch(/onConflict: "serie_id,serie_fecha", ignoreDuplicates: true/);
    expect(leer("supabase/migrations/20261210_sesiones_privadas_recurrentes.sql")).toMatch(/unique index[^;]+\(serie_id, serie_fecha\)/);
  });
});

describe("categorias de las clases", () => {
  it("el formulario, la edicion y la biblioteca usan las de la base, no la lista fija", () => {
    for (const p of ["components/admin-video-upload.tsx", "components/admin-video-drawer.tsx", "app/dashboard/library/page.tsx", "app/admin/videos/page.tsx"]) {
      expect(leer(p), p).not.toMatch(/\bCATEGORIAS(\.map|,)/);
    }
  });

  it("se guardan TODAS las elegidas (getAll, no get)", () => {
    expect(leer("src/features/admin/actions.ts")).toContain('formData.getAll("categorySlugs")');
    expect(leer("components/admin-video-upload.tsx")).toContain('fd.getAll("categorySlugs")');
  });
});

describe("el boton Guardar no se queda colgado", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it("guardar accesos no vuelve a armar la pantalla entera", () => {
    const src = leer("src/features/admin/actions.ts");
    const cuerpo = src.slice(src.indexOf("export async function updateProfileAdminAction"));
    expect(cuerpo).toContain("requireAdmin()");
    expect(cuerpo).not.toMatch(/revalidatePath\(|refreshAdminRoutes\(/);
  });

  const cortado = () => Object.assign(new Error("tope"), { name: "TimeoutError" });

  it("una lectura cortada por el tope se repite una vez; una escritura, nunca", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const f = vi.fn().mockRejectedValueOnce(cortado()).mockResolvedValue(new Response("[]"));
    vi.stubGlobal("fetch", f);
    await fetchConReintento("https://x.supabase.co/rest/v1/profiles");
    expect(f).toHaveBeenCalledTimes(2);

    const g = vi.fn().mockRejectedValue(cortado());
    vi.stubGlobal("fetch", g);
    await expect(fetchConReintento("https://x.supabase.co/rest/v1/profiles", { method: "PATCH" })).rejects.toThrow("tope");
    expect(g).toHaveBeenCalledTimes(1);
  });

  it("subir un archivo no tiene tope", async () => {
    const f = vi.fn().mockResolvedValue(new Response("{}"));
    vi.stubGlobal("fetch", f);
    await fetchConReintento("https://x.supabase.co/storage/v1/object/a", { method: "POST" });
    expect(f.mock.calls[0][1]?.signal).toBeUndefined();
  });
});

describe("invitar a volver a una sola", () => {
  it("el boton de la fila manda solo a ella", () => {
    expect(leer("components/invitar-a-volver.tsx")).toContain('name="solo"');
    expect(leer("src/features/admin/volver-actions.ts")).toMatch(/solo \? \[solo\] : fd\.getAll\("alumna"\)/);
  });
});
