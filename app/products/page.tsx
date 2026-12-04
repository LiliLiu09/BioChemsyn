import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { ProductBrowser } from "@/components/ProductBrowser";
import { PromotedProductLinks } from "@/components/PromotedProductLinks";
import { getCategoryTree, getProducts, getSiteContent } from "@/lib/cms";
import { isProductAvailable, localizeProduct, localizeSiteContent } from "@/lib/content-locale";
import { getLocale } from "@/lib/locale-server";
import { translate } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";
import { CategoryTree } from "@/components/CategoryTree";
import { categoryForProduct } from "@/lib/catalog-seo";
import { productPagePath } from "@/lib/product-pagination";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ q?: string; category?: string; page?: string }> }) {
  const locale = await getLocale();
  const query = await searchParams;
  const category = categoryForProduct({ category: query.category || "" });
  const metadata = pageMetadata(productPagePath(category ? `/products/category/${category.slug}` : "/products", query.page), locale,
    translate(locale, "科研试剂与糖化学产品 | KASONS", "Glycochemistry & Research Reagents | KASONS"),
    translate(locale, "浏览凯森斯糖核苷酸、人乳寡糖、糖链试剂与化学品，按 CAS、名称和货号查询并提交询价。", "Browse nucleotide sugars, HMOs and glycan research reagents. Search by product name, CAS or catalog number and request a quotation from KASONS."));
  return { ...metadata, ...(query.q ? { robots: { index: false, follow: true } } : {}) };
}

export default async function ProductsPage() {
  const [rawSite, rawProducts, locale] = await Promise.all([getSiteContent(), getProducts(), getLocale()]);
  const site = localizeSiteContent(rawSite, locale);
  const products = rawProducts
    .filter((product) => isProductAvailable(product, locale))
    .map((product) => localizeProduct(product, locale));

  return (
    <div className="shell">
      <Header site={site} />
      <main className="main">
        <h1>{translate(locale, "科研试剂与糖化学产品", "Glycochemistry & Research Reagents")}</h1>
        <div className="catalog-layout">
          <CategoryTree tree={await getCategoryTree()} products={products} locale={locale} />
          <div className="catalog-content">
            <PromotedProductLinks products={rawProducts} locale={locale} />
            <ProductBrowser products={products} />
          </div>
        </div>
        <Footer site={site} />
      </main>
    </div>
  );
}
