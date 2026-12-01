"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Product, ProductTranslation } from "@/lib/types";
import { productEditText } from "@/lib/product-edit-text";
import { downloadProductExport } from "@/lib/product-export";
import { isEnglishContent, localizeProduct } from "@/lib/content-locale";
import type { Locale } from "@/lib/i18n";
import { FEATURED_PRODUCT_TAG, isRecommendedProduct, isRecommendedProductTag, RECOMMENDED_PRODUCT_TAG } from "@/lib/product-tags";
import { compareProductPriority, MAX_PRODUCT_PRIORITY, normalizeProductPriority } from "@/lib/product-priority";
import { bilingualProductErrors, englishTranslationFor, withBilingualPublication } from "@/lib/product-publication";

const defaultProductImage = "/product-default-kasons.png";

const emptyProduct: Product = {
  id: "",
  status: "draft",
  deletedAt: "",
  sku: "",
  catalogNo: "",
  cas: "",
  nameCn: "",
  nameEn: "",
  synonyms: "",
  category: "",
  brand: "",
  formula: "",
  molecularWeight: "",
  purity: "",
  stock: 0,
  packageSize: "",
  price: 0,
  leadTime: "",
  image: defaultProductImage,
  details: "",
  references: "",
  certificate: "",
  scaleNote: "",
  tags: []
};

const csvHeaderMap: Record<string, keyof Product> = {
  id: "id",
  status: "status",
  "状态": "status",
  priority: "priority",
  "优先程度": "priority",
  "优先级": "priority",
  sku: "sku",
  "catalog no": "catalogNo",
  catalog: "catalogNo",
  catalogno: "catalogNo",
  "catalog #": "catalogNo",
  "产品编号": "catalogNo",
  "货号": "catalogNo",
  cas: "cas",
  "cas号": "cas",
  "cas number": "cas",
  "中文名": "nameCn",
  "中文名称": "nameCn",
  namecn: "nameCn",
  "英文名": "nameEn",
  "英文名称": "nameEn",
  nameen: "nameEn",
  synonyms: "synonyms",
  "同义词": "synonyms",
  category: "category",
  "分类": "category",
  "产品分类": "category",
  brand: "brand",
  "品牌": "brand",
  formula: "formula",
  "分子式": "formula",
  molecularweight: "molecularWeight",
  "molecular weight": "molecularWeight",
  "分子量": "molecularWeight",
  purity: "purity",
  "纯度": "purity",
  stock: "stock",
  "库存": "stock",
  "现货": "stock",
  packagesize: "packageSize",
  "pack size": "packageSize",
  "package size": "packageSize",
  "包装": "packageSize",
  price: "price",
  "价格": "price",
  leadtime: "leadTime",
  "lead time": "leadTime",
  "货期": "leadTime",
  image: "image",
  "图片": "image",
  "图片地址": "image",
  details: "details",
  "基本信息": "details",
  references: "references",
  "参考文献": "references",
  certificate: "certificate",
  "质检证书": "certificate",
  scalenote: "scaleNote",
  "scale note": "scaleNote",
  "规模说明": "scaleNote",
  tags: "tags",
  "标签": "tags"
};

const gridColumns: Array<{ key: keyof Product; label: string }> = [
  { key: "priority", label: "优先程度" },
  { key: "id", label: "ID" },
  { key: "status", label: "状态" },
  { key: "sku", label: "SKU" },
  { key: "catalogNo", label: "产品编号" },
  { key: "nameCn", label: "中文名" },
  { key: "nameEn", label: "英文名" },
  { key: "category", label: "产品分类" },
  { key: "cas", label: "CAS 号" },
  { key: "formula", label: "分子式" },
  { key: "molecularWeight", label: "分子量" },
  { key: "purity", label: "纯度" },
  { key: "packageSize", label: "包装" },
  { key: "leadTime", label: "货期" },
  { key: "price", label: "价格" },
  { key: "stock", label: "库存" },
  { key: "brand", label: "品牌" },
  { key: "synonyms", label: "同义词" },
  { key: "image", label: "图片" },
  { key: "tags", label: "标签" },
  { key: "details", label: "基本信息" },
  { key: "references", label: "参考文献" },
  { key: "certificate", label: "质检证书" },
  { key: "scaleNote", label: "规模说明" },
  { key: "deletedAt", label: "删除时间" }
];

type ProductView = "all" | "deleted" | "draft" | "published";
type FeaturedFilter = "all" | "featured" | "regular";
type CompletenessFilter = "all" | "missing-image" | "missing-name" | "missing-cas" | "missing-formula" | "missing-weight";
type SortConfig = { key: keyof Product; direction: "asc" | "desc" } | null;

function nextProductId(products: Array<Pick<Product, "id">>) {
  const maxId = products.reduce((max, product) => {
    const match = product.id.match(/^p-(\d+)$/);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
  return `p-${maxId + 1}`;
}

function createProduct(seed?: Partial<Product>, fallbackId = "p-1"): Product {
  const catalogNo = seed?.catalogNo || seed?.sku || `SKU-${fallbackId.replace(/^p-/, "")}`;
  return {
    ...emptyProduct,
    id: seed?.id || fallbackId,
    ...seed,
    priority: normalizeProductPriority(seed?.priority),
    status: seed?.status === "draft" ? "draft" : seed?.status === "published" ? "published" : "published",
    deletedAt: seed?.deletedAt || "",
    catalogNo,
    sku: seed?.sku || catalogNo,
    stock: Number(seed?.stock || 0),
    price: Number(seed?.price || 0),
    image: seed?.image?.trim() || defaultProductImage,
    tags: Array.isArray(seed?.tags) ? seed.tags : typeof seed?.tags === "string" ? String(seed.tags).split(/[;，,]/).map((tag) => tag.trim()).filter(Boolean) : []
  };
}

function normalizeHeader(header: string) {
  return header.replace(/^\ufeff/, "").trim().replace(/[\s_-]+/g, " ").toLowerCase();
}

function parseCsv(text: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const next = text[index + 1];

    if (char === '"' && inQuotes && next === '"') {
      cell += '"';
      index += 1;
      continue;
    }

    if (char === '"') {
      inQuotes = !inQuotes;
      continue;
    }

    if (char === "," && !inQuotes) {
      row.push(cell.trim());
      cell = "";
      continue;
    }

    if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && next === "\n") index += 1;
      row.push(cell.trim());
      if (row.some((value) => value.length > 0)) rows.push(row);
      row = [];
      cell = "";
      continue;
    }

    cell += char;
  }

  row.push(cell.trim());
  if (row.some((value) => value.length > 0)) rows.push(row);
  return rows;
}

function productValue(product: Product, key: keyof Product, locale: Locale) {
  if (key === "status") return product.deletedAt ? "已删除" : product.status === "draft" ? "草稿" : "已发布";
  if (key === "deletedAt") return product.deletedAt ? new Date(product.deletedAt).toLocaleString(locale === "en" ? "en-US" : "zh-CN") : "";
  const value = product[key];
  if (Array.isArray(value)) return value.join(locale === "en" ? ", " : "，");
  return String(value ?? "");
}

function sortableProductValue(product: Product, key: keyof Product, locale: Locale) {
  if (key === "price" || key === "stock") return Number(product[key] || 0);
  if (key === "molecularWeight") {
    const numericValue = Number.parseFloat(product.molecularWeight);
    if (Number.isFinite(numericValue)) return numericValue;
  }
  if (key === "deletedAt") return product.deletedAt ? new Date(product.deletedAt).getTime() : 0;
  return productValue(product, key, locale).trim().toLocaleLowerCase(locale === "en" ? "en-US" : "zh-CN");
}

function normalizeRows(rows: unknown[][]) {
  return rows
    .map((row) => row.map((value) => String(value ?? "").trim()))
    .filter((row) => row.some((value) => value.length > 0));
}

function transposeVerticalRows(rows: string[][]) {
  if (rows.length < 2) return rows;
  const firstColumn = rows.map((row) => normalizeHeader(row[0] || ""));
  const recognizedCount = firstColumn.filter((header) => csvHeaderMap[header]).length;
  const maxColumns = Math.max(...rows.map((row) => row.length));
  if (recognizedCount < 2 || maxColumns < 2) return rows;

  const headers = rows.map((row) => row[0] || "");
  const records: string[][] = [];
  for (let columnIndex = 1; columnIndex < maxColumns; columnIndex += 1) {
    records.push(rows.map((row) => row[columnIndex] || ""));
  }
  return [headers, ...records];
}

function draftHasProductData(draft: Partial<Product>) {
  return Boolean(
    draft.id ||
      draft.sku ||
      draft.catalogNo ||
      draft.cas ||
      draft.nameCn ||
      draft.nameEn ||
      draft.synonyms ||
      draft.category ||
      draft.brand ||
      draft.formula ||
      draft.molecularWeight ||
      draft.purity ||
      draft.packageSize ||
      draft.leadTime ||
      draft.image ||
      draft.details ||
      draft.references ||
      draft.certificate ||
      draft.scaleNote ||
      (Array.isArray(draft.tags) && draft.tags.length > 0) ||
      Number(draft.stock || 0) > 0 ||
      Number(draft.price || 0) > 0
  );
}

const requiredEnglishProductFields = ["nameEn", "category"];

import { useAdminLanguage, contentErrorMessage } from "@/components/admin-language";
import { useLanguage } from "@/components/LanguageProvider";
import { isEnglishReady } from "@/components/TranslationEditor";

const pairedProductFields: Array<{ key: keyof Product; englishKey: keyof ProductTranslation; zh: string; en: string; multiline?: boolean; required?: boolean }> = [
  { key: "nameCn", englishKey: "nameEn", zh: "中文名称", en: "English product name", required: true },
  { key: "category", englishKey: "category", zh: "产品分类", en: "English category", required: true },
  { key: "brand", englishKey: "brand", zh: "品牌", en: "Brand" },
  { key: "synonyms", englishKey: "synonyms", zh: "同义词", en: "Synonyms" },
  { key: "purity", englishKey: "purity", zh: "纯度", en: "Purity" },
  { key: "packageSize", englishKey: "packageSize", zh: "包装", en: "Pack size" },
  { key: "leadTime", englishKey: "leadTime", zh: "货期", en: "Lead time" },
  { key: "image", englishKey: "image", zh: "默认图片（上方设置）", en: "English image URL (optional override)" },
  { key: "tags", englishKey: "tags", zh: "标签", en: "English tags (comma-separated)" },
  { key: "details", englishKey: "details", zh: "基本信息", en: "Details", multiline: true },
  { key: "references", englishKey: "references", zh: "参考文献", en: "References", multiline: true },
  { key: "certificate", englishKey: "certificate", zh: "质检证书", en: "Certificate", multiline: true },
  { key: "scaleNote", englishKey: "scaleNote", zh: "规模说明", en: "Scale information", multiline: true }
];
export function ProductEditor({ initialProducts }: { initialProducts: Product[] }) {
  const { locale, t } = useAdminLanguage();
  const { t: translate } = useLanguage();
  const [products, setProducts] = useState(initialProducts.map((product) => createProduct(product)));
  const [activeId, setActiveId] = useState("");
  const [mode, setMode] = useState<"grid" | "detail">("grid");
  const [view, setView] = useState<ProductView>("all");
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [newCategory, setNewCategory] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [featuredFilter, setFeaturedFilter] = useState<FeaturedFilter>("all");
  const [completenessFilter, setCompletenessFilter] = useState<CompletenessFilter>("all");
  const [sortConfig, setSortConfig] = useState<SortConfig>({ key: "priority", direction: "asc" });
  const [newEnglishCategory, setNewEnglishCategory] = useState("");
  const [page, setPage] = useState(1);
  const [visibleColumnKeys, setVisibleColumnKeys] = useState<Array<keyof Product>>(() => gridColumns.map((column) => column.key));
  const [exporting, setExporting] = useState(false);
  const csvInputRef = useRef<HTMLInputElement>(null);
  const exportMenuRef = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      const menu = exportMenuRef.current;
      if (menu?.open && event.target instanceof Node && !menu.contains(event.target)) menu.open = false;
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      const menu = exportMenuRef.current;
      if (event.key === "Escape" && menu?.open) {
        menu.open = false;
        menu.querySelector("summary")?.focus();
      }
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, []);
  const active = products.find((product) => product.id === activeId);
  const english = active ? englishTranslationFor(active) : { nameEn: "", category: "", published: false };
  const englishReady = isEnglishReady(english, requiredEnglishProductFields);
  const updateEnglish = (key: string, value: string | string[] | boolean) => {
    if (!active) return;
    setProducts((current) => current.map((item) => {
      if (item.id !== active.id) return item;
      const en = { ...englishTranslationFor(item), [key]: value };
      if (!isEnglishReady(en, requiredEnglishProductFields)) en.published = false;
      return { ...item, ...(key === "nameEn" && typeof value === "string" ? { nameEn: value } : {}), translations: { ...item.translations, en } };
    }));
    if (key === "nameEn" || key === "category") {
      setErrors((current) => ({ ...current, [key === "nameEn" ? "englishName" : "englishCategory"]: "" }));
    }
  };
  const categories = useMemo(() => Array.from(new Set(products.map((product) => product.category.trim()).filter(Boolean))).sort(), [products]);
  const englishCategories = useMemo(() => Array.from(new Set(products.map((product) => englishTranslationFor(product).category?.trim() || "").filter(isEnglishContent))).sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" })), [products]);
  const visibleProducts = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLocaleLowerCase(locale === "en" ? "en-US" : "zh-CN");
    const filtered = products.filter((product) => {
      const matchesView = view === "deleted"
        ? Boolean(product.deletedAt)
        : !product.deletedAt && (view === "all" || product.status === view);
      if (!matchesView) return false;

      if (normalizedQuery) {
        const searchable = [
          product.id, product.sku, product.catalogNo, product.nameCn, product.nameEn,
          product.cas, product.synonyms, product.category, product.formula, ...product.tags
        ].join(" ").toLocaleLowerCase(locale === "en" ? "en-US" : "zh-CN");
        if (!searchable.includes(normalizedQuery)) return false;
      }
      if (categoryFilter !== "all" && product.category !== categoryFilter) return false;
      const isFeatured = product.tags.includes(FEATURED_PRODUCT_TAG);
      if (featuredFilter === "featured" && !isFeatured) return false;
      if (featuredFilter === "regular" && isFeatured) return false;
      if (completenessFilter === "missing-image" && product.image.trim() && product.image.trim() !== defaultProductImage) return false;
      if (completenessFilter === "missing-name" && (product.nameCn.trim() || product.nameEn.trim())) return false;
      if (completenessFilter === "missing-cas" && product.cas.trim()) return false;
      if (completenessFilter === "missing-formula" && product.formula.trim()) return false;
      if (completenessFilter === "missing-weight" && product.molecularWeight.trim()) return false;
      return true;
    });

    if (!sortConfig) return filtered;
    return filtered
      .map((product, index) => ({ product, index }))
      .sort((left, right) => {
        if (sortConfig.key === "priority") return compareProductPriority(left.product, right.product, sortConfig.direction) || left.index - right.index;
        const a = sortableProductValue(left.product, sortConfig.key, locale);
        const b = sortableProductValue(right.product, sortConfig.key, locale);
        const comparison = typeof a === "number" && typeof b === "number"
          ? a - b
          : String(a).localeCompare(String(b), locale === "en" ? "en-US" : "zh-CN", { numeric: true, sensitivity: "base" });
        return comparison === 0 ? left.index - right.index : comparison * (sortConfig.direction === "asc" ? 1 : -1);
      })
      .map(({ product }) => product);
  }, [products, view, searchQuery, categoryFilter, featuredFilter, completenessFilter, sortConfig, locale]);
  const counts = useMemo(() => {
    const activeProducts = products.filter((product) => !product.deletedAt);
    return {
      all: activeProducts.length,
      deleted: products.filter((product) => product.deletedAt).length,
      draft: activeProducts.filter((product) => product.status === "draft").length,
      published: activeProducts.filter((product) => product.status === "published").length
    };
  }, [products]);
  const pageSize = 30;
  const pageCount = Math.max(1, Math.ceil(visibleProducts.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pageStart = (currentPage - 1) * pageSize;
  const pageProducts = visibleProducts.slice(pageStart, pageStart + pageSize);
  const allSelected = pageProducts.length > 0 && pageProducts.every((product) => selectedIds.includes(product.id));
  const availableColumns = gridColumns.filter((column) => locale === "zh" || column.key !== "nameCn");
  const columns = availableColumns.filter((column) => visibleColumnKeys.includes(column.key));
  // Admins may preview their English drafts; public pages still enforce publication.
  const displayProduct = (product: Product) => locale === "en" ? localizeProduct({
    ...product,
    translations: product.translations?.en ? { en: { ...product.translations.en, published: true } } : undefined
  }, "en", { includeInternalTags: true }) : product;
  const gridProducts = pageProducts.map(displayProduct);

  const update = (key: keyof Product, value: string | number | string[] | null) => {
    if (!active) return;
    setProducts((current) =>
      current.map((product) => {
        if (product.id !== active.id) return product;
        const next = { ...product, [key]: value };
        if (key === "catalogNo" && typeof value === "string") {
          next.sku = value;
        }
        if (key === "molecularWeight" && product.translations?.en) {
          next.translations = { ...product.translations, en: { ...product.translations.en, molecularWeight: String(value) } };
        }
        return next;
      })
    );
    setErrors((current) => ({ ...current, [key]: "" }));
  };

  const toggleSort = (key: keyof Product) => {
    setPage(1);
    setSortConfig((current) => {
      if (!current || current.key !== key) return { key, direction: "asc" };
      if (current.direction === "asc") return { key, direction: "desc" };
      return null;
    });
  };

  const clearFilters = () => {
    setPage(1);
    setSearchQuery("");
    setCategoryFilter("all");
    setFeaturedFilter("all");
    setCompletenessFilter("all");
    setSelectedIds([]);
  };

  const openDetail = (id: string) => {
    setActiveId(id);
    setMode("detail");
    setMessage("");
  };

  const toggleSelected = (id: string, checked: boolean) => {
    setSelectedIds((current) => (checked ? Array.from(new Set([...current, id])) : current.filter((item) => item !== id)));
  };

  const toggleAllSelected = (checked: boolean) => {
    const visibleIds = pageProducts.map((product) => product.id);
    setSelectedIds((current) => (checked ? Array.from(new Set([...current, ...visibleIds])) : current.filter((id) => !visibleIds.includes(id))));
  };

  const addCategory = () => {
    const category = newCategory.trim();
    if (!category || !active) return;
    update("category", category);
    setNewCategory("");
    setMessage(translate(`已将当前产品分类设为：${category}。保存或发布中英文产品后生效。`, `Category set to ${category}. Save the bilingual draft or publish both languages to apply.`));
  };

  const addEnglishCategory = () => {
    const entered = newEnglishCategory.trim();
    if (!entered || !active) return;
    if (!isEnglishContent(entered)) {
      setMessage(translate("请使用英文填写新的分类名称。", "Enter the new category name in English."));
      return;
    }
    const category = englishCategories.find((item) => item.toLowerCase() === entered.toLowerCase()) || entered;
    updateEnglish("category", category);
    setNewEnglishCategory("");
    setMessage(translate(`已将英文分类设为：${category}。保存或发布中英文产品后生效。`, `English category set to ${category}. Save the bilingual draft or publish both languages to apply.`));
  };

  const addProduct = () => {
    const product = createProduct({ nameCn: "新产品", nameEn: "New Product", status: "draft" }, nextProductId(products));
    setProducts((current) => [...current, product]);
    setSelectedIds([]);
    setActiveId(product.id);
    setMode("detail");
    setMessage(t("已创建草稿产品，请填写信息后保存至草稿或发布产品。"));
  };

  const removeProduct = async () => {
    if (!active) return;
    const deletedAt = new Date().toISOString();
    const nextProducts = products.map((product) => (product.id === active.id ? { ...product, deletedAt } : product));
    setProducts(nextProducts);
    setSelectedIds((current) => current.filter((id) => id !== active.id));
    setActiveId("");
    setMode("grid");
    setView("deleted");
    setPage(1);
    await saveProductsToServer(nextProducts, t("当前产品已移入已删除"));
  };

  const removeSelectedProducts = async () => {
    if (selectedIds.length === 0) {
      setMessage(t("请先选择要删除的产品。"));
      return;
    }
    const selected = new Set(selectedIds);
    const deletedAt = new Date().toISOString();
    const nextProducts = products.map((product) => (selected.has(product.id) ? { ...product, deletedAt } : product));
    setProducts(nextProducts);
    setSelectedIds([]);
    setActiveId((current) => (selected.has(current) ? "" : current));
    setMode("grid");
    setView("deleted");
    setPage(1);
    await saveProductsToServer(nextProducts, translate(`已将 ${selected.size} 个选中产品移入已删除`, `${selected.size} products moved to deleted`));
  };

  const restoreProduct = async () => {
    if (!active) return;
    const updated = withBilingualPublication(active, "draft");
    if (await saveProductsToServer([updated], t("已恢复为草稿"), true)) {
      setProducts((current) => current.map((product) => product.id === updated.id ? updated : product));
    }
  };

  const validatePublish = (product: Product) => {
    const nextErrors: Record<string, string> = {};
    const label = product.catalogNo || product.sku || product.nameCn || product.nameEn || product.id;
    for (const key of bilingualProductErrors(product)) {
      nextErrors[key] = {
        catalogNo: translate(`${label}：产品编号不能为空`, `${label}: Catalog number is required`),
        image: translate(`${label}：发布产品需要产品图片`, `${label}: A product image is required to publish`),
        englishName: translate(`${label}：请填写英文名称`, `${label}: Enter an English product name`),
        englishCategory: translate(`${label}：请填写英文分类`, `${label}: Enter an English category`)
      }[key];
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const saveProductsToServer = async (nextProducts = products, successMessage = t("已保存产品数据"), merge = false) => {
    if (saving) return false;
    setMessage("");
    setSaving(true);
    try {
      const response = await fetch("/api/admin/products", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ products: nextProducts, merge })
      });
      setMessage(response.ok ? successMessage : await contentErrorMessage(response, t("保存失败，请重新登录后台或检查 Supabase 配置")));
      return response.ok;
    } catch {
      setMessage(translate("保存失败，请检查网络后重试。", "Save failed. Check your connection and try again."));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const saveActiveAsDraft = async () => {
    if (!active) return;
    const updated = withBilingualPublication(active, "draft");
    if (await saveProductsToServer([updated], translate("中英文内容已保存至草稿", "Chinese and English content saved as a draft"), true)) {
      setProducts((current) => current.map((product) => product.id === updated.id ? updated : product));
      setErrors({});
    }
  };

  const publishActive = async () => {
    if (!active) return;
    if (!validatePublish(active)) {
      setMessage(t("请先修正表单错误"));
      return;
    }
    const updated = withBilingualPublication(active, "published");
    if (await saveProductsToServer([updated], translate("中英文产品已一起发布", "Chinese and English product versions published together"), true)) {
      setProducts((current) => current.map((product) => product.id === updated.id ? updated : product));
    }
  };

  const publishSelectedProducts = async () => {
    const selected = new Set(selectedIds);
    const selectedProducts = products.filter((product) => selected.has(product.id) && !product.deletedAt);
    if (selectedProducts.length === 0) {
      setMessage(t("请先选择要上架的产品。"));
      return;
    }

    const candidates = selectedProducts.map((product) => ({ ...product, image: product.image.trim() || defaultProductImage }));
    const invalidProduct = candidates.find((product) => bilingualProductErrors(product).length > 0);
    if (invalidProduct) {
      setActiveId(invalidProduct.id);
      setMode("detail");
      validatePublish(invalidProduct);
      setMessage(translate("批量发布前，请补齐产品编号、英文名称和英文分类。", "Complete catalog numbers, English names and English categories before publishing both versions."));
      return;
    }

    const published = candidates.map((product) => withBilingualPublication(product, "published"));
    const replacements = new Map(published.map((product) => [product.id, product]));
    if (await saveProductsToServer(published, translate(`已一起发布 ${published.length} 个产品的中英文版本`, `${published.length} products published in both languages`), true)) {
      setProducts((current) => current.map((product) => replacements.get(product.id) || product));
      setSelectedIds([]);
      setView("published");
      setPage(1);
    }
  };

  const uploadImage = async (file: File | undefined) => {
    if (!file || !active) return;
    setUploading(true);
    setMessage("");
    const formData = new FormData();
    formData.append("file", file);
    formData.append("folder", "products");
    const response = await fetch("/api/admin/upload", { method: "POST", body: formData });
    const payload = (await response.json()) as { url?: string; message?: string };
    setUploading(false);
    if (!response.ok || !payload.url) {
      setMessage(locale === "en" ? t("图片上传失败") : payload.message || t("图片上传失败"));
      return;
    }
    update("image", payload.url);
    setMessage(t("图片已上传。点击保存至草稿或发布产品后生效。"));
  };

  const importSpreadsheet = async (file: File | undefined) => {
    if (!file) return;
    setMessage("");
    try {
      const isCsv = file.name.toLowerCase().endsWith(".csv");
      let rawRows: unknown[][];
      if (isCsv) {
        rawRows = parseCsv(await file.text());
      } else {
        const { read, utils } = await import("xlsx");
        const workbook = read(await file.arrayBuffer(), { type: "array" });
        rawRows = utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { header: 1, blankrows: false, defval: "" }) as unknown[][];
      }
      const rows = transposeVerticalRows(normalizeRows(rawRows));
      const [headerRow, ...dataRows] = rows;
      if (!headerRow || dataRows.length === 0) {
        setMessage(t("表格文件没有可导入的数据"));
        return;
      }
      const keys = headerRow.map((header) => csvHeaderMap[normalizeHeader(header)]);
      let nextImportedNumber = Number(nextProductId(products).replace(/^p-/, ""));
      const imported = dataRows
        .map((row) => {
          const draft: Partial<Product> = {};
          row.forEach((value, index) => {
            const key = keys[index];
            if (!key || value === "") return;
            if (key === "price" || key === "stock") {
              draft[key] = Number(value) as never;
            } else if (key === "priority") {
              if (normalizeProductPriority(value) === null) throw new Error("Invalid product priority");
              draft.priority = normalizeProductPriority(value);
            } else if (key === "tags") {
              draft.tags = value.split(/[;，,]/).map((tag) => tag.trim()).filter(Boolean);
            } else {
              draft[key] = value as never;
            }
          });
          return draft;
        })
        .filter(draftHasProductData)
        .map((draft) => {
          const product = createProduct({ ...draft, status: draft.image ? "published" : "draft" }, `p-${nextImportedNumber}`);
          if (!draft.id) nextImportedNumber += 1;
          return product;
        });

      if (imported.length === 0) {
        setMessage(t("没有识别到可导入的产品。请确认表头包含产品编号、中文名、英文名、CAS 等字段。"));
        return;
      }

      const nextProducts = [...products, ...imported];
      setProducts(nextProducts);
      setSelectedIds([]);
      setMode("grid");
      setActiveId("");
      setView("draft");
      setPage(1);
      await saveProductsToServer(nextProducts, translate(`已从表格导入 ${imported.length} 个产品；未提供图片的产品已使用公司默认图并进入草稿。`, `Imported ${imported.length} products. Products without images now use the company default image and were saved as drafts.`));
    } catch {
      setMessage(t("表格解析失败，请上传 .xlsx、.xls 或 .csv 文件。"));
    } finally {
      if (csvInputRef.current) csvInputRef.current.value = "";
    }
  };

  const exportProducts = async (scope: "all" | "filtered") => {
    if (exporting) return;
    if (exportMenuRef.current) exportMenuRef.current.open = false;
    if (!columns.length) {
      setMessage(translate("请至少勾选一个显示列后再导出。", "Select at least one visible column to export."));
      return;
    }
    const records = scope === "all" ? products : visibleProducts;
    if (!records.length) {
      setMessage(translate("没有可导出的产品。", "There are no products to export."));
      return;
    }
    setExporting(true);
    setMessage("");
    try {
      await downloadProductExport(records.map(displayProduct), scope, columns.map(column => ({ ...column, label: t(column.label) })));
      setMessage(translate(`已导出 ${records.length} 个产品。`, `Exported ${records.length} products.`));
    } catch {
      setMessage(translate("导出失败，请重试。", "Export failed. Please try again."));
    } finally {
      setExporting(false);
    }
  };

  if (mode === "detail" && active) {
    const publishLabel = active.status === "published" && english.published
      ? translate("更新中英文产品", "Update both languages")
      : translate("发布中英文产品", "Publish both languages");
    return (
      <div className="panel admin-panel product-detail-editor">
        <div className="toolbar">
          <div>
            <h1>{t("产品详情")}</h1>
            <p className="admin-subtitle">
              {active.catalogNo || active.sku || t("新产品")} · <span className={"status-pill " + (active.deletedAt ? "deleted" : active.status)}>{t(productValue(active, "status", locale))}</span>
            </p>
          </div>
          <div className="admin-actions">
            <button className="btn" type="button" disabled={saving} onClick={() => setMode("grid")}>{t("返回产品列表")}</button>
            {active.deletedAt ? (
              <button className="btn" type="button" disabled={saving} onClick={restoreProduct}>{t("恢复为草稿")}</button>
            ) : <>
              <button className="btn" type="button" disabled={saving} onClick={removeProduct}>{t("删除")}</button>
              <button className="btn" type="button" disabled={saving || uploading} onClick={saveActiveAsDraft}>{translate("保存中英文草稿", "Save bilingual draft")}</button>
              <button className="btn primary" type="button" disabled={saving || uploading} onClick={publishActive}>{saving ? translate("保存中...", "Saving...") : publishLabel}</button>
            </>}
          </div>
        </div>

        <fieldset className="product-editor-fields" disabled={saving} inert={saving}>
          <section className="product-shared-fields" aria-labelledby="product-shared-heading">
            <h2 id="product-shared-heading">{translate("共享产品信息", "Shared product information")}</h2>
            <p className="result-count">{translate("产品编号、CAS、分子式、分子量、价格、库存和默认图片供中英文页面共用。", "Catalog number, CAS, formula, molecular weight, price, stock and the default image are shared by both languages.")}</p>
            <div className="admin-form-grid">
              <label className="admin-field">
                <span>{t("产品编号 *")}</span>
                <input className="field" value={active.catalogNo || active.sku} onChange={(event) => update("catalogNo", event.target.value)} />
                {errors.catalogNo && <span className="field-error">{errors.catalogNo}</span>}
              </label>
              <label className="admin-field">
                <span>{t("记录 ID")}</span>
                <input className="field" value={active.id} readOnly />
              </label>
              <label className="admin-field">
                <span>{translate("优先程度（仅后台可见）", "Priority (admin only)")}</span>
                <input className="field" type="number" min={1} max={MAX_PRODUCT_PRIORITY} step={1} value={active.priority ?? ""} onChange={(event) => update("priority", event.target.value === "" ? null : Number(event.target.value))} />
                <small>{translate("1 最优先；留空排在已设置优先级的产品之后。", "1 is highest priority. Unset products appear after ranked products.")}</small>
              </label>
              {([
                ["cas", translate("CAS 号", "CAS number")],
                ["formula", translate("分子式", "Molecular formula")],
                ["molecularWeight", translate("分子量", "Molecular weight")]
              ] as const).map(([key, label]) => <label className="admin-field" key={key}>
                <span>{label}</span>
                <input className="field" value={active[key]} onChange={(event) => update(key, event.target.value)} />
              </label>)}
              {([["price", t("价格")], ["stock", t("库存")]] as const).map(([key, label]) => <label className="admin-field" key={key}>
                <span>{label}</span>
                <input className="field" type="number" min={0} value={active[key]} onChange={(event) => update(key, Number(event.target.value))} />
              </label>)}
              <label className="admin-field full">
                <span>{t("产品图片")}</span>
                <input className="field" value={active.image} onChange={(event) => update("image", event.target.value)} placeholder={t("上传后自动生成图片地址")} />
                <input className="field" type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(event) => uploadImage(event.target.files?.[0])} />
                {errors.image && <span className="field-error">{errors.image}</span>}
                {uploading && <span className="result-count">{t("图片上传中...")}</span>}
                {active.image && <img className="admin-preview" src={active.image} alt={t("产品图片预览")} />}
              </label>
              <label className="admin-field full checkbox-field">
                <input type="checkbox" checked={active.tags.includes(FEATURED_PRODUCT_TAG)} onChange={(event) => update("tags", event.target.checked
                  ? Array.from(new Set([...active.tags, FEATURED_PRODUCT_TAG]))
                  : active.tags.filter((tag) => tag !== FEATURED_PRODUCT_TAG))} />
                <span>{t("明星产品（仅后台可见）")}</span>
              </label>
              <label className="admin-field full checkbox-field">
                <input type="checkbox" checked={isRecommendedProduct(active.tags)} onChange={(event) => update("tags", event.target.checked
                  ? [...active.tags.filter((tag) => !isRecommendedProductTag(tag)), RECOMMENDED_PRODUCT_TAG]
                  : active.tags.filter((tag) => !isRecommendedProductTag(tag)))} />
                <span>{translate("重点推荐（显示在首页及产品页推荐区）", "Recommended (show in homepage and catalog recommendations)")}</span>
              </label>
            </div>
          </section>

          <section className="bilingual-product-columns" aria-label={translate("中英文产品内容对照", "Chinese and English product fields")}>
            <div className="bilingual-product-row product-language-headings">
              <h2 id="product-chinese-heading">中文内容</h2>
              <h2 id="product-english-heading">English content</h2>
            </div>
            <p className="result-count">{englishReady
              ? translate("英文必填信息已填写。发布时将与中文一起生效。", "Required English fields are complete. Both languages will be published together.")
              : translate("请填写英文名称和英文分类后一起发布；其余内容可先保存为草稿。", "Complete the English name and category to publish both languages, or save a draft.")}</p>
            {pairedProductFields.map((field) => {
              const rawChinese = active[field.key];
              const chineseValue = Array.isArray(rawChinese) ? rawChinese.join("，") : String(rawChinese ?? "");
              const rawEnglish = english[field.englishKey];
              const englishValue = Array.isArray(rawEnglish) ? rawEnglish.join(", ") : typeof rawEnglish === "string" ? rawEnglish : "";
              const error = field.englishKey === "nameEn" ? errors.englishName : field.englishKey === "category" ? errors.englishCategory : undefined;
              return <div className="bilingual-product-row" data-product-field={field.englishKey} key={field.key}>
                <div className="admin-field product-paired-cell" lang="zh-CN">
                  <label>
                    <span>{t(field.zh)}</span>
                    {field.multiline
                      ? <textarea className="field" value={chineseValue} onChange={(event) => update(field.key, event.target.value)} />
                      : <input className="field" value={chineseValue} readOnly={field.key === "image"} list={field.key === "category" ? "product-categories" : undefined}
                          onChange={(event) => update(field.key, field.key === "tags" ? event.target.value.split(/[;，,]/).map((tag) => tag.trim()).filter(Boolean) : event.target.value)} />}
                  </label>
                  {field.key === "category" && <>
                    <datalist id="product-categories">{categories.map((category) => <option key={category} value={category} />)}</datalist>
                    <div className="inline-controls">
                      <input className="field" value={newCategory} onChange={(event) => setNewCategory(event.target.value)} placeholder={t("新增类别名称")} />
                      <button className="btn" type="button" onClick={addCategory}>{t("添加并应用")}</button>
                    </div>
                  </>}
                </div>
                <div className="admin-field product-paired-cell" lang="en">
                  <label>
                    <span>{field.en}{field.required ? " *" : ""}</span>
                    {field.multiline
                      ? <textarea className="field" value={productEditText(englishValue)} aria-invalid={Boolean(error)} onChange={(event) => updateEnglish(field.englishKey, event.target.value)} />
                      : <input className="field" value={englishValue} aria-invalid={Boolean(error)} list={field.englishKey === "category" ? "product-categories-en" : undefined}
                          placeholder={field.englishKey === "category" ? "Select or enter an English category" : undefined}
                          onChange={(event) => updateEnglish(field.englishKey, field.englishKey === "tags" ? event.target.value.split(/[,;，]/).map((tag) => tag.trim()).filter(Boolean) : event.target.value)} />}
                  </label>
                  {field.englishKey === "category" && <>
                    <datalist id="product-categories-en">{englishCategories.map((category) => <option key={category} value={category} />)}</datalist>
                    <div className="inline-controls">
                      <input className="field" aria-label="New English category" value={newEnglishCategory} onChange={(event) => setNewEnglishCategory(event.target.value)} placeholder={translate("新增英文类别名称", "New English category name")} />
                      <button className="btn" type="button" onClick={addEnglishCategory} disabled={!newEnglishCategory.trim()}>{translate("添加并应用", "Add and apply")}</button>
                    </div>
                  </>}
                  {error && <span className="field-error">{error}</span>}
                </div>
              </div>;
            })}
          </section>
        </fieldset>
        {!active.deletedAt && <div className="admin-actions">
          <button className="btn" type="button" disabled={saving || uploading} onClick={saveActiveAsDraft}>{translate("保存中英文草稿", "Save bilingual draft")}</button>
          <button className="btn primary" type="button" disabled={saving || uploading} onClick={publishActive}>{saving ? translate("保存中...", "Saving...") : publishLabel}</button>
        </div>}
        {message && <div className="notice" role="status">{message}</div>}
      </div>
    );
  }

  return (
    <div className="panel admin-panel product-grid-panel">
      <div className="toolbar">
        <div>
          <h1>{t("产品管理")}</h1>
          <p className="admin-subtitle">{t("以表格方式查看全部产品，点击详情进入单个产品表单。")}</p>
        </div>
        <div className="admin-actions">
          <button className="btn primary" type="button" disabled={saving} onClick={addProduct}>{t("添加产品")}</button>
          <button className="btn" type="button" disabled={saving} onClick={() => csvInputRef.current?.click()}>{t("批量上传")}</button>
          <details ref={exportMenuRef} className="product-export-menu">
            <summary className="btn">{exporting ? translate("导出中…", "Exporting…") : translate("导出", "Export")}</summary>
            <div className="product-export-options">
              <button className="btn" type="button" disabled={exporting || saving || products.length === 0} onClick={() => exportProducts("all")}>{translate("导出全部产品（含已删除）", "Export all products (including deleted)")} ({products.length})</button>
              <button className="btn" type="button" disabled={exporting || saving || visibleProducts.length === 0} onClick={() => exportProducts("filtered")}>{translate("导出当前筛选结果（所有页）", "Export filtered products (all pages)")} ({visibleProducts.length})</button>
              <small>{translate("CSV 格式，仅导出当前语言下勾选显示的列，包含所有页。", "CSV format, with only visible columns in the current language, across all pages.")}</small>
            </div>
          </details>
          <button className="btn primary" type="button" onClick={publishSelectedProducts} disabled={saving || selectedIds.length === 0 || view === "deleted"}>
            {translate("批量发布中英文", "Publish both languages")}{selectedIds.length > 0 ? ` (${selectedIds.length})` : ""}
          </button>
          <button className="btn danger" type="button" onClick={removeSelectedProducts} disabled={saving || selectedIds.length === 0}>
            {t("删除选中")}{selectedIds.length > 0 ? ` (${selectedIds.length})` : ""}
          </button>
          <button className="btn" type="button" disabled={saving} onClick={() => saveProductsToServer()}>{t("保存全部")}</button>
          <input ref={csvInputRef} className="sr-only" type="file" accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv" onChange={(event) => importSpreadsheet(event.target.files?.[0])} />
        </div>
      </div>

      <div className="product-status-tabs" role="tablist" aria-label={t("产品状态筛选")}>
        <button className={view === "all" ? "active" : ""} type="button" onClick={() => { setView("all"); setSelectedIds([]); setPage(1); }}>
          {translate("所有产品", "All products")}（{counts.all}）
        </button>
        <button className={view === "deleted" ? "active" : ""} type="button" onClick={() => { setView("deleted"); setSelectedIds([]); setPage(1); }}>
          {t("已删除")}（{counts.deleted}）
        </button>
        <button className={view === "draft" ? "active" : ""} type="button" onClick={() => { setView("draft"); setSelectedIds([]); setPage(1); }}>
          {t("草稿")}（{counts.draft}）
        </button>
        <button className={view === "published" ? "active" : ""} type="button" onClick={() => { setView("published"); setSelectedIds([]); setPage(1); }}>
          {translate("所有已发布", "All published")}（{counts.published}）
        </button>
      </div>

      <div className="product-admin-filters" aria-label={t("筛选产品")}>
        <label className="product-filter-search">
          <span>{t("关键词")}</span>
          <input
            className="field"
            type="search"
            value={searchQuery}
            onChange={(event) => { setSearchQuery(event.target.value); setSelectedIds([]); setPage(1); }}
            placeholder={t("搜索产品编号、名称、CAS、同义词或分子式")}
          />
        </label>
        <label>
          <span>{t("产品分类")}</span>
          <select className="field" value={categoryFilter} onChange={(event) => { setCategoryFilter(event.target.value); setSelectedIds([]); setPage(1); }}>
            <option value="all">{t("全部分类")}</option>
            {categories.map((category) => <option value={category} key={category}>{category}</option>)}
          </select>
        </label>
        <label>
          <span>{t("明星产品")}</span>
          <select className="field" value={featuredFilter} onChange={(event) => { setFeaturedFilter(event.target.value as FeaturedFilter); setSelectedIds([]); setPage(1); }}>
            <option value="all">{t("全部产品")}</option>
            <option value="featured">{t("仅明星产品")}</option>
            <option value="regular">{t("非明星产品")}</option>
          </select>
        </label>
        <label>
          <span>{t("信息完整度")}</span>
          <select className="field" value={completenessFilter} onChange={(event) => { setCompletenessFilter(event.target.value as CompletenessFilter); setSelectedIds([]); setPage(1); }}>
            <option value="all">{t("全部信息状态")}</option>
            <option value="missing-image">{t("缺图片")}</option>
            <option value="missing-name">{t("缺产品名称")}</option>
            <option value="missing-cas">{t("缺 CAS 号")}</option>
            <option value="missing-formula">{t("缺分子式")}</option>
            <option value="missing-weight">{t("缺分子量")}</option>
          </select>
        </label>
        <button className="btn product-filter-clear" type="button" onClick={clearFilters}>{t("清除筛选")}</button>
        <span className="product-filter-result">{translate(`显示 ${visibleProducts.length} 个产品`, `${visibleProducts.length} products shown`)}</span>
      </div>

      <details className="product-column-picker">
        <summary>{translate("显示列", "Visible columns")} ({columns.length}/{availableColumns.length})</summary>
        <div className="product-column-options">
          {availableColumns.map((column) => <label key={column.key}>
            <input type="checkbox" checked={visibleColumnKeys.includes(column.key)}
              onChange={(event) => setVisibleColumnKeys((current) => event.target.checked ? [...current, column.key] : current.filter((key) => key !== column.key))} />
            <span>{column.key === "priority" ? translate("优先程度", "Priority") : t(column.label)}</span>
          </label>)}
        </div>
        <div className="admin-actions">
          <button className="btn small" type="button" onClick={() => setVisibleColumnKeys(gridColumns.map((column) => column.key))}>{translate("显示全部列", "Show all columns")}</button>
          <button className="btn small" type="button" onClick={() => setVisibleColumnKeys([])}>{translate("隐藏全部列", "Hide all columns")}</button>
          <span className="result-count">{translate("选择和操作列始终显示。", "Selection and actions are always visible.")}</span>
        </div>
      </details>

      {products.length === 0 ? (
        <div className="empty-state">
          <b>{t("还没有产品")}</b>
          <span>{t("点击“添加产品”创建单个产品，或点击“批量上传”导入 Excel 表格。")}</span>
        </div>
      ) : visibleProducts.length === 0 ? (
        <div className="empty-state">
          <b>{t("当前分类没有产品")}</b>
          <span>{t("可以切换上方状态，或添加/批量上传新的产品。")}</span>
        </div>
      ) : (
        <div className="product-admin-grid-wrap">
          <p className="result-count">{translate("优先程度：1 最优先，空白排最后。修改后点击“保存全部”生效。", "Priority: 1 comes first, blanks last. Click Save all after editing.")}</p>
          <table className="product-admin-grid">
            <thead>
              <tr>
                <th className="select-column">
                  <input aria-label={translate("选择本页产品", "Select products on this page")} type="checkbox" checked={allSelected} onChange={(event) => toggleAllSelected(event.target.checked)} />
                </th>
                <th>{t("操作")}</th>
                {columns.map((column) => (
                  <th key={column.key} aria-sort={sortConfig?.key === column.key ? (sortConfig.direction === "asc" ? "ascending" : "descending") : "none"}>
                    <button className="product-sort-button" type="button" onClick={() => toggleSort(column.key)}>
                      <span>{column.key === "priority" ? translate("优先程度", "Priority") : t(column.label)}</span>
                      <span aria-hidden="true">{sortConfig?.key === column.key ? (sortConfig.direction === "asc" ? "↑" : "↓") : "↕"}</span>
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {gridProducts.map((product) => (
                <tr className={product.deletedAt ? "is-deleted" : product.status === "draft" ? "is-draft" : ""} key={product.id}>
                  <td className="select-column">
                    <input aria-label={translate(`选择 ${product.nameCn || product.nameEn || product.catalogNo || product.id}`, `Select ${product.nameEn || product.catalogNo || product.id}`)} type="checkbox" checked={selectedIds.includes(product.id)} onChange={(event) => toggleSelected(product.id, event.target.checked)} />
                  </td>
                  <td>
                    <button className="btn small" type="button" onClick={() => openDetail(product.id)}>{t("详情")}</button>
                  </td>
                  {columns.map((column) => (
                    <td key={column.key} title={t(productValue(product, column.key, locale))}>
                      {column.key === "priority" ? <input
                        className="field product-priority-input" type="number" min={1} max={MAX_PRODUCT_PRIORITY} step={1}
                        aria-label={translate(`${product.catalogNo || product.id} 优先程度`, `${product.catalogNo || product.id} priority`)}
                        value={product.priority ?? ""} disabled={saving}
                        onChange={(event) => setProducts((current) => current.map((item) => item.id === product.id ? { ...item, priority: event.target.value === "" ? null : Number(event.target.value) } : item))}
                      /> : t(productValue(product, column.key, locale)) || "—"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {visibleProducts.length > 0 && <nav className="product-list-pagination" aria-label={translate("产品列表分页", "Product list pagination")}>
        <span className="result-count">{translate(`第 ${pageStart + 1}–${Math.min(pageStart + pageSize, visibleProducts.length)} 项，共 ${visibleProducts.length} 个产品；每页 30 个`, `${pageStart + 1}–${Math.min(pageStart + pageSize, visibleProducts.length)} of ${visibleProducts.length} products; 30 per page`)}</span>
        <button className="btn small" type="button" disabled={currentPage === 1} onClick={() => setPage(1)}>{translate("首页", "First")}</button>
        <button className="btn small" type="button" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>{translate("上一页", "Previous")}</button>
        <label>{translate("页码", "Page")} <select className="field" aria-label={translate("产品页码", "Product page")} value={currentPage} onChange={(event) => setPage(Number(event.target.value))}>
          {Array.from({ length: pageCount }, (_, index) => <option value={index + 1} key={index + 1}>{index + 1} / {pageCount}</option>)}
        </select></label>
        <button className="btn small" type="button" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>{translate("下一页", "Next")}</button>
        <button className="btn small" type="button" disabled={currentPage === pageCount} onClick={() => setPage(pageCount)}>{translate("末页", "Last")}</button>
        {selectedIds.length > 0 && <>
          <span>{translate(`已选择 ${selectedIds.length} 个产品（包含其他页）`, `${selectedIds.length} products selected across pages`)}</span>
          <button className="btn small" type="button" onClick={() => setSelectedIds([])}>{translate("清空选择", "Clear selection")}</button>
        </>}
      </nav>}

      {message && <div className="notice">{message}</div>}
    </div>
  );
}
