export const PRODUCT_PAGE_SIZE = 20;

export function productPageNumber(value: unknown): number {
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) return 1;
  const page = Number(value);
  return Number.isSafeInteger(page) ? page : 1;
}

export function productPagePath(path: string, value: unknown) {
  const page = productPageNumber(value);
  return page > 1 ? `${path}?page=${page}` : path;
}

export function paginateProducts<T>(items: readonly T[], value: unknown) {
  const pageCount = Math.max(1, Math.ceil(items.length / PRODUCT_PAGE_SIZE));
  const page = Math.min(productPageNumber(value), pageCount);
  const offset = (page - 1) * PRODUCT_PAGE_SIZE;
  return { page, pageCount, offset, total: items.length, items: items.slice(offset, offset + PRODUCT_PAGE_SIZE) };
}
