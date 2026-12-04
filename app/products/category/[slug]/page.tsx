import { notFound } from "next/navigation";
import Link from "@/components/LocaleLink";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { ProductBrowser } from "@/components/ProductBrowser";
import { CategoryTree } from "@/components/CategoryTree";
import { getCategoryTree, getProducts, getSiteContent } from "@/lib/cms";
import { isProductAvailable, localizeProduct, localizeSiteContent } from "@/lib/content-locale";
import { coreCategories } from "@/lib/catalog-seo";
import type { CategoryGroup } from "@/lib/category-tree";
import { countedCategoryTree, findCategoryNode, nodeName, otherGroup, productChildSlugs, productsInNode } from "@/lib/category-tree";
import { getLocale } from "@/lib/locale-server";
import { localizePath } from "@/lib/i18n";
import { absoluteUrl, jsonLd, pageMetadata } from "@/lib/seo";
import { paginateProducts, productPagePath } from "@/lib/product-pagination";
import { sortProductsByPriority } from "@/lib/product-priority";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }>; searchParams?: Promise<{ page?: string; q?: string; category?: string }> };

function resolveCategory(slug: string, tree: readonly CategoryGroup[]) {
  // Catch-all for products whose category is not in the tree; kept out of search results.
  if (slug === otherGroup.slug) return { core: undefined, node: undefined, other: true, name: otherGroup.name, nameZh: otherGroup.nameZh, keys: [] as readonly string[] };
  const core = coreCategories.find((item) => item.slug === slug);
  const node = findCategoryNode(slug, tree);
  if (!core && !node) return undefined;
  const label = node ? (node.level === "group" ? node.group : node.child) : core!;
  const keys: readonly string[] = node ? node.keys : core!.keys;
  return { core, node, other: false, name: label.name, nameZh: label.nameZh, keys };
}

export async function generateMetadata({ params, searchParams }: Props) {
  const [{ slug }, locale, query, rawProducts, tree] = await Promise.all([params, getLocale(), searchParams, getProducts(), getCategoryTree()]);
  const category = resolveCategory(slug, tree);
  if (!category) notFound();
  const children = category.node?.level === "group" ? category.node.group.children.map((child) => nodeName(child, locale)).join(locale === "en" ? ", " : "、") : "";
  const description = category.core && locale === "en" ? category.core.description
    : locale === "en" ? `Browse ${category.name}${children ? ` — ${children}` : ""} from KASONS. Compare product names, CAS numbers and chemical forms, then request a quotation.`
    : `浏览凯森斯生物${category.nameZh}${children ? `（${children}）` : ""}产品，查看产品名称、CAS 号与规格，提交科研采购询价。`;
  const metadata = pageMetadata(productPagePath(`/products/category/${slug}`, query?.page), locale,
    `${locale === "en" ? category.name : category.nameZh} | KASONS`, description);
  const empty = category.node && !productsInNode(category.node, rawProducts.filter((product) => isProductAvailable(product, locale)), tree).length;
  return { ...metadata, ...(query?.q || query?.category || empty || category.other ? { robots: { index: false, follow: true } } : {}) };
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const [{ slug }, locale, rawProducts, rawSite, query, tree] = await Promise.all([params, getLocale(), getProducts(), getSiteContent(), searchParams, getCategoryTree()]);
  const category = resolveCategory(slug, tree);
  if (!category) notFound();
  const en = locale === "en";
  const available = rawProducts.filter((product) => isProductAvailable(product, locale)).map((product) => localizeProduct(product, locale));
  const products = category.other
    ? available.filter((product) => !productChildSlugs(product, tree).length)
    : category.node ? productsInNode(category.node, available, tree)
    : available.filter((product) => category.keys.includes((product.categoryKey || product.category || "").trim()));
  const site = localizeSiteContent(rawSite, locale);
  const name = en ? category.name : category.nameZh;
  const path = `/products/category/${slug}`;
  const pagination = paginateProducts(sortProductsByPriority(products), query?.page);
  const group = category.node?.group;
  const crumbs = [
    { name: en ? "Home" : "首页", path: "/" },
    { name: en ? "Products" : "产品中心", path: "/products" },
    ...(category.node?.level === "child" && group ? [{ name: nodeName(group, locale), path: `/products/category/${group.slug}` }] : []),
    { name, path }
  ];
  const subcategories = category.node?.level === "group"
    ? countedCategoryTree(available, tree).groups.find((item) => item.group.slug === slug)?.children ?? []
    : [];
  const schema = [{
    "@context": "https://schema.org", "@type": "CollectionPage", name,
    url: absoluteUrl(localizePath(productPagePath(path, String(pagination.page)), locale)),
    mainEntity: { "@type": "ItemList", numberOfItems: products.length, itemListElement: pagination.items.map((product, index) => ({ "@type": "ListItem", position: pagination.offset + index + 1, name: product.nameCn || product.nameEn, url: absoluteUrl(localizePath(`/products/${encodeURIComponent(product.id)}`, locale)) })) }
  }, {
    "@context": "https://schema.org", "@type": "BreadcrumbList",
    itemListElement: crumbs.map((crumb, index) => ({ "@type": "ListItem", position: index + 1, name: crumb.name, item: absoluteUrl(localizePath(crumb.path, locale)) }))
  }];
  const overview = category.core ? (en ? category.core.overview : `本分类汇集${category.nameZh}相关产品。请按完整名称、CAS 号和货号确认所需产品。`)
    : en ? `${name} products in the KASONS research catalog. Compare the full product name, CAS number and chemical form before requesting a quotation.`
      : `本分类汇集${category.nameZh}相关产品。请按完整名称、CAS 号和货号确认所需产品。`;
  return <div className="shell">
    <Header site={site} />
    <main className="main">
      {schema.map((item, index) => <script key={index} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(item) }} />)}
      <nav className="product-breadcrumb" aria-label={en ? "Breadcrumb" : "面包屑"}>
        {crumbs.map((crumb, index) => <span key={crumb.path} className="crumb">
          {index > 0 && <span aria-hidden="true">/</span>}
          {index === crumbs.length - 1 ? <span aria-current="page">{crumb.name}</span> : <Link href={crumb.path}>{crumb.name}</Link>}
        </span>)}
      </nav>
      <div className="catalog-layout">
        <CategoryTree tree={tree} products={available} locale={locale} activeSlug={category.node || category.other ? slug : undefined} />
        <div className="catalog-content">
          <section className="seo-copy">
            <h1>{name}</h1>
            <p>{overview}</p>
            {subcategories.length > 0 && <ul className="subcategory-cards" aria-label={en ? "Subcategories" : "子分类"}>
              {subcategories.map(({ child, count }) => <li key={child.slug}>
                <Link href={`/products/category/${child.slug}`}><b>{nodeName(child, locale)}</b><span>{en ? `${count} products` : `${count} 个产品`}</span></Link>
              </li>)}
              {slug === "oligosaccharides" && <li>
                <Link href="/products/category/glycan-research-reagents"><b>{en ? "Glycan Research Reagents" : "糖链研究试剂"}</b><span>{en ? "Combined collection" : "汇总分类"}</span></Link>
              </li>}
            </ul>}
            <h2>{en ? "Choosing a research reagent" : "如何选择产品"}</h2>
            <p>{category.core ? (en ? category.core.selection : "请核对具体结构、构型及盐型。名称相近的产品不一定能够相互替代，具体规格以销售确认的信息为准。") : (en ? "Check the exact structure, configuration and salt form. Similar names are not always interchangeable; confirm specifications with our sales team." : "请核对具体结构、构型及盐型。名称相近的产品不一定能够相互替代，具体规格以销售确认的信息为准。")}</p>
            <h2>{en ? "Specifications and quotation" : "规格与询价"}</h2>
            <p>{category.core ? (en ? category.core.questions : "询价时请提供货号、数量和用途，并确认纯度、包装及批次检测资料。") : (en ? "Include the catalog number, quantity and intended use, and ask us to confirm purity, pack size and batch documentation." : "询价时请提供货号、数量和用途，并确认纯度、包装及批次检测资料。")}</p>
            <p><a href="mailto:inquiry@biochemsyn.com">inquiry@biochemsyn.com</a> · <Link href="/contact">{en ? "Contact KASONS" : "联系凯森斯"}</Link></p>
          </section>
          <ProductBrowser products={products} />
        </div>
      </div>
      <Footer site={site} />
    </main>
  </div>;
}
