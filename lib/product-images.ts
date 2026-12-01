export const englishDefaultProductImage = "/product-default-kasons-en.webp";

/** Only replace the shared company placeholder; preserve real product photos. */
export function englishProductImage(image: string | undefined) {
  if (!image?.trim() || /(?:^|\/)product-default-kasons\.(?:png|webp)(?:[?#].*)?$/i.test(image.trim())) {
    return englishDefaultProductImage;
  }
  return image;
}
