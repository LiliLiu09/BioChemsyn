import type { Product } from "./types";

export const MAX_PRODUCT_PRIORITY = 2147483647;

export function normalizeProductPriority(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "number" && typeof value !== "string") return null;
  const number = Number(value);
  return Number.isInteger(number) && number > 0 && number <= MAX_PRODUCT_PRIORITY ? number : null;
}

export function compareProductPriority(a: Pick<Product, "priority">, b: Pick<Product, "priority">, direction: "asc" | "desc" = "asc") {
  const left = normalizeProductPriority(a.priority);
  const right = normalizeProductPriority(b.priority);
  if (left === null) return right === null ? 0 : 1;
  if (right === null) return -1;
  return (left - right) * (direction === "asc" ? 1 : -1);
}

export function sortProductsByPriority<T extends Pick<Product, "priority">>(products: readonly T[]): T[] {
  return [...products].sort(compareProductPriority);
}
