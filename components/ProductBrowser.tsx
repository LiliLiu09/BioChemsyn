"use client";

import { Search, ShoppingCart } from "lucide-react";
import Link from "@/components/LocaleLink";
import { useLanguage } from "./LanguageProvider";
import { useSearchParams } from "next/navigation";
import { useMemo, useId } from "react";
import { cartStorageKey } from "@/lib/session";
import { publicProductTags } from "@/lib/product-tags";
import type { Product } from "@/lib/types";
import { sortProductsByPriority } from "@/lib/product-priority";
import { paginateProducts, PRODUCT_PAGE_SIZE } from "@/lib/product-pagination";

type CartLine = {
  id: string;
  qty: number;
};

function matches(product: Product, keyword: string, category: string) {
  const query = keyword.trim().toLowerCase();
  const productCategory = product.categoryKey || product.category || "未分类";
  const inCategory = category === "all" || productCategory === category || product.category === category;
  const inText =
    !query ||
    [
      product.sku,
      product.catalogNo,
      product.cas,
      product.nameCn,
      product.nameEn,
      product.synonyms,
      product.formula,
      product.molecularWeight,
      ...publicProductTags(product.tags)
    ]
      .join(" ")
      .toLowerCase()
      .includes(query);

  return inCategory && inText;
}

export function ProductBrowser({ compact = false, products }: { compact?: boolean; products: Product[] }) {
  const { locale, t } = useLanguage();
  const filterId = useId();
  const searchParams = useSearchParams();
  const keyword = searchParams.get("q") || "";
  const category = searchParams.get("category") || "all";
  const updateFilter = (key: "q" | "category", value: string) => {
    const url = new URL(window.location.href);
    if (!value || (key === "category" && value === "all")) url.searchParams.delete(key);
    else url.searchParams.set(key, value);
    url.searchParams.delete("page");
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  };
  const categories = useMemo(
    () => Array.from(new Map(products.map((product) => [product.categoryKey || product.category || "未分类", product.category || t("未分类", "Uncategorized")])).entries()),
    [products, t]
  );

  const filtered = useMemo(
    () => sortProductsByPriority(products.filter((product) => matches(product, keyword, category))),
    [products, keyword, category]
  );
  const pagination = paginateProducts(filtered, searchParams.get("page"));
  const visibleProducts = compact ? filtered.slice(0, 20) : pagination.items;
  const pageHref = (page: number) => {
    const params = new URLSearchParams(searchParams.toString());
    if (page <= 1) params.delete("page");
    else params.set("page", String(page));
    return `?${params.toString()}#products`;
  };

  const addToCart = (product: Product) => {
    const current = JSON.parse(localStorage.getItem(cartStorageKey) || "[]") as CartLine[];
    const existing = current.find((line) => line.id === product.id);
    const next = existing
      ? current.map((line) => (line.id === product.id ? { ...line, qty: line.qty + 1 } : line))
      : [...current, { id: product.id, qty: 1 }];

    localStorage.setItem(cartStorageKey, JSON.stringify(next));
    window.dispatchEvent(new Event("cart-updated"));
  };

  return (
    <section className="product-section" id="products">
      <div className="section-heading product-heading">
        <div>
          <span className="eyebrow">{compact ? t("精选产品", "Featured products") : t("产品数据库", "Product database")}</span>
          <h2>{compact ? t("近期热门与现货产品", "Popular & in-stock products") : t("产品库", "Product catalog")}</h2>
        </div>
        {compact && (
          <Link className="btn" href="/products">
            {t("查看全部产品", "View all products")}
          </Link>
        )}
      </div>

      <form className="search-card" onSubmit={(event) => event.preventDefault()}>
        <label className="search-field">
          <Search size={18} aria-hidden="true" />
          <span className="sr-only">{t("搜索产品", "Search products")}</span>
          <input
            value={keyword}
            onChange={(event) => updateFilter("q", event.target.value)}
            placeholder={t("输入 CAS、货号、产品名、别名或分子式", "Search CAS, catalog number, name, synonyms or formula")}
          />
        </label>
        <label className="sr-only" htmlFor={filterId}>
          {t("产品分类", "Product category")}
        </label>
        <select id={filterId} className="field" value={category} onChange={(event) => updateFilter("category", event.target.value)}>
          <option value="all">{t("全部分类", "All categories")}</option>
          {categories.map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        <button className="btn primary" type="submit">
          {t("搜索产品", "Search products")}
        </button>
      </form>
    

      <div className="toolbar">
        <span className="result-count">{t(`找到 ${compact ? visibleProducts.length : filtered.length} 个产品`, `${compact ? visibleProducts.length : filtered.length} products found`)}</span>
      </div>

      <div className="grid">
        {visibleProducts.map((product) => {
          const visibleTags = publicProductTags(product.tags);
          return (
          <article className="product-card" key={product.id}>
            <Link className="product-thumb" href={`/products/${product.id}`} aria-label={t(`查看${product.nameCn || product.nameEn || product.sku}详情`, `View ${product.nameEn || product.sku}`)}>
              {product.image ? (
                <img src={product.image} alt={product.nameCn || product.nameEn || product.sku} />
              ) : (
                <span className="product-placeholder">
                  <b>KASONS</b>
                  <small>{product.formula || product.cas || "Chemical Product"}</small>
                </span>
              )}
            </Link>
            <div className="product-head">
              <span className="sku">{product.catalogNo || product.sku}</span>
              <span className="pill">{product.category}</span>
            </div>
            <div>
              <h3>
                <Link href={`/products/${product.id}`}>{product.nameCn || product.nameEn || t("未命名产品", "Unnamed product")}</Link>
              </h3>
              {locale === "zh" && product.nameEn && <p>{product.nameEn}</p>}
            </div>
            <div className="specs">
              <span>
                <b>{t("CAS 号", "CAS Number")}</b>
                {product.cas}
              </span>
              <span>
                <b>{t("分子式", "Chemical Formula")}</b>
                {product.formula}
              </span>
              <span>
                <b>{t("包装规格", "Pack Size")}</b>
                {product.packageSize}
              </span>
            </div>
            {visibleTags.length > 0 && <div className="tag-row">
              {visibleTags.map((tag) => (
                <span className="pill subtle" key={tag}>
                  {tag}
                </span>
              ))}
            </div>}
            <div className="price-row">
              <Link className="locked" href="/cart">
                {t("提交后报价", "Price on request")}
              </Link>
              <button className="btn primary" type="button" onClick={() => addToCart(product)}>
                <ShoppingCart size={16} aria-hidden="true" />
                {t("加入询价车", "Add to inquiry cart")}
              </button>
            </div>
          </article>
          );
        })}
      </div>
      {!compact && filtered.length > 0 && <nav className="product-list-pagination product-catalog-pagination" aria-label={t("产品中心分页", "Product catalog pagination")}>
        <span className="result-count">{t(`第 ${pagination.offset + 1}–${pagination.offset + visibleProducts.length} 项，共 ${filtered.length} 个产品；每页 ${PRODUCT_PAGE_SIZE} 个`, `${pagination.offset + 1}–${pagination.offset + visibleProducts.length} of ${filtered.length} products; ${PRODUCT_PAGE_SIZE} per page`)}</span>
        {pagination.page > 1 ? <>
          <Link className="btn small" href={pageHref(1)}>{t("首页", "First")}</Link>
          <Link className="btn small" href={pageHref(pagination.page - 1)} rel="prev">{t("上一页", "Previous")}</Link>
        </> : <>
          <span className="btn small" aria-disabled="true">{t("首页", "First")}</span>
          <span className="btn small" aria-disabled="true">{t("上一页", "Previous")}</span>
        </>}
        <span aria-current="page">{t(`第 ${pagination.page} / ${pagination.pageCount} 页`, `Page ${pagination.page} / ${pagination.pageCount}`)}</span>
        {pagination.page < pagination.pageCount ? <>
          <Link className="btn small" href={pageHref(pagination.page + 1)} rel="next">{t("下一页", "Next")}</Link>
          <Link className="btn small" href={pageHref(pagination.pageCount)}>{t("末页", "Last")}</Link>
        </> : <>
          <span className="btn small" aria-disabled="true">{t("下一页", "Next")}</span>
          <span className="btn small" aria-disabled="true">{t("末页", "Last")}</span>
        </>}
      </nav>}
    </section>
  );
}
