import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { AdminBoton } from "@/components/admin-ui";
import { EditorDePagina } from "@/components/oferta/editor-de-pagina";
import { requireAdmin } from "@/src/features/auth/guards";
import { leerPaginaDelPanel } from "@/src/features/ofertas/paginas";
import { opcionesDeProducto, resolverProducto } from "@/src/features/ofertas/productos";

export const dynamic = "force-dynamic";

export default async function EditarPaginaDeOferta({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const pagina = await leerPaginaDelPanel((await params).id);
  if (!pagina) notFound();
  const [producto, opciones] = await Promise.all([resolverProducto(pagina.tipo, pagina.ref, pagina.contenido), opcionesDeProducto()]);
  const valor = `${pagina.tipo}:${pagina.ref}`;
  // Algo que se dejo de vender igual tiene que verse elegido, con su aviso.
  if (!opciones.some((o) => o.value === valor)) opciones.unshift({ value: valor, label: `${producto.nombre} (ya no está a la venta)` });

  return (
    <main style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div><AdminBoton href="/admin/ofertas"><ArrowLeft size={15} strokeWidth={2.2} aria-hidden="true" /> Todas las páginas</AdminBoton></div>
      <EditorDePagina
        id={pagina.id} slug={pagina.slug} nombre={pagina.nombre} publicada={pagina.publicada}
        contenido={pagina.contenido} producto={producto} productoValor={valor} opciones={opciones}
      />
    </main>
  );
}
