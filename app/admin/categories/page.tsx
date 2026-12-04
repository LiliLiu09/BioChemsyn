import { getLocale } from "@/lib/locale-server";
import { localizePath } from "@/lib/i18n";
import { redirect } from "next/navigation";
import { isAdminAuthed } from "@/lib/adminAuth";
import { getCategoryTree, getProducts } from "@/lib/cms";
import { productChildSlugs } from "@/lib/category-tree";
import { AdminShell } from "@/components/AdminShell";
import { CategoryManager } from "@/components/CategoryManager";

export default async function AdminCategoriesPage() {
  if (!(await isAdminAuthed())) {
    redirect(localizePath("/admin/login", await getLocale()));
  }
  const [tree, products] = await Promise.all([getCategoryTree(), getProducts({ includeInactive: true })]);
  const counts: Record<string, number> = {};
  let uncategorised = 0;
  for (const product of products.filter((item) => !item.deletedAt)) {
    const slugs = productChildSlugs(product, tree);
    for (const slug of slugs) counts[slug] = (counts[slug] || 0) + 1;
    if (!slugs.length) uncategorised += 1;
  }
  return (
    <AdminShell>
      <CategoryManager initialTree={tree} counts={counts} uncategorised={uncategorised} />
    </AdminShell>
  );
}
