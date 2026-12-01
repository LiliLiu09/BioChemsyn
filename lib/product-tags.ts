export const FEATURED_PRODUCT_TAG = "明星产品";
export const FEATURED_PRODUCT_TAG_EN = "Featured product";
export const RECOMMENDED_PRODUCT_TAG = "重点推荐";
export const RECOMMENDED_PRODUCT_TAG_EN = "Recommended product";

const recommendedTags = new Set([RECOMMENDED_PRODUCT_TAG.toLowerCase(), RECOMMENDED_PRODUCT_TAG_EN.toLowerCase()]);
const internalProductTags = new Set([FEATURED_PRODUCT_TAG.toLowerCase(), FEATURED_PRODUCT_TAG_EN.toLowerCase(), ...recommendedTags]);

export function isRecommendedProductTag(tag: string) {
  return recommendedTags.has(tag.trim().toLowerCase());
}

export function isRecommendedProduct(tags: string[] | undefined) {
  return (tags || []).some(isRecommendedProductTag);
}

export function isInternalProductTag(tag: string) {
  return internalProductTags.has(tag.trim().toLowerCase());
}

export function publicProductTags(tags: string[] | undefined) {
  return (tags || []).filter((tag) => !isInternalProductTag(tag));
}
