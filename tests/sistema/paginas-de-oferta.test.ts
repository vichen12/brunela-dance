import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  DISENOS, PALETAS, TIPOS_DE_PRODUCTO, coloresLegibles, contraste, direccionDePagina, enlaceValido, estaReservada, fotoValida, leerProducto, normalizarContenido, coloresDe,
} from "../../src/features/ofertas/reglas";
import { leerEnlaces, limpiarEnlace, sitioDe } from "../../src/features/studio/enlaces-de-clase";
import { comoJsonLd, preguntasDeClasesOnline } from "../../src/lib/seo";

const raiz = join(__dirname, "../..");

describe("la direccion de una pagina de oferta", () => {
  it("sale prolija del nombre", () => {
    expect(direccionDePagina("Oferta de Enero ¡Última!")).toEqual({ ok: "oferta-de-enero-ultima" });
    expect(direccionDePagina("ab")).toHaveProperty("fallo");
  });
  it("no puede tapar ni quedar tapada por ninguna carpeta de la web", () => {
    for (const base of ["app", "public"]) {
      for (const n of readdirSync(join(raiz, base))) {
        if (n.startsWith("[") || !statSync(join(raiz, base, n)).isDirectory()) continue;
        expect(estaReservada(n.toLowerCase()) || n.includes("."), `${base}/${n} no esta en RESERVADAS`).toBe(true);
      }
    }
  });
});

describe("lo que se guarda de una pagina", () => {
  it("son diez diseños distintos", () => {
    expect(new Set(DISENOS.map((d) => d.slug)).size).toBe(10);
  });
  it("cualquier basura da una pagina valida", () => {
    for (const x of [null, undefined, 3, "hola", [], { diseno: "x", colores: { fondo: "red" }, puntos: "a", preguntas: [1], galeria: ["javascript:1"], hasta: "ayer" }]) {
      const c = normalizarContenido(x);
      expect(DISENOS.some((d) => d.slug === c.diseno)).toBe(true);
      expect(c.galeria).toEqual([]);
      expect(c.hasta || "").toBe("");
      expect(coloresDe(c).fondo).toMatch(/^#/);
    }
  });
  it("limpiar dos veces da lo mismo", () => {
    const c = normalizarContenido({ diseno: "gala", titulo: "Hola *vos*", puntos: ["a", "", "b"], colores: PALETAS[0].colores });
    expect(normalizarContenido(c)).toEqual(c);
  });
  it("un boton publico no puede llevar a algo que no sea https", () => {
    for (const m of ["javascript:alert(1)", "http://x.com", "data:text/html,1", "//x.com"]) {
      expect(enlaceValido(m)).toBe("");
      expect(fotoValida(m)).toBe("");
    }
    expect(fotoValida("/fotos-landing/c-tul.jpg")).toBe("/fotos-landing/c-tul.jpg");
  });
  it("la letra se lee aunque los colores elegidos no combinen", () => {
    const l = coloresLegibles({ fondo: "#ffffff", acento: "#fffff0", texto: "#ffff00" });
    expect(contraste(l.texto, "#ffffff")).toBeGreaterThanOrEqual(4.5);
  });
  it("el producto viaja como tipo:ref", () => {
    for (const slug of TIPOS_DE_PRODUCTO) if (slug !== "otro") expect(leerProducto(`${slug}:algo`)).toEqual({ tipo: slug, ref: "algo" });
    expect(leerProducto("raro:algo")).toBeNull();
  });
});

describe("la migracion de paginas_oferta", () => {
  const sql = readFileSync(join(raiz, "supabase/migrations/20261229_4_paginas_de_oferta.sql"), "utf8");
  it("cierra la tabla y le da permiso al servidor", () => {
    expect(sql).toMatch(/enable row level security/);
    expect(sql).toMatch(/create policy/);
    expect(sql).toMatch(/to service_role/);
  });
});

describe("los enlaces de una clase", () => {
  it("reconoce Spotify y YouTube y arma el reproductor", () => {
    expect(sitioDe("https://open.spotify.com/intl-es/playlist/37i9dQZF1DXcBWIGoYBM5M?si=a").incrustado).toBe("https://open.spotify.com/embed/playlist/37i9dQZF1DXcBWIGoYBM5M");
    for (const u of ["https://youtu.be/dQw4w9WgXcQ?t=3", "https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=x", "https://m.youtube.com/shorts/dQw4w9WgXcQ"]) {
      expect(sitioDe(u).incrustado).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    }
  });
  it("un sitio que se hace pasar por otro no se incrusta", () => {
    for (const u of ["https://spotify.com.malo.com/playlist/37i9dQZF1DXcBWIGoYBM5M", "https://notyoutube.com/watch?v=dQw4w9WgXcQ"]) expect(sitioDe(u).incrustado).toBeNull();
    expect(limpiarEnlace("https://spotify.com@malo.com/x")).toBeNull();
  });
  it("acepta sin https y descarta lo peligroso y lo repetido", () => {
    expect(limpiarEnlace("youtu.be/dQw4w9WgXcQ")).toBe("https://youtu.be/dQw4w9WgXcQ");
    expect(limpiarEnlace("javascript:alert(1)")).toBeNull();
    expect(leerEnlaces(JSON.stringify([{ url: "https://a.com" }, { url: "https://a.com" }, { url: "hola mundo" }, null]))).toEqual([{ titulo: "", url: "https://a.com/" }]);
    expect(leerEnlaces("{roto")).toEqual([]);
  });
});

describe("los datos para Google", () => {
  it("una pregunta con </script> no rompe la pagina", () => {
    expect(comoJsonLd([{ a: "</script><b>" }])).not.toContain("<");
  });
  it("sin precios de la base no se inventa ninguno", () => {
    expect(preguntasDeClasesOnline([]).map((x) => x.r).join(" ")).not.toContain("€");
  });
});
