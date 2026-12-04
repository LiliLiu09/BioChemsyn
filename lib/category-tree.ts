import type { Product } from "./types";

/**
 * Two-level catalogue hierarchy. Products keep their free-text `category`; this table only says which
 * group a category belongs to, so no database change is needed. Child slugs reuse the existing flat
 * category URLs where one exists, so already-indexed addresses keep working.
 */
export type CategoryChild = { slug: string; nameZh: string; name: string; keys: readonly string[] };
export type CategoryGroup = { slug: string; nameZh: string; name: string; children: readonly CategoryChild[] };

export const defaultCategoryTree: readonly CategoryGroup[] = [
  {
    slug: "nucleotide-sugars", nameZh: "糖核苷酸", name: "Nucleotide Sugars",
    children: [
      { slug: "udp-sugars", nameZh: "UDP-糖", name: "UDP-Sugars", keys: ["UDP-糖", "修饰型 UDP-糖"] },
      { slug: "gdp-sugars", nameZh: "GDP-糖", name: "GDP-Sugars", keys: ["GDP-糖", "修饰型 GDP-糖"] },
      { slug: "cmp-sialic-acids", nameZh: "CMP-唾液酸", name: "CMP-Sialic Acids", keys: ["CMP-唾液酸/非酮糖"] },
      { slug: "other-nucleotide-sugars", nameZh: "其他糖核苷酸", name: "Other Nucleotide Sugars", keys: ["糖核苷酸", "ADP-糖"] }
    ]
  },
  {
    slug: "oligosaccharides", nameZh: "寡糖", name: "Oligosaccharides",
    children: [
      { slug: "human-milk-oligosaccharides", nameZh: "人乳寡糖（HMO）", name: "Human Milk Oligosaccharides (HMOs)", keys: ["人乳寡糖（HMO）", "母乳低聚糖（HMO）"] },
      { slug: "blood-group-lewis-antigens", nameZh: "血型 / Lewis 抗原", name: "Blood Group / Lewis Antigens", keys: ["血型抗原/肿瘤相关糖抗原", "血型/Lewis抗原寡糖"] },
      { slug: "glycosphingolipid-oligosaccharides", nameZh: "糖鞘脂相关寡糖", name: "Glycosphingolipid-Related Oligosaccharides", keys: ["糖鞘脂相关寡糖", "糖鞘脂与神经节苷脂"] },
      { slug: "other-oligosaccharides", nameZh: "其他寡糖", name: "Other Oligosaccharides", keys: ["其他寡糖/糖链标准品", "寡糖（其他/结构单元）"] }
    ]
  },
  {
    slug: "monosaccharides", nameZh: "单糖及衍生物", name: "Monosaccharides & Derivatives",
    children: [
      { slug: "monosaccharides-basic", nameZh: "单糖", name: "Monosaccharides", keys: ["单糖", "单糖及衍生物"] },
      { slug: "amino-sugars", nameZh: "氨基糖", name: "Amino Sugars", keys: ["氨基糖及衍生物"] },
      { slug: "uronic-acids", nameZh: "糖醛酸", name: "Uronic Acids", keys: ["糖醛酸及衍生物"] },
      { slug: "sugar-phosphates", nameZh: "糖磷酸酯", name: "Sugar Phosphates", keys: ["糖磷酸酯"] },
      { slug: "sialic-acids", nameZh: "唾液酸与糖酸", name: "Sialic Acids & Sugar Acids", keys: ["唾液酸及衍生物", "糖酸（KDO/唾液酸类）"] }
    ]
  },
  {
    slug: "click-chemistry-sugars", nameZh: "点击化学糖", name: "Click Chemistry Sugars",
    children: [
      { slug: "azido-alkynyl-sugars", nameZh: "叠氮 / 炔基糖", name: "Azido & Alkynyl Sugars", keys: ["点击化学糖（叠氮/炔基）"] }
    ]
  },
  {
    slug: "glycoconjugates-probes", nameZh: "糖缀合物与探针", name: "Glycoconjugates & Probes",
    children: [
      { slug: "glycopeptides-probes", nameZh: "糖肽与生物素探针", name: "Glycopeptides & Biotin Probes", keys: ["糖缀合物（糖肽/生物素探针）"] },
      { slug: "glycosides-substrates", nameZh: "糖苷与酶底物", name: "Glycosides & Enzyme Substrates", keys: ["糖苷与酶底物"] }
    ]
  },
  {
    slug: "nucleotides-enzymes", nameZh: "核苷酸与酶", name: "Nucleotides & Enzymes",
    children: [
      { slug: "nucleosides-nucleotides", nameZh: "核苷、核苷酸与辅酶", name: "Nucleosides, Nucleotides & Coenzymes", keys: ["核苷、核苷酸与辅酶", "核苷多磷酸"] },
      { slug: "enzymes", nameZh: "酶类", name: "Enzymes", keys: ["酶类（生物催化剂）"] }
    ]
  }
];

export const otherGroup = { slug: "other-products", nameZh: "其他产品", name: "Other Products" } as const;
/** Existing page that predates the tree; its address stays valid and may not be reused for a category. */
export const reservedCategorySlugs: readonly string[] = [otherGroup.slug, "glycan-research-reagents"];

/** Kept for code that only needs the built-in tree; live pages read the stored tree instead. */
export const categoryTree = defaultCategoryTree;

type CategoryOwner = Pick<Product, "category" | "categoryKey"> & { extraCategories?: string[]; translations?: Product["translations"] };
export type CategoryPath = { group: CategoryGroup; child: CategoryChild };
type Tree = readonly CategoryGroup[];

/** The category text stored on a product when it is put into this subcategory. */
export const primaryCategoryKey = (child: Pick<CategoryChild, "keys" | "nameZh">) => child.keys[0] || child.nameZh;

const lookups = new WeakMap<Tree, Map<string, CategoryPath>>();
function lookup(tree: Tree) {
  let map = lookups.get(tree);
  if (!map) {
    map = new Map();
    for (const group of tree) for (const child of group.children) for (const key of child.keys) if (!map.has(key)) map.set(key, { group, child });
    lookups.set(tree, map);
  }
  return map;
}

export function categoryPathForProduct(product: CategoryOwner, tree: Tree = defaultCategoryTree): CategoryPath | undefined {
  return lookup(tree).get((product.categoryKey || product.category || "").trim());
}

export type CategoryNode =
  | { level: "group"; group: CategoryGroup; keys: readonly string[] }
  | { level: "child"; group: CategoryGroup; child: CategoryChild; keys: readonly string[] };

export function findCategoryNode(slug: string, tree: Tree = defaultCategoryTree): CategoryNode | undefined {
  for (const group of tree) {
    if (group.slug === slug) return { level: "group", group, keys: group.children.flatMap((child) => child.keys) };
    const child = group.children.find((item) => item.slug === slug);
    if (child) return { level: "child", group, child, keys: child.keys };
  }
  return undefined;
}

/** Slugs of every subcategory a product belongs to: the primary one first, then valid extras. */
export function productChildSlugs(product: CategoryOwner, tree: Tree = defaultCategoryTree): string[] {
  const slugs: string[] = [];
  const primary = categoryPathForProduct(product, tree);
  if (primary) slugs.push(primary.child.slug);
  for (const slug of product.extraCategories ?? product.translations?.extraCategories ?? []) {
    if (!slugs.includes(slug) && findCategoryChild(slug, tree)) slugs.push(slug);
  }
  return slugs;
}

export function productsInNode<T extends CategoryOwner>(node: CategoryNode, products: readonly T[], tree: Tree = defaultCategoryTree): T[] {
  const slugs = new Set(node.level === "group" ? node.group.children.map((child) => child.slug) : [node.child.slug]);
  return products.filter((product) => productChildSlugs(product, tree).some((slug) => slugs.has(slug)));
}

export type CountedGroup = { group: CategoryGroup; count: number; children: Array<{ child: CategoryChild; count: number }> };

/** Tree with product counts. A product in several subcategories counts once per subcategory and once per parent. Empty children are dropped. */
export function countedCategoryTree(products: readonly CategoryOwner[], tree: Tree = defaultCategoryTree): { groups: CountedGroup[]; other: number; total: number } {
  const counts = new Map<string, number>();
  const groupCounts = new Map<string, number>();
  let other = 0;
  for (const product of products) {
    const slugs = productChildSlugs(product, tree);
    if (!slugs.length) { other += 1; continue; }
    const seenGroups = new Set<string>();
    for (const slug of slugs) {
      counts.set(slug, (counts.get(slug) || 0) + 1);
      const found = findCategoryChild(slug, tree);
      if (found && !seenGroups.has(found.group.slug)) { seenGroups.add(found.group.slug); groupCounts.set(found.group.slug, (groupCounts.get(found.group.slug) || 0) + 1); }
    }
  }
  const groups = tree.map((group) => {
    const children = group.children.map((child) => ({ child, count: counts.get(child.slug) || 0 })).filter((item) => item.count > 0);
    return { group, count: groupCounts.get(group.slug) || 0, children };
  }).filter((item) => item.count > 0);
  return { groups, other, total: products.length };
}

export const nodeName = (item: { name: string; nameZh: string }, locale: "zh" | "en") => (locale === "en" ? item.name : item.nameZh);

export function findCategoryChild(slug: string, tree: Tree = defaultCategoryTree): CategoryPath | undefined {
  for (const group of tree) {
    const child = group.children.find((item) => item.slug === slug);
    if (child) return { group, child };
  }
  return undefined;
}

/** Filter value used by the admin list: "all", "other", "g:<group slug>" or "c:<subcategory slug>". */
export function matchesCategoryFilter(product: CategoryOwner, filter: string, tree: Tree = defaultCategoryTree): boolean {
  if (!filter || filter === "all") return true;
  const slugs = productChildSlugs(product, tree);
  if (filter === "other") return slugs.length === 0;
  if (filter.startsWith("g:")) return slugs.some((slug) => findCategoryChild(slug, tree)?.group.slug === filter.slice(2));
  if (filter.startsWith("c:")) return slugs.includes(filter.slice(2));
  return false;
}

/** Set a product's subcategories: the first is the primary one (stored as the Chinese category), the rest are extras. The English category lists every subcategory name. Unknown slugs are ignored. */
export function withCategories<T extends Pick<Product, "category" | "translations">>(product: T, slugs: readonly string[], tree: Tree = defaultCategoryTree): T {
  const found = Array.from(new Set(slugs)).map((slug) => findCategoryChild(slug, tree)).filter((item): item is CategoryPath => Boolean(item));
  const [primary, ...extra] = found;
  const translations: NonNullable<Product["translations"]> = { ...product.translations };
  if (primary || translations.en) translations.en = { ...translations.en, category: found.map((item) => item.child.name).join(", ") };
  if (extra.length) translations.extraCategories = extra.map((item) => item.child.slug); else delete translations.extraCategories;
  return { ...product, category: primary ? primaryCategoryKey(primary.child) : "", translations };
}

/** English category derived from the category tree (every subcategory the product belongs to). Products outside the tree keep what they have. */
export function syncEnglishCategory<T extends Pick<Product, "category" | "translations"> & { extraCategories?: string[] }>(product: T, tree: Tree = defaultCategoryTree): T {
  const names = productChildSlugs(product, tree).map((slug) => findCategoryChild(slug, tree)?.child.name).filter(Boolean).join(", ");
  if (!names || product.translations?.en?.category === names) return product;
  return { ...product, translations: { ...product.translations, en: { ...product.translations?.en, category: names } } };
}

/** Make a subcategory the primary one, keeping the product's other subcategories as extras. */
export function withCategoryChild<T extends Pick<Product, "category" | "translations"> & { extraCategories?: string[] }>(product: T, childSlug: string, tree: Tree = defaultCategoryTree): T {
  if (!findCategoryChild(childSlug, tree)) return product;
  const rest = productChildSlugs(product, tree).filter((slug) => slug !== childSlug);
  return withCategories(product, [childSlug, ...rest], tree);
}

export const categoryLimits = { groups: 30, childrenPerGroup: 60, name: 80, keys: 20 } as const;
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const hanPattern = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/;

export function slugFromName(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
}

function cleanLabel(value: unknown) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

/** Validates and normalises a tree sent by the admin page. Never trust the shape of the input. */
export function validateCategoryTree(input: unknown): { ok: true; tree: CategoryGroup[] } | { ok: false; error: string } {
  if (!Array.isArray(input)) return { ok: false, error: "The category tree must be a list." };
  if (input.length > categoryLimits.groups) return { ok: false, error: `At most ${categoryLimits.groups} parent categories are allowed.` };
  const slugs = new Set<string>(reservedCategorySlugs);
  const keys = new Set<string>();
  const tree: CategoryGroup[] = [];
  const label = (item: Record<string, unknown>, where: string) => {
    const nameZh = cleanLabel(item.nameZh), name = cleanLabel(item.name);
    if (!nameZh) return `${where}: enter the Chinese name.`;
    if (!name) return `${where}: enter the English name.`;
    if (nameZh.length > categoryLimits.name || name.length > categoryLimits.name) return `${where}: names are limited to ${categoryLimits.name} characters.`;
    if (hanPattern.test(name)) return `${where}: the English name must not contain Chinese characters.`;
    const slug = cleanLabel(item.slug) || slugFromName(name);
    if (!slugPattern.test(slug)) return `${where}: the address must use lower-case letters, numbers and hyphens (for example "udp-sugars").`;
    if (slugs.has(slug)) return `${where}: the address "${slug}" is already used.`;
    slugs.add(slug);
    return { slug, nameZh, name };
  };
  for (const [index, raw] of input.entries()) {
    const item = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const group = label(item, `Parent category ${index + 1}`);
    if (typeof group === "string") return { ok: false, error: group };
    const rawChildren = Array.isArray(item.children) ? item.children : [];
    if (rawChildren.length > categoryLimits.childrenPerGroup) return { ok: false, error: `${group.nameZh}: at most ${categoryLimits.childrenPerGroup} subcategories are allowed.` };
    const children: CategoryChild[] = [];
    for (const [childIndex, rawChild] of rawChildren.entries()) {
      const childItem = (rawChild && typeof rawChild === "object" ? rawChild : {}) as Record<string, unknown>;
      const child = label(childItem, `${group.nameZh} › subcategory ${childIndex + 1}`);
      if (typeof child === "string") return { ok: false, error: child };
      const rawKeys = Array.isArray(childItem.keys) ? childItem.keys : [];
      const childKeys = Array.from(new Set([...rawKeys.map(cleanLabel).filter(Boolean), ...(rawKeys.length ? [] : [child.nameZh])])).slice(0, categoryLimits.keys);
      for (const key of childKeys) {
        if (keys.has(key)) return { ok: false, error: `${child.nameZh}: the category name "${key}" is already used by another subcategory.` };
        keys.add(key);
      }
      children.push({ ...child, keys: childKeys });
    }
    tree.push({ ...group, children });
  }
  return { ok: true, tree };
}
