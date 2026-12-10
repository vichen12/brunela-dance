"use client";

import { useState } from "react";
import type { Opcion } from "@/src/features/studio/catalogo-clases";

/**
 * Seleccion multiple en fichas, no un <select multiple>.
 *
 * POR QUE NO `<select multiple>`
 *   Porque para elegir dos cosas hay que saber que se hace con Ctrl, y en el
 *   telefono directamente no se puede. Brunela carga clases desde donde este.
 *   Fichas tildables: se ve lo elegido sin desplegar nada y se toca con el dedo.
 *
 * COMO VIAJA AL SERVIDOR
 *   Un <input type="hidden"> por opcion elegida, todos con el MISMO `name`. Asi
 *   `formData.getAll(name)` devuelve la lista completa, sin separar por comas,
 *   que es lo que hacia que "Fit Ball, Mat" se guardara como un solo material.
 *
 * ⚠️ Los checkbox de verdad quedan afuera del formulario a proposito
 *    (`name` solo en los hidden). Un checkbox sin marcar no manda nada y uno
 *    marcado manda "on": mezclarlos daria una lista de "on".
 */

type Props = {
  name: string;
  opciones: readonly Opcion[];
  /** Lo que ya estaba guardado. */
  inicial?: string[];
  /** Tildar esta opcion destilda todas las demas, y viceversa. */
  excluyente?: string;
  disabled?: boolean;
  /** Bloquea el envio con un mensaje del navegador si no se eligio nada. */
  requerido?: boolean;
  mensajeRequerido?: string;
  /**
   * Se llama con la lista completa cada vez que cambia.
   *
   * Existe para que quien envuelve a este componente pueda mostrar un aviso sin
   * duplicar el estado -- que es donde las dos copias se desincronizan y el
   * aviso empieza a hablar de una seleccion que ya no es la que hay.
   */
  onCambio?: (elegidos: string[]) => void;
  /**
   * Agrega una ficha "Otro" que abre un campo para escribir una opcion nueva
   * (materiales, 2026-10-25). Lo escrito viaja como texto en el mismo `name`.
   * Con esto, lo que ya estaba guardado y no esta en `opciones` NO se pierde:
   * se muestra como ficha elegida.
   */
  permitirOtro?: boolean;
  /** Arregla lo que se escribio (espacios, largo). Por defecto, trim. */
  limpiarOtro?: (texto: string) => string;
};

export function SelectorMultiple({
  name,
  opciones,
  inicial = [],
  excluyente,
  disabled = false,
  requerido = false,
  mensajeRequerido = "Elegí al menos una opción.",
  onCambio,
  permitirOtro = false,
  limpiarOtro = (t) => t.trim(),
}: Props) {
  // Con "Otro", lo guardado que no esta en el catalogo se conserva como ficha.
  const [extras, setExtras] = useState<Opcion[]>(() =>
    permitirOtro
      ? inicial.filter((s) => s && !opciones.some((o) => o.slug === s)).map((s) => ({ slug: s, label: s }))
      : []
  );
  const todas = [...opciones, ...extras];
  const [elegidos, setElegidos] = useState<string[]>(() =>
    inicial.filter((s) => opciones.some((o) => o.slug === s) || (permitirOtro && !!s))
  );
  const [escribiendo, setEscribiendo] = useState(false);
  const [texto, setTexto] = useState("");

  function agregarOtro() {
    const limpio = limpiarOtro(texto);
    if (!limpio) return;
    // Si ya existe (por slug o por nombre, sin importar mayusculas), se elige esa.
    const igual = todas.find((o) => o.slug.toLowerCase() === limpio.toLowerCase() || o.label.toLowerCase() === limpio.toLowerCase());
    const slug = igual?.slug ?? limpio;
    if (!igual) setExtras((xs) => [...xs, { slug, label: limpio }]);
    if (!elegidos.includes(slug)) {
      const siguiente = [...elegidos.filter((s) => s !== excluyente), slug];
      setElegidos(siguiente);
      onCambio?.(siguiente);
    }
    setTexto("");
    setEscribiendo(false);
  }

  function alternar(slug: string) {
    // Se calcula el siguiente valor a mano en vez de con el updater funcional
    // porque `onCambio` tiene que recibirlo. Avisar desde dentro del updater
    // seria escribir estado de otro componente durante un render de este, que
    // React rechaza; y avisar despues de setElegidos con la variable vieja
    // mandaria siempre la seleccion anterior.
    const estaba = elegidos.includes(slug);
    const siguiente = estaba
      ? elegidos.filter((s) => s !== slug)
      : // "Sin material" y un material son contradictorios: el ultimo toque gana.
        excluyente && slug === excluyente
        ? [slug]
        : [...elegidos.filter((s) => s !== excluyente), slug];

    setElegidos(siguiente);
    onCambio?.(siguiente);
  }

  return (
    <div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {todas.map((opcion) => {
          const activo = elegidos.includes(opcion.slug);
          return (
            <button
              key={opcion.slug}
              type="button"
              disabled={disabled}
              aria-pressed={activo}
              onClick={() => alternar(opcion.slug)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                minHeight: 38,
                padding: "7px 14px 7px 9px",
                borderRadius: 99,
                cursor: disabled ? "default" : "pointer",
                fontFamily: "inherit",
                fontSize: 13,
                fontWeight: activo ? 800 : 700,
                lineHeight: 1.3,
                textAlign: "left",
                opacity: disabled ? 0.55 : 1,
                // Elegida: rubor con texto en --pink-deep, que es el coral que
                // se lee sobre claro. Un relleno coral entero con texto blanco
                // no llega a 4.5:1 (ver CLAUDE.md, decisiones).
                background: activo ? "#FDECEC" : "#fff",
                color: activo ? "#B03A3E" : "#3B2A2C",
                border: `1.5px solid ${activo ? "#E64F55" : "#E9CFC5"}`,
                boxShadow: activo ? "0 8px 18px -12px rgba(230,79,85,.7)" : "none",
                transition: "background .2s, border-color .2s, box-shadow .2s, color .2s",
              }}
            >
              <span
                aria-hidden
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: 20,
                  height: 20,
                  borderRadius: 99,
                  flexShrink: 0,
                  background: activo ? "#E64F55" : "#FFF2EE",
                  border: `1.5px solid ${activo ? "#E64F55" : "#E9CFC5"}`,
                  transition: "background .2s, border-color .2s",
                }}
              >
                {activo && (
                  <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                    <path
                      d="M1.5 5.2l2.4 2.4L8.5 3"
                      stroke="#fff"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
              </span>
              {opcion.label}
            </button>
          );
        })}

        {permitirOtro && !escribiendo && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => setEscribiendo(true)}
            style={{
              display: "inline-flex", alignItems: "center", gap: 7, minHeight: 38, padding: "7px 14px",
              borderRadius: 99, cursor: disabled ? "default" : "pointer", fontFamily: "inherit", fontSize: 13,
              fontWeight: 800, color: "#B03A3E", background: "#fff", border: "1.5px dashed #E9CFC5",
              opacity: disabled ? 0.55 : 1,
            }}
          >
            <span aria-hidden style={{ fontSize: 16, lineHeight: 1 }}>+</span> Otro
          </button>
        )}
        {permitirOtro && escribiendo && (
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: 4, borderRadius: 99, border: "1.5px solid #E64F55", background: "#fff" }}>
            <input
              autoFocus
              value={texto}
              maxLength={60}
              placeholder="Escribí el material"
              aria-label="Material nuevo"
              onChange={(e) => setTexto(e.target.value)}
              onKeyDown={(e) => {
                // Enter agrega y NO envia el formulario de la clase.
                if (e.key === "Enter") { e.preventDefault(); agregarOtro(); }
                if (e.key === "Escape") { setEscribiendo(false); setTexto(""); }
              }}
              style={{ border: 0, outline: "none", padding: "6px 10px", fontFamily: "inherit", fontSize: 13, minWidth: 170, background: "transparent", color: "#3B2A2C" }}
            />
            <button type="button" onClick={agregarOtro} style={{ border: 0, borderRadius: 99, padding: "6px 14px", background: "#E64F55", color: "#fff", fontFamily: "inherit", fontWeight: 800, fontSize: 12.5, cursor: "pointer" }}>Agregar</button>
            <button type="button" aria-label="Cancelar" onClick={() => { setEscribiendo(false); setTexto(""); }} style={{ border: 0, background: "transparent", color: "#8A6F68", fontSize: 16, cursor: "pointer", padding: "0 8px" }}>×</button>
          </span>
        )}
      </div>

      {elegidos.map((slug) => (
        <input key={slug} type="hidden" name={name} value={slug} />
      ))}

      {/*
        La validacion del navegador necesita un control VISIBLE y enfocable: un
        input oculto con `required` hace que el formulario se niegue a enviarse
        sin decir por que -- el navegador intenta enfocar algo que no se ve y
        abandona en silencio. Por eso este queda de 1px, transparente y encima
        de las fichas, para que el globito salga apuntando a ellas.
      */}
      {requerido && (
        <input
          tabIndex={-1}
          data-campo={name}
          required={elegidos.length === 0}
          value={elegidos.join(",")}
          onChange={() => {}}
          onInvalid={(e) => e.currentTarget.setCustomValidity(mensajeRequerido)}
          onInput={(e) => e.currentTarget.setCustomValidity("")}
          style={{
            width: 1,
            height: 1,
            padding: 0,
            margin: "-1px 0 0",
            border: "none",
            opacity: 0,
            position: "relative",
            display: "block",
          }}
        />
      )}
    </div>
  );
}
