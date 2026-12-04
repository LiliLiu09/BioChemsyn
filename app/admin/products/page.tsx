import { getLocale } from "@/lib/locale-server";
import { localizePath } from "@/lib/i18n";
import { redirect } from "next/navigation";
import { isAdminAuthed } from "@/lib/adminAuth";
import { getCategoryTree, getProducts } from "@/lib/cms";
import { AdminShell } from "@/components/AdminShell";
import { ProductEditor } from "@/components/ProductEditor";

export default async function AdminProductsPage() {
  if (!(await isAdminAuthed())) {
    redirect(localizePath("/admin/login", await getLocale()));
  }

  const products = await getProducts({ includeInactive: true });

  return (
    <AdminShell>
      <ProductEditor initialProducts={products} categoryTree={await getCategoryTree()} />
    </AdminShell>
  );
}
