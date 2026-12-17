"use client";

/**
 * Tocar la foto o el titulo de una tarjeta abre lo mismo que su "Editar".
 * `objetivo` es el id de ese boton, o del <details> que lo contiene.
 * Sin `children` es una capa transparente para poner encima de la foto.
 */
export function AbrirFicha({ objetivo, etiqueta, children }: { objetivo: string; etiqueta: string; children?: React.ReactNode }) {
  function abrir() {
    const el = document.getElementById(objetivo);
    if (el instanceof HTMLDetailsElement) {
      el.open = true;
      el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    } else {
      el?.click();
    }
  }
  return children ? (
    <button type="button" className="ad-abrir" onClick={abrir} title={etiqueta}>{children}</button>
  ) : (
    <button type="button" className="ad-abrir-capa" onClick={abrir} aria-hidden="true" tabIndex={-1} title={etiqueta} />
  );
}
