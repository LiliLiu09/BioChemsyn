import type { Product } from "./types";
import type { Locale } from "./i18n";
import { isProductAvailable, localizeProduct } from "./content-locale";
import { categoryForProduct } from "./catalog-seo";

export function readableText(value: string) {
  return value.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<[^>]*>/g, " ").replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/\s+/g, " ").trim();
}

const genericProductCopy = /^(please contact us for product details and specifications\.?|view chemical identity and research reagent specifications\.?.*)$/i;
const placeholderValue = /on request|please enquire|^-+$|^n\/?a$/i;

function usable(value?: string) {
  const text = (value || "").trim();
  return text && !placeholderValue.test(text) ? text : "";
}

/** True when the editor wrote real product copy rather than leaving the field empty or generic. */
export function hasProductCopy(product: Product) {
  const text = readableText(product.details || "");
  return text.length > 35 && !genericProductCopy.test(text);
}

/** A factual, product-specific paragraph built only from fields the product actually has. */
export function productFactsSummary(product: Product, locale: Locale, name: string): string {
  const cas = usable(product.cas);
  const category = usable(product.category);
  const formula = usable(product.formula);
  const weight = usable(product.molecularWeight);
  const synonyms = usable(product.synonyms);
  const catalog = usable(product.catalogNo) || usable(product.sku);
  if (locale === "en") {
    const parts = [`${name}${cas ? ` (CAS ${cas})` : ""} is a research reagent supplied by KASONS${category ? ` in the ${category} range` : ""}.`];
    if (formula || weight) parts.push(`${formula ? `Molecular formula: ${formula}` : ""}${formula && weight ? "; " : ""}${weight ? `molecular weight: ${weight}` : ""}.`);
    parts.push(`Request a quotation and batch documentation${catalog ? ` for catalog number ${catalog}` : ""}.`);
    if (synonyms) parts.push(`Also known as ${synonyms}.`);
    return parts.join(" ");
  }
  const parts = [`${name}${cas ? `（CAS ${cas}）` : ""}是凯森斯生物提供的科研试剂${category ? `，属于${category}类` : ""}。`];
  if (formula || weight) parts.push(`${formula ? `分子式：${formula}` : ""}${formula && weight ? "；" : ""}${weight ? `分子量：${weight}` : ""}。`);
  parts.push(`如需报价或批次资料，请联系我们${catalog ? `并提供产品编号 ${catalog}` : ""}。`);
  if (synonyms) parts.push(`别名：${synonyms}。`);
  return parts.join("");
}

export function productSearchDescription(product: Product, locale: Locale, name: string): string {
  const identity = `${name}${product.cas ? ` (CAS ${product.cas})` : ""}`;
  const paragraphs = product.details.replace(/<\/(?:p|div|h[1-6])\s*>|<br\s*\/?>/gi, "\n")
    .split(/\n+/).map(readableText);
  const isCopy = (paragraph: string) => paragraph.length > 35 && paragraph !== name && !genericProductCopy.test(paragraph);
  // Admin content usually starts with a name-only heading, sometimes bilingual.
  const copy = paragraphs.find((paragraph, index) => index > 0 && isCopy(paragraph)) || paragraphs.find(isCopy);
  const limit = locale === "en" ? 240 : 160;
  if (!copy) {
    // Synonyms come last, so a long list is what gets cut; never cut mid-sentence.
    const full = productFactsSummary(product, locale, name);
    if (full.length <= limit) return full;
    const cut = full.slice(0, limit);
    const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("。"));
    return end > 40 ? cut.slice(0, end + 1) : cut;
  }
  return `${identity}. ${copy}`.slice(0, limit);
}

function visibleUniqueProducts(products: Product[], locale: Locale) {
  const seen = new Set<string>();
  return products.filter((product) => {
    if (!isProductAvailable(product, locale)) return false;
    const key = product.cas.trim() || product.id;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function relatedProducts(product: Product, products: Product[], locale: Locale) {
  const category = categoryForProduct(product);
  return visibleUniqueProducts(products.filter((item) => item.id !== product.id && (!product.cas || item.cas !== product.cas))
    .filter((item) => category ? categoryForProduct(item)?.slug === category.slug : Boolean(product.category) && item.category === product.category), locale)
    .slice(0, 4).map((item) => localizeProduct(item, locale));
}

export function mentionedProducts(text: string, products: Product[], locale: Locale) {
  const visible = readableText(text).toLowerCase().replace(/[′’]/g, "'");
  const contains = (term: string) => {
    const escaped = term.toLowerCase().replace(/[′’]/g, "'").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?<![a-z0-9-])${escaped}(?![a-z0-9-])`, "i").test(visible);
  };
  const matching = products.filter((product) => {
    if (!isProductAvailable(product, locale)) return false;
    const name = localizeProduct(product, locale).nameEn.trim();
    return (/^\d{2,7}-\d{2}-\d$/.test(product.cas) && contains(product.cas)) || (name.length >= 6 && contains(name));
  });
  return visibleUniqueProducts(matching, locale).slice(0, 6).map((product) => localizeProduct(product, locale));
}
