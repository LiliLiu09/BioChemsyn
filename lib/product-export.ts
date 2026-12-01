import type { Product } from "./types";
import { productEditText } from "./product-edit-text";

export type ProductExportColumn = { key: keyof Product; label: string };
const richTextFields = new Set<string>(["details", "references", "certificate", "scaleNote"]);

function fieldText(product: Product, key: keyof Product): string {
  const value = product[key];
  const text = value == null ? "" : Array.isArray(value) ? value.join("; ") : String(value);
  return richTextFields.has(key) ? productEditText(text) : text;
}

function csvCell(value: string) {
  // CSV quoting alone does not prevent spreadsheet formula execution.
  const safe = /^[\s\uFEFF]*[=+@-]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function productExportCsv(products: readonly Product[], columns: readonly ProductExportColumn[]) {
  if (!products.length) throw new Error("NO_PRODUCTS_TO_EXPORT");
  if (!columns.length) throw new Error("NO_COLUMNS_TO_EXPORT");
  const rows = [columns.map(column => column.label), ...products.map(product => columns.map(column => fieldText(product, column.key)))];
  // UTF-8 BOM lets Excel detect Chinese and scientific symbols correctly.
  return "\uFEFF" + rows.map(row => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

export async function downloadProductExport(products: readonly Product[], scope: "all" | "filtered", columns: readonly ProductExportColumn[]) {
  const csv = productExportCsv(products, columns);
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  const date = new Date();
  const stamp = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  try {
    link.href = url;
    link.download = `kasons-products-${scope}-${stamp}.csv`;
    document.body.appendChild(link);
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
