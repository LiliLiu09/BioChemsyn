import Link from "@/components/LocaleLink";
import { translate, type Locale } from "@/lib/i18n";
import type { Product } from "@/lib/types";
import { recommendedProducts } from "@/lib/product-recommendations";

export function PromotedProductLinks({ products, locale }: { products: Product[]; locale: Locale }) {
  const items = recommendedProducts(products, locale);
  if (!items.length) return null;

  const title = translate(locale, "重点推荐科研试剂", "Featured research reagents");
  return (
    <section className="product-section" aria-label={title}>
      <div className="section-heading"><h2>{title}</h2></div>
      <div className="seo-category-links promoted-product-links">
        {items.map((product) => (
          <Link className="btn" key={product.id} href={`/products/${encodeURIComponent(product.id)}`}>
            {product.nameCn || product.nameEn || product.catalogNo}{product.cas ? ` · CAS ${product.cas}` : ""}
          </Link>
        ))}
      </div>
    </section>
  );
}
