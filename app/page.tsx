import Link from "@/components/LocaleLink";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { ProductBrowser } from "@/components/ProductBrowser";
import { PromotedProductLinks } from "@/components/PromotedProductLinks";
import { getCategoryTree, getProducts, getPublishedNewsArticles, getSiteContent } from "@/lib/cms";
import { GlobalSearchForm } from "@/components/GlobalSearchForm";
import { isArticleAvailable, isProductAvailable, localizeArticle, localizeProduct, localizeSiteContent } from "@/lib/content-locale";
import { getLocale } from "@/lib/locale-server";
import { localizePath, translate } from "@/lib/i18n";
import { absoluteUrl, jsonLd } from "@/lib/seo";
import { countedCategoryTree, nodeName, otherGroup } from "@/lib/category-tree";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function HomePage() {
  const [rawSite, rawProducts, news, locale, tree] = await Promise.all([getSiteContent(), getProducts(), getPublishedNewsArticles(3), getLocale(), getCategoryTree()]);
  const t = (zh: string, en: string) => translate(locale, zh, en);
  const site = localizeSiteContent(rawSite, locale);
  const products = rawProducts
    .filter((product) => isProductAvailable(product, locale))
    .map((product) => localizeProduct(product, locale));
  const categoryGroups = countedCategoryTree(products, tree);
  const latestNews = news
    .filter((article) => isArticleAvailable(article, locale))
    .map((article) => localizeArticle(article, locale))
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    .slice(0, 3);

  const homeUrl = absoluteUrl(localizePath("/", locale));
  // Only facts already on the site: names, address-free contact email and the existing logo file.
  const siteSchema = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${homeUrl}#organization`,
        name: site.companyName || site.brandName,
        url: homeUrl,
        logo: absoluteUrl("/kasons-logo.jpg"),
        ...(site.contactEmail ? { email: site.contactEmail } : {})
      },
      {
        "@type": "WebSite",
        "@id": `${homeUrl}#website`,
        name: site.brandName,
        url: homeUrl,
        inLanguage: locale === "en" ? "en" : "zh-CN",
        publisher: { "@id": `${homeUrl}#organization` }
      }
    ]
  };

  return (
    <div className="shell">
      <Header site={site} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(siteSchema) }} />
      <section className="home-scroll-banner" aria-label={t("首页轮播展示", "KASONS highlights")}>
        <div className="home-scroll-track">
          <Link className="home-scroll-slide image-slide" href="/products">
            <img className="home-carousel-image" src="/carousel-full-flow.webp?v=6" width={1875} height={492} fetchPriority="high" decoding="async" alt={t("科研试剂、标准品与化学品检索", "Search research reagents, reference standards and chemicals")} />
          </Link>
          <Link className="home-scroll-slide image-slide" href="/products">
            <img className="home-carousel-image" src={locale === "en" ? "/carousel-en-brand.webp?v=2" : "/carousel-full-brand.webp?v=6"} width={1875} height={492} decoding="async" alt={t("KASONS 凯森斯生物 糖究未来 合成无限", "KASONS — exploring glycochemistry, advancing synthesis")} />
          </Link>
          <Link className="home-scroll-slide image-slide" href="/cart">
            <img className="home-carousel-image" src={locale === "en" ? "/carousel-en-search.webp?v=2" : "/carousel-full-search.webp?v=6"} width={1875} height={492} decoding="async" alt={t("KASONS 询价流程", "KASONS enquiry process")} />
          </Link>
          <Link className="home-scroll-slide image-slide" href="/cart">
            <img className="home-carousel-image" src="/carousel-full-lab.webp?v=6" width={1877} height={492} decoding="async" alt={t("科研试剂、标准品与化学品产品库", "Research reagents, reference standards and chemicals catalogue")} />
          </Link>
        </div>
        <div className="home-scroll-dots" aria-hidden="true">
          <span />
          <span />
          <span />
          <span />
        </div>
      </section>
      <main className="main home-main">
        <section className="home-intro">
          <h1>{site.heroTitle}</h1>
          {site.heroDescription && <p>{site.heroDescription}</p>}
        </section>
        <div className="home-shell-layout">
          <aside className="home-category-rail" aria-label={t("首页产品分类", "Product categories")}>
            <div className="home-category-title">
              <b>{t("全部分类", "All categories")}</b>
            </div>
            <div className="home-category-list">
              <Link href="/products">{t("全部产品", "All products")}</Link>
              {categoryGroups.groups.map(({ group, children }) => (
                <div className="home-category-group" key={group.slug}>
                  <Link className="home-category-group-title" href={`/products/category/${group.slug}`}>{nodeName(group, locale)}</Link>
                  {children.map(({ child }) => (
                    <Link className="home-category-child" href={`/products/category/${child.slug}`} key={child.slug}>{nodeName(child, locale)}</Link>
                  ))}
                </div>
              ))}
              {categoryGroups.other > 0 && <Link href={`/products/category/${otherGroup.slug}`}>{nodeName(otherGroup, locale)}</Link>}
            </div>
          </aside>

          <div className="home-page-content">
            <div className="home-middle-content">
              <section className="product-section">
                <div className="section-heading">
                  <span className="eyebrow">{t("全站搜索", "Search the website")}</span>
                  <h2>{t("搜索产品、新闻与资讯", "Search products, news and resources")}</h2>
                </div>

                <GlobalSearchForm />
              </section>
            <PromotedProductLinks products={rawProducts} locale={locale} />
              <ProductBrowser compact products={products} />

              {latestNews.length > 0 && (
                <section className="section-block">
                  <div className="section-heading product-heading">
                    <div>
                      <span className="eyebrow">{t("新闻中心", "News")}</span>
                      <h2>{t("公司新闻与产品资讯", "Company news and product updates")}</h2>
                    </div>
                    <Link className="btn" href="/news">
                      {t("查看全部新闻", "View all news")}
                    </Link>
                  </div>
                  <div className="news-list">
                    {latestNews.map((article) => (
                      <article className="news-card" key={article.id}>
                        <div className="news-date">
                          <b>{article.publishedAt.slice(8, 10)}</b>
                          <span>{article.publishedAt.slice(0, 7)}</span>
                        </div>
                        <div className="news-card-body">
                          <div className="news-meta">
                            <span>{article.category}</span>
                            <span>{t("阅读量：", "Views: ")}{article.views}</span>
                          </div>
                          <h2>
                            <Link href={`/news/${article.slug}`}>{article.title}</Link>
                          </h2>
                          <p>{article.summary}</p>
                          <Link className="locked" href={`/news/${article.slug}`}>
                            {t("查看全文", "Read more")}
                          </Link>
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              )}
            </div>

            <section className="cta-band" id="support">
              <div>
                <span className="eyebrow">{t("采购支持", "Purchasing support")}</span>
                <h2>{t("需要批量规格、替代品或交期确认？", "Need bulk quantities, alternatives or lead times?")}</h2>
                <p>{t("将目标产品加入询价车，销售团队会结合数量、库存和客户需求回复报价。也可以直接通过电话或邮件联系。", "Add products to your quote cart. Our sales team will reply based on quantities, stock and your requirements. You can also contact us by phone or email.")}</p>
              </div>
              <div className="contact-stack">
                <a className="contact-link" href={`tel:${site.supportPhone}`}>
                  {site.supportPhone}
                </a>
                <a className="contact-link" href={`mailto:${site.contactEmail}`}>
                  {site.contactEmail}
                </a>
                <Link className="btn primary large" href="/cart">
                  {t("查看询价车", "View quote cart")}
                </Link>
              </div>
            </section>
          </div>
        </div>

        <Footer site={site} />
      </main>
    </div>
  );
}
