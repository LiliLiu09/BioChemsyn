import Link from "@/components/LocaleLink";
import { CategoryNavDrawer } from "@/components/CategoryNavDrawer";
import { countedCategoryTree, nodeName, otherGroup, type CategoryGroup } from "@/lib/category-tree";
import type { Locale } from "@/lib/i18n";
import type { Product } from "@/lib/types";

/** Server-rendered, crawlable category tree with product counts; the branch of `activeSlug` is expanded. */
export function CategoryTree({ products, locale, activeSlug, tree }: { products: Product[]; locale: Locale; activeSlug?: string; tree?: readonly CategoryGroup[] }) {
  const { groups, other, total } = countedCategoryTree(products, tree);
  const label = locale === "en" ? "Product categories" : "产品分类";
  return (
    <aside className="catalog-sidebar">
      <CategoryNavDrawer label={label}>
        <nav className="category-tree" aria-label={label}>
          <Link className={`category-tree-all${!activeSlug ? " active" : ""}`} href="/products" aria-current={!activeSlug ? "page" : undefined}>
            <span>{locale === "en" ? "All products" : "全部产品"}</span><span className="count">{total}</span>
          </Link>
          {groups.map(({ group, count, children }) => {
            const branchActive = activeSlug === group.slug || children.some(({ child }) => child.slug === activeSlug);
            return (
              <details key={group.slug} open={branchActive}>
                <summary>
                  <Link className={activeSlug === group.slug ? "active" : undefined} href={`/products/category/${group.slug}`} aria-current={activeSlug === group.slug ? "page" : undefined}>{nodeName(group, locale)}</Link>
                  <span className="count">{count}</span>
                </summary>
                <ul>
                  {children.map(({ child, count: childCount }) => (
                    <li key={child.slug}>
                      <Link className={activeSlug === child.slug ? "active" : undefined} href={`/products/category/${child.slug}`} aria-current={activeSlug === child.slug ? "page" : undefined}>
                        <span>{nodeName(child, locale)}</span><span className="count">{childCount}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </details>
            );
          })}
          {other > 0 && (
            <Link className={`category-tree-other${activeSlug === otherGroup.slug ? " active" : ""}`} href={`/products/category/${otherGroup.slug}`} aria-current={activeSlug === otherGroup.slug ? "page" : undefined}>
              <span>{nodeName(otherGroup, locale)}</span><span className="count">{other}</span>
            </Link>
          )}
        </nav>
      </CategoryNavDrawer>
    </aside>
  );
}
