import { getSubscriptionCatalog } from "@/src/lib/stripe/catalog";
import { PLANES_TEXTO, type PlanConPrecio } from "@/src/lib/seo";

/** Los planes con el precio que se cobra hoy. Sin base, lista vacia: antes no decir un precio que decir uno viejo. */
export async function planesConPrecio(): Promise<PlanConPrecio[]> {
  try {
    const catalogo = await getSubscriptionCatalog();
    return (catalogo?.tiers ?? []).flatMap((t) => (PLANES_TEXTO[t.tier] ? [{ ...PLANES_TEXTO[t.tier], mes: String(t.amount_monthly), anual: String(t.amount_yearly) }] : []));
  } catch {
    return [];
  }
}
