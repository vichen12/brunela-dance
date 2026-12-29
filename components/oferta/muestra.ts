import { normalizarContenido } from "@/src/features/ofertas/reglas";
import type { ProductoDePagina } from "@/src/features/ofertas/tipos";

/** Contenido de muestra para las miniaturas de los diseños. No se publica. */
export const PRODUCTO_MUESTRA: ProductoDePagina = {
  tipo: "pack", disponible: true, motivo: null, nombre: "Pack Iniciación", descripcion: "", foto: null,
  precio: "24,90 €", precioAntes: null, descuento: null, detallePrecio: "un solo pago, tuyo para siempre", href: "#", ofertaHasta: null, fecha: null, soloPara: null, incluye: [], clases: [], importe: null,
};
const FOTOS: Record<string, string> = {
  editorial: "c-retrato", escenario: "c-tul", rubor: "c-cintas", revista: "c-cambre", invitacion: "c-retrato",
  galeria: "c-barra", flash: "c-split", cartel: "c-pike", carta: "c-retrato", gala: "c-tul",
};
export const contenidoMuestra = (diseno: string) => normalizarContenido({
  diseno, titulo: "Volvé a *bailar*", ceja: "Pack de clases", bajada: "Clases para hacer en casa, a tu ritmo.", boton: "Lo quiero", animacion: "ninguna",
  foto: `/fotos-landing/${FOTOS[diseno] ?? "c-retrato"}.jpg`,
});

/** Las fotos de la web, para elegir sin subir nada. */
export const FOTOS_DE_LA_WEB = ["retrato", "barra", "barra2", "cambre", "cintas", "cou", "mermaid", "pelota", "pies", "pike", "piso", "split", "suelo", "tul"]
  .map((n) => ({ url: `/fotos-landing/c-${n}.jpg`, vista: `/fotos-landing/m-${n}.jpg`, titulo: `Foto: ${n}` }));
