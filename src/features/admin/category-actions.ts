"use server";

import { legible } from "@/src/features/admin/mensaje-legible";
import { revalidatePath } from "next/cache";
import { invalidarCategorias } from "@/src/lib/categorias";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/src/features/auth/guards";
import { createSupabaseAdminClient } from "@/src/lib/supabase/admin";
import { direccionLibre } from "@/src/lib/direccion-libre";

const categorySchema = z.object({
  id: z.string().uuid().optional().or(z.literal("")),
  nameEs: z.string().min(1),
  nameEn: z.string().optional(),
  descriptionEs: z.string().optional(),
  membershipTierRequired: z.enum(["none", "corps_de_ballet", "solista", "principal"]),
  coverImageUrl: z.string().optional(),
  sortOrder: z.coerce.number().int().min(0).default(0),
  isActive: z.boolean().default(true),
});

function redirectMsg(kind: "success" | "error", msg: string): never {
  redirect(`/admin/categories?${kind}=${encodeURIComponent(msg)}` as never);
}

export async function upsertCategoryAction(formData: FormData) {
  await requireAdmin();
  const supabase = await createSupabaseAdminClient();

  const parsed = categorySchema.safeParse({
    id: formData.get("id"),
    nameEs: formData.get("nameEs"),
    nameEn: formData.get("nameEn"),
    descriptionEs: formData.get("descriptionEs"),
    membershipTierRequired: formData.get("membershipTierRequired"),
    coverImageUrl: formData.get("coverImageUrl"),
    sortOrder: formData.get("sortOrder"),
    // Al CREAR no hay casilla "Activa" (esta solo al editar): sin esto la
    // categoria nueva nacia apagada y Brunela no la veia en ningun lado.
    isActive: formData.get("id") ? formData.get("isActive") === "on" : true,
  });

  if (!parsed.success) {
    redirectMsg("error", "Datos de categoría inválidos.");
  }

  const payload = {
    name_i18n: {
      es: parsed.data.nameEs.trim(),
      ...(parsed.data.nameEn?.trim() ? { en: parsed.data.nameEn.trim() } : {}),
    },
    description_i18n: {
      es: parsed.data.descriptionEs?.trim() ?? "",
    },
    membership_tier_required: parsed.data.membershipTierRequired,
    cover_image_url: parsed.data.coverImageUrl?.trim() || null,
    sort_order: parsed.data.sortOrder,
    is_active: parsed.data.isActive,
  };

  const result = parsed.data.id
    ? await supabase.from("categories").update(payload).eq("id", parsed.data.id)
    // La direccion sale del nombre al crear y no cambia al editar (2026-11-09).
    : await supabase.from("categories").insert({ ...payload, slug: await direccionLibre(supabase, "categories", parsed.data.nameEs) });

  if (result.error) {
    redirectMsg("error", legible(result.error));
  }

  // Sin esto, Brunela crea una categoria y no la ve hasta que expire el cache.
  invalidarCategorias();
  revalidatePath("/admin/categories");
  revalidatePath("/admin/videos");
  revalidatePath("/dashboard/library");
  redirectMsg("success", "Categoría guardada.");
}

export async function deleteCategoryAction(formData: FormData) {
  await requireAdmin();
  const supabase = await createSupabaseAdminClient();
  const id = String(formData.get("id") ?? "");

  // Borrar una en uso dejaria esas clases con un nombre crudo: se apaga.
  const { data: cat } = await supabase.from("categories").select("slug").eq("id", id).maybeSingle<{ slug: string }>();
  if (cat) {
    const { count } = await supabase.from("videos").select("id", { count: "exact", head: true }).contains("category_slugs", [cat.slug]);
    if (count) redirectMsg("error", `No se borró: ${count === 1 ? "la usa 1 clase" : `la usan ${count} clases`}. Sacásela primero, o apagala.`);
  }

  const { error } = await supabase.from("categories").delete().eq("id", id);

  if (error) {
    redirectMsg("error", legible(error));
  }

  // Sin esto, Brunela crea una categoria y no la ve hasta que expire el cache.
  invalidarCategorias();
  revalidatePath("/admin/categories");
  redirectMsg("success", "Categoría eliminada.");
}
