import { describe, expect, it } from "vitest";
import { conAccionesEnteras, esAccion, esNavegacion } from "../../src/lib/accion-entera";

describe("respuesta entera de las server actions", () => {
  it("reconoce solo los POST de una action", () => {
    expect(esAccion({ method: "POST", headers: { "Next-Action": "abc" } })).toBe(true);
    expect(esAccion({ method: "POST", headers: { "content-type": "text/plain" } })).toBe(false);
    expect(esAccion({ method: "GET", headers: { "next-action": "abc" } })).toBe(false);
    expect(esAccion()).toBe(false);
  });
  it("conserva estado, cabeceras y cuerpo", async () => {
    const f = conAccionesEnteras(async () => new Response("hola", { status: 303, headers: { "x-action-redirect": "/a;push" } }));
    const r = await f("/x", { method: "POST", headers: { "next-action": "abc" } });
    expect([r.status, r.headers.get("x-action-redirect"), await r.text()]).toEqual([303, "/a;push", "hola"]);
  });
  it("lo demas pasa sin tocar", async () => {
    const original = new Response("x");
    expect(await conAccionesEnteras(async () => original)("/x")).toBe(original);
  });
  it("al navegar tambien va entera, y conserva la direccion final (redirect al login)", async () => {
    expect(esNavegacion({ headers: { rsc: "1" } })).toBe(true);
    expect(esNavegacion({ headers: { rsc: "1", "next-router-prefetch": "1" } })).toBe(false);
    expect(esNavegacion({ headers: { accept: "x" } })).toBe(false);
    const original = new Response("datos");
    Object.defineProperty(original, "url", { value: "https://b/login" });
    Object.defineProperty(original, "redirected", { value: true });
    const r = await conAccionesEnteras(async () => original)("/dashboard", { headers: { RSC: "1" } });
    expect([r.url, r.redirected, await r.text()]).toEqual(["https://b/login", true, "datos"]);
  });
});
