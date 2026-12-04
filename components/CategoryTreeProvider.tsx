"use client";

import { createContext, useContext } from "react";
import { defaultCategoryTree, type CategoryGroup } from "@/lib/category-tree";

const CategoryTreeContext = createContext<readonly CategoryGroup[]>(defaultCategoryTree);

export function CategoryTreeProvider({ tree, children }: { tree: readonly CategoryGroup[]; children: React.ReactNode }) {
  return <CategoryTreeContext.Provider value={tree}>{children}</CategoryTreeContext.Provider>;
}

export const useCategoryTree = () => useContext(CategoryTreeContext);
