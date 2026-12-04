"use client";

import { defaultCategoryTree, nodeName, productChildSlugs, type CategoryGroup } from "@/lib/category-tree";
import type { Locale } from "@/lib/i18n";

type Props = {
  category: string;
  extraCategories?: string[];
  locale: Locale;
  translate: (zh: string, en: string) => string;
  /** Called with the full list of chosen subcategory slugs; the first one is the primary category. */
  onSelect: (childSlugs: string[]) => void;
  tree?: readonly CategoryGroup[];
};

/** Tick one or more subcategories under their parent categories. The first ticked is used as the primary category behind the scenes. */
export function ProductCategoryPicker({ category, extraCategories, locale, translate, onSelect, tree = defaultCategoryTree }: Props) {
  const selected = productChildSlugs({ category, extraCategories }, tree);
  const primary = selected[0];
  const unmapped = Boolean(category.trim()) && !primary;
  const toggle = (slug: string) => onSelect(selected.includes(slug) ? selected.filter((item) => item !== slug) : [...selected, slug]);
  return (
    <div className="category-picker">
      {tree.map((group) => (
        <fieldset className="category-picker-group" key={group.slug}>
          <legend>{nodeName(group, locale)}</legend>
          <div className="category-picker-options">
            {group.children.map((child) => {
              const checked = selected.includes(child.slug);
              return (
                <span className="category-picker-option" key={child.slug}>
                  <label>
                    <input type="checkbox" checked={checked} onChange={() => toggle(child.slug)} />
                    <span>{nodeName(child, locale)}</span>
                  </label>
                </span>
              );
            })}
          </div>
        </fieldset>
      ))}
      {unmapped && <p className="field-hint">{translate(`当前分类“${category}”不在分类树中，会显示在“其他产品”。请重新勾选分类。`, `The current category "${category}" is not in the category tree and appears under Other Products. Tick the categories again.`)}</p>}
      {!category.trim() && <p className="field-hint">{translate("尚未选择分类。可勾选多个子类。", "No category yet. Tick one or more subcategories.")}</p>}
    </div>
  );
}
