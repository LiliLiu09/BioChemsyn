import type { Product } from "./types";
import type { Locale } from "./i18n";
import { isProductAvailable, localizeProduct } from "./content-locale";
import { isRecommendedProduct } from "./product-tags";
import { sortProductsByPriority } from "./product-priority";

/** Select from original records before localization removes internal tags. */
export function recommendedProducts(products: Product[], locale: Locale) {
  return sortProductsByPriority(products.filter((product) => isRecommendedProduct(product.tags) && isProductAvailable(product, locale)))
    .map((product) => localizeProduct(product, locale));
}
