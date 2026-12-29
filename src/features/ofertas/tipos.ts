import type { TipoProducto } from "./reglas";

/** Lo que la pagina muestra del producto, ya resuelto en el servidor. */
export type ProductoDePagina = {
  tipo: TipoProducto;
  /** false = no se puede comprar hoy (sin publicar, sin precio, ya paso). */
  disponible: boolean;
  /** Por que no, para el panel. */
  motivo: string | null;
  nombre: string;
  descripcion: string;
  foto: string | null;
  /** "24,90 €", "Gratis"… null = no hay que mostrar. */
  precio: string | null;
  precioAntes: string | null;
  descuento: number | null;
  /** "un solo pago, tuyo para siempre", "al mes". */
  detallePrecio: string | null;
  href: string;
  /** Fin de la oferta del pack. */
  ofertaHasta: string | null;
  /** "Sábado 10 de enero · 19:00 (hora de Madrid)". */
  fecha: string | null;
  soloPara: string | null;
  incluye: string[];
  clases: { titulo: string; minutos: number; portada: string | null }[];
  /** Para la ficha de Google. */
  importe: { valor: string; moneda: string } | null;
};
