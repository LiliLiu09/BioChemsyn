import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { adminDenied } from "@/lib/adminAuth";
import { getCategoryTree, getProducts, saveProducts } from "@/lib/cms";
import { syncEnglishCategory } from "@/lib/category-tree";
import type { Product } from "@/lib/types";
import { isEnglishContent } from "@/lib/content-locale";
import { translate } from "@/lib/i18n";
import { contentSaveError, requestLocale } from "../content-errors";
import { englishProductCategory } from "@/lib/product-category-translations";
import { normalizeProductPriority } from "@/lib/product-priority";

function nextProductId(products: Array<Pick<Product, "id">>) {
  const maxId = products.reduce((max, product) => {
    const match = product.id.match(/^p-(\d+)$/);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
  return `p-${maxId + 1}`;
}

function normalizeProduct(product: Product, fallbackId: string): Product {
  const english = product.translations?.en;
  return {
    ...product,
    priority: normalizeProductPriority(product.priority),
    id: product.id || fallbackId,
    status: product.status === "draft" ? "draft" : "published",
    deletedAt: product.deletedAt || "",
    catalogNo: product.catalogNo || product.sku || "",
    sku: product.sku || product.catalogNo || "",
    synonyms: product.synonyms || "",
    molecularWeight: product.molecularWeight || "",
    category: product.category || "",
    brand: product.brand || "",
    purity: product.purity || "",
    leadTime: product.leadTime || "",
    image: product.image || "",
    details: product.details || "",
    references: product.references || "",
    certificate: product.certificate || "",
    scaleNote: product.scaleNote || "",
    stock: Number(product.stock || 0),
    price: Number(product.price || 0),
    tags: Array.isArray(product.tags) ? product.tags : [],
    translations: english ? {
      ...product.translations,
      en: {
        ...english,
        nameEn: english.nameEn === undefined ? product.nameEn.trim() : english.nameEn.trim(),
        category: english.category === undefined ? englishProductCategory(product.category) : english.category.trim()
      }
    } : product.translations
  };
}

export async function GET() {
  const denied = await adminDenied();
  if (denied) return denied;
  const products = await getProducts({ includeInactive: true });
  return NextResponse.json({ products });
}

export async function PUT(request: Request) {
  const denied = await adminDenied();
  if (denied) return denied;
  const body = (await request.json()) as { products?: Product[]; merge?: boolean };
  if (body.products?.some((product) => product.priority !== undefined && product.priority !== null && normalizeProductPriority(product.priority) === null)) {
    return NextResponse.json({ error: "Priority must be a positive whole number or null." }, { status: 400 });
  }
  if (body.merge === true && (!body.products?.length || body.products.some((product) => !product.id))) {
    return NextResponse.json({ error: "A product ID is required for a partial update." }, { status: 400 });
  }
  let nextIdNumber = Number(nextProductId(body.products || []).replace(/^p-/, ""));
  const categoryTree = await getCategoryTree();
  const products = (body.products || []).map((product) => {
    const normalized = syncEnglishCategory(normalizeProduct(product, `p-${nextIdNumber}`), categoryTree);
    if (!product.id) nextIdNumber += 1;
    return normalized;
  });

  if (products.some((product) => product.translations?.en?.published === true && (
    !isEnglishContent(product.translations.en.nameEn || product.nameEn)
    || !isEnglishContent(product.translations.en.category)
  ))) {
    return NextResponse.json({ code: "ENGLISH_TRANSLATION_INCOMPLETE", error: translate(requestLocale(request), "发布英文产品前，请填写正确的英文名称和英文分类。", "Enter an English product name and category before publishing the English version.") }, { status: 400 });
  }
  try { await saveProducts(products, { merge: body.merge === true }); } catch (error) { return contentSaveError(error, request); }
  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true, products });
}
