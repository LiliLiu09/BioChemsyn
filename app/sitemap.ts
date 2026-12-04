import type { MetadataRoute } from "next";
import { getCategoryTree, getProducts, getPublishedInfoArticles, getPublishedNewsArticles } from "@/lib/cms";
import { sitemapEntries } from "@/lib/sitemap-entries";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [products, news, info, tree] = await Promise.all([getProducts(), getPublishedNewsArticles(), getPublishedInfoArticles(), getCategoryTree()]);
  return sitemapEntries(products, news, info, tree);
}
