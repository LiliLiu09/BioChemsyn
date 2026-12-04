import Link from "@/components/LocaleLink";
import { notFound } from "next/navigation";
import { Fragment } from "react";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { ProductDetailActions } from "@/components/ProductDetailActions";
import { RichTextContent } from "@/components/RichTextContent";
import { getCategoryTree, getProductById, getProducts, getSiteContent } from "@/lib/cms";
import { isProductAvailable, localizeProduct, localizeSiteContent } from "@/lib/content-locale";
import { getLocale } from "@/lib/locale-server";
import { localizePath, translate } from "@/lib/i18n";
import { absoluteUrl, jsonLd, pageMetadata } from "@/lib/seo";
import { categoryForProduct, priorityProducts } from "@/lib/catalog-seo";
import { findCategoryChild, nodeName, productChildSlugs } from "@/lib/category-tree";
import { promotedProducts } from "@/lib/promoted-products";
import { hasProductCopy, productFactsSummary, productSearchDescription, relatedProducts } from "@/lib/product-discovery";
import { RelatedProductLinks } from "@/components/RelatedProductLinks";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function lines(value: string) {
  return value
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, locale] = await Promise.all([params, getLocale()]);
  const raw = await getProductById(id);
  if (!raw) notFound();
  const available = isProductAvailable(raw, locale);
  const product = localizeProduct(raw, locale);
  const name = locale === "en" ? product.nameEn : product.nameCn || product.nameEn;
  const identity = product.cas ? ` | CAS ${product.cas}` : ` | ${product.catalogNo || product.sku}`;
  const promotion = promotedProducts.find((item) => item.cas === product.cas?.trim());
  const searchName = promotion?.[locale] || name;
  const description = productSearchDescription(product, locale, searchName);
  return {
    ...pageMetadata(`/products/${encodeURIComponent(id)}`, locale, `${searchName}${identity} | KASONS`, description, isProductAvailable(raw, "en")),
    ...(!available ? { robots: { index: false, follow: true } } : {})
  };
}

export default async function ProductDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, rawSite, rawProduct, locale] = await Promise.all([params, getSiteContent(), params.then(({ id: productId }) => getProductById(productId)), getLocale()]);
  const t = (zh: string, en: string) => translate(locale, zh, en);
  const site = localizeSiteContent(rawSite, locale);
  if (!rawProduct) {
    notFound();
  }

  if (!isProductAvailable(rawProduct, locale)) {
    return (
      <div className="shell">
        <Header site={site} />
        <main className="main">
          <section className="content-page">
            <h1>{t("产品内容暂未提供", "English product information is not available yet")}</h1>
            <p>{t("请联系销售团队获取产品信息。", "Please contact our sales team for details, or switch to the Chinese product page.")}</p>
            <a className="btn" href={`/products/${encodeURIComponent(id)}`}>{t("查看中文版本", "View Chinese version")}</a>
            <Link className="btn primary" href="/contact">{t("联系我们", "Contact us")}</Link>
          </section>
          <Footer site={site} />
        </main>
      </div>
    );
  }

  const product = localizeProduct(rawProduct, locale);
  const basicInfo = product.details;
  const references = product.references;
  const certificate = product.certificate;
  const category = categoryForProduct(rawProduct);
  const categoryTree = await getCategoryTree();
  const categoryPaths = productChildSlugs(rawProduct, categoryTree).map((slug) => findCategoryChild(slug, categoryTree)).filter((item) => item !== undefined);
  const priority = priorityProducts[id];
  const related = relatedProducts(rawProduct, await getProducts(), locale);
  const productName = product.nameCn || product.nameEn || t("未命名产品", "Unnamed product");
  const productCrumb = { name: productName, path: `/products/${encodeURIComponent(id)}` };
  const baseCrumbs = [
    { name: t("首页", "Home"), path: "/" },
    { name: t("产品中心", "Products"), path: "/products" }
  ];
  // One breadcrumb trail per category the product belongs to (the primary category first).
  const breadcrumbTrails = categoryPaths.length ? categoryPaths.map((path) => [
    ...baseCrumbs,
    { name: nodeName(path.group, locale), path: `/products/category/${path.group.slug}` },
    { name: nodeName(path.child, locale), path: `/products/category/${path.child.slug}` },
    productCrumb
  ]) : [[
    ...baseCrumbs,
    ...(category ? [{ name: t(category.nameZh, category.name), path: `/products/category/${category.slug}` }] : []),
    productCrumb
  ]];
  const schemas = breadcrumbTrails.map((trail) => ({
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map(({ name, path }, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name,
      item: absoluteUrl(localizePath(path, locale))
    }))
  }));

  return (
    <div className="shell">
      <Header site={site} />
      <main className="main">
        {schemas.map((schema, index) => <script type="application/ld+json" key={index} dangerouslySetInnerHTML={{ __html: jsonLd(schema) }} />)}
        <nav className="product-breadcrumbs" aria-label={t("面包屑", "Breadcrumb")}>
          {breadcrumbTrails.map((trail, trailIndex) => (
            <div className="product-breadcrumb" key={trailIndex}>
              {trail.map(({ name, path }, index) => (
                <Fragment key={path}>
                  {index > 0 && <span>/</span>}
                  {index === trail.length - 1 ? <span>{name}</span> : <Link href={path}>{name}</Link>}
                </Fragment>
              ))}
            </div>
          ))}
        </nav>

        <section className="product-detail-hero">
          <div className="product-detail-image">
            {product.image ? <img src={product.image} alt={product.nameCn || product.nameEn} /> : <span>{t("产品图片", "Product image")}</span>}
          </div>

          <div className="product-detail-summary">
            <h1>{productName}</h1>
            {locale === "zh" && product.nameCn && product.nameEn && <p className="product-subtitle">{product.nameEn}</p>}

            <dl className="product-field-list">
              <div>
                <dt>{t("英文名", "Product name")}</dt>
                <dd>{product.nameEn}</dd>
              </div>
              {product.synonyms && (
                <div>
                  <dt>{t("同义词", "Synonyms")}</dt>
                  <dd>{product.synonyms}</dd>
                </div>
              )}
              <div>
                <dt>{t("产品编号", "Catalog number")}</dt>
                <dd>{product.catalogNo || product.sku}</dd>
              </div>
              <div>
                <dt>{t("产品分类", "Category")}</dt>
                <dd>{categoryPaths.length ? categoryPaths.map(({ child }, index) => <Fragment key={child.slug}>{index > 0 && (locale === "en" ? ", " : "、")}<Link href={`/products/category/${child.slug}`}>{nodeName(child, locale)}</Link></Fragment>) : category ? <Link href={`/products/category/${category.slug}`}>{product.category}</Link> : product.category}</dd>
              </div>
              <div>
                <dt>{t("CAS 号", "CAS number")}</dt>
                <dd>{product.cas}</dd>
              </div>
              <div>
                <dt>{t("分子式", "Molecular formula")}</dt>
                <dd>{product.formula}</dd>
              </div>
              <div>
                <dt>{t("分子量", "Molecular weight")}</dt>
                <dd>{product.molecularWeight}</dd>
              </div>
            </dl>
          </div>
        </section>

        <section className="product-offer">
          <div className="offer-grid">
            <div>
              <span>{t("编号", "Catalog number")}</span>
              <b>{product.catalogNo || product.sku}</b>
            </div>
            <div>
              <span>{t("品牌", "Brand")}</span>
              <b>{product.brand}</b>
            </div>
            <div>
              <span>{t("纯度", "Purity")}</span>
              <b>{product.purity}</b>
            </div>
            <div>
              <span>{t("包装", "Pack size")}</span>
              <b>{product.packageSize}</b>
            </div>
            <div>
              <span>{t("货期", "Lead time")}</span>
              <b>{product.leadTime}</b>
            </div>
            <div className="offer-price">
              <span>{t("价格", "Price")}</span>
              <ProductDetailActions productId={product.id} />
            </div>
          </div>
        </section>

        {locale === "en" && priority && (
          <section className="seo-copy">
            <h2>Product overview</h2>
            <p>{priority.summary}</p>
            <h2>Choosing the correct material</h2>
            <p>{priority.selection}</p>
            <h2>Request specifications and a quotation</h2>
            <p>Quote catalog number <strong>{product.catalogNo || product.sku}</strong>{product.cas ? ` and CAS ${product.cas}` : ""}, the quantity required and your documentation needs. Confirm purity, pack size, lead time and any handling requirements with our sales team.</p>
            <p><a href="mailto:inquiry@biochemsyn.com">inquiry@biochemsyn.com</a> · <Link href="/contact">Contact KASONS</Link></p>
          </section>
        )}
        {!priority && !hasProductCopy(product) && (
          <section className="seo-copy">
            <h2>{t("产品概览", "Product overview")}</h2>
            <p>{productFactsSummary(product, locale, productName)}</p>
          </section>
        )}
        <section className="product-tabs">
          <input id="tab-basic" name="product-tabs" type="radio" defaultChecked />
          <input id="tab-references" name="product-tabs" type="radio" />
          <input id="tab-certificate" name="product-tabs" type="radio" />

          <div className="tab-labels" role="tablist" aria-label={t("产品详情", "Product details")}>
            <label htmlFor="tab-basic">{t("基本信息", "Basic information")}</label>
            <label htmlFor="tab-references">{t("参考文献", "References")}</label>
            <label htmlFor="tab-certificate">{t("质检证书", "Quality certificates")}</label>
          </div>

          <div className="tab-panels">
            <div className="tab-panel panel-basic">
              <RichTextContent content={basicInfo} locale={locale} imageAlt={t("产品说明图片", "Product information image")} />
            </div>
            <div className="tab-panel panel-references">
              {lines(references).map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
            <div className="tab-panel panel-certificate">
              {lines(certificate).map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
          </div>
        </section>
        <RelatedProductLinks products={related} locale={locale} />
        <Footer site={site} />
      </main>
    </div>
  );
}
