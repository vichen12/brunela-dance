"use client";

import { Desplegable } from "@/components/desplegable";
import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { motion, MotionConfig, type Variants } from "motion/react";

/*
 * Piezas animadas de la biblioteca (/dashboard/library).
 *
 * La pagina es de servidor y sigue leyendo todo con RLS; esto solo pone el
 * movimiento. Por la frontera viajan cadenas, numeros y JSX ya renderizado,
 * nunca funciones (trampa 6 de CLAUDE.md).
 *
 * Con "reducir movimiento" activado, MotionConfig apaga las transiciones.
 */

const SUAVE = [0.16, 1, 0.3, 1] as const;

export function Movimiento({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

/** Una linea de titular que sube desde abajo de una mascara. */
export function Revelar({ children, retraso = 0 }: { children: React.ReactNode; retraso?: number }) {
  return (
    <span style={{ display: "block", overflow: "hidden", paddingBottom: "0.08em" }}>
      <motion.span
        style={{ display: "block" }}
        initial={{ y: "105%" }}
        animate={{ y: 0 }}
        transition={{ duration: 0.9, delay: retraso, ease: SUAVE }}
      >
        {children}
      </motion.span>
    </span>
  );
}

/** Aparece subiendo, con retraso opcional. */
export function Aparecer({ children, retraso = 0, className }: { children: React.ReactNode; retraso?: number; className?: string }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.7, delay: retraso, ease: SUAVE }}
    >
      {children}
    </motion.div>
  );
}

const grilla: Variants = {
  oculto: {},
  visible: { transition: { staggerChildren: 0.05, delayChildren: 0.15 } },
};

const tarjeta: Variants = {
  oculto: { opacity: 0, y: 26, scale: 0.98 },
  visible: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.7, ease: SUAVE } },
};

/** La grilla: sus hijos `Item` entran escalonados. */
export function Grilla({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <motion.div className={className} variants={grilla} initial="oculto" animate="visible">
      {children}
    </motion.div>
  );
}

export function Item({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <motion.div className={className} variants={tarjeta}>
      {children}
    </motion.div>
  );
}

/**
 * Pildoras con un fondo que se DESLIZA hasta la activa (layoutId). Sirve para
 * las categorias y para el conmutador "Mis clases / Explorar todo".
 */
export function Pildoras({
  items, variante = "chip", etiqueta,
}: {
  items: { href: string; label: string; activa: boolean; ayuda?: string }[];
  variante?: "chip" | "segmento";
  etiqueta: string;
}) {
  const id = useId();
  const pildoras = (
    <>
      {items.map((it) => (
        <Link
          key={it.href + it.label}
          href={it.href as never}
          title={it.ayuda}
          aria-current={it.activa ? "page" : undefined}
          className={(variante === "segmento" ? "bib-seg-op" : "bib-pildora") + (it.activa ? " es-activa" : "")}
        >
          {it.activa && (
            <motion.span
              layoutId={"fondo-" + id}
              className={variante === "segmento" ? "bib-seg-fondo" : "bib-pildora-fondo"}
              transition={{ type: "spring", stiffness: 420, damping: 34 }}
            />
          )}
          <span className="bib-pildora-txt">{it.label}</span>
        </Link>
      ))}
    </>
  );
  if (variante === "segmento") return <nav aria-label={etiqueta} className="bib-seg">{pildoras}</nav>;
  return <TiraConFlechas etiqueta={etiqueta} activa={items.find((i) => i.activa)?.href}>{pildoras}</TiraConFlechas>;
}

/**
 * Fila que se corre al costado, con una flecha en cada punta donde quede algo
 * por ver (pedido 2026-12-29: las alumnas no se daban cuenta de que habia mas
 * categorias). Si entra todo, no hay flechas. Al entrar con una categoria
 * elegida, la deja a la vista.
 */
function TiraConFlechas({ etiqueta, activa, children }: { etiqueta: string; activa?: string; children: React.ReactNode }) {
  const tira = useRef<HTMLElement>(null);
  const [hay, setHay] = useState({ izq: false, der: false });

  const medir = useCallback(() => {
    const t = tira.current;
    if (!t) return;
    const izq = t.scrollLeft > 4;
    const der = t.scrollLeft + t.clientWidth < t.scrollWidth - 4;
    setHay((a) => (a.izq === izq && a.der === der ? a : { izq, der }));
  }, []);

  useEffect(() => {
    const t = tira.current;
    if (!t) return;
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(t);
    for (const h of Array.from(t.children)) ro.observe(h); // la fuente cambia el ancho al cargar
    return () => ro.disconnect();
  }, [medir, children]);

  useEffect(() => {
    const t = tira.current;
    const el = t?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!t || !el) return;
    // Solo la fila: scrollIntoView moveria tambien la pagina.
    const c = t.getBoundingClientRect();
    const e = el.getBoundingClientRect();
    if (e.left < c.left + 52 || e.right > c.right - 52) t.scrollLeft += e.left - c.left - (c.width - e.width) / 2;
  }, [activa]);

  function correr(sentido: 1 | -1) {
    const t = tira.current;
    if (!t) return;
    const quieto = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    t.scrollBy({ left: sentido * Math.max(160, t.clientWidth * 0.7), behavior: quieto ? "auto" : "smooth" });
  }

  return (
    <div className={"bib-tira" + (hay.izq ? " hay-izq" : "") + (hay.der ? " hay-der" : "")}>
      <nav ref={tira} aria-label={etiqueta} className="bib-pildoras" onScroll={medir}>{children}</nav>
      {hay.izq && (
        <button type="button" className="bib-flecha bib-flecha--izq" aria-label={`${etiqueta}: ver anteriores`} onClick={() => correr(-1)}>
          <ChevronLeft size={20} strokeWidth={2.6} aria-hidden="true" />
        </button>
      )}
      {hay.der && (
        <button type="button" className="bib-flecha bib-flecha--der" aria-label={`${etiqueta}: ver más`} onClick={() => correr(1)}>
          <ChevronRight size={20} strokeWidth={2.6} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

/**
 * Desplegable que aplica el filtro al cambiarlo. El formulario sigue siendo
 * GET: sin JavaScript se aplica con el boton que la pagina deja en <noscript>.
 */
export function SelectAuto({
  name, defaultValue, opciones, etiqueta,
}: {
  name: string;
  defaultValue: string;
  opciones: { key: string; label: string }[];
  etiqueta: string;
}) {
  return (
    <Desplegable
      variante="pildora"
      name={name}
      defaultValue={defaultValue}
      etiqueta={etiqueta}
      prefijo={etiqueta}
      autoEnviar
      opciones={opciones.map((o) => ({ value: o.key, label: o.label }))}
    />
  );
}
