import type { QuoteCustomer, QuoteRequest } from "./types";

export const quoteLimits = {
  name: 100,
  company: 200,
  phone: 50,
  email: 254,
  region: 100,
  remark: 2000,
  lines: 100,
  quantity: 100_000,
  productId: 100,
  salesNote: 5000,
  progressUpdates: 5000
} as const;

export const quoteStatuses: QuoteRequest["status"][] = ["待处理", "已报价", "已关闭", "已处理"];

export function cleanText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

export function isEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

/** Whole number from 1 to the limit. Anything unusable (NaN, text, decimals, negatives) becomes a safe value. */
export function normalizeQuantity(value: unknown) {
  const number = Math.floor(Number(value));
  if (!Number.isFinite(number) || number < 1) return 1;
  return Math.min(number, quoteLimits.quantity);
}

/** Product ids and quantities from the request body; unusable entries are dropped and the list is capped. */
export function normalizeIncomingLines(value: unknown): Array<{ id: string; qty: number }> {
  if (!Array.isArray(value)) return [];
  const lines: Array<{ id: string; qty: number }> = [];
  for (const entry of value.slice(0, quoteLimits.lines)) {
    const id = cleanText((entry as { id?: unknown } | null)?.id);
    if (!id || id.length > quoteLimits.productId) continue;
    lines.push({ id, qty: normalizeQuantity((entry as { qty?: unknown }).qty) });
  }
  return lines;
}

/** Validates the customer block. `t` picks the Chinese or English message. */
export function validateQuoteCustomer(input: Partial<Record<keyof QuoteCustomer, unknown>> | null | undefined, t: (zh: string, en: string) => string) {
  const customer: QuoteCustomer = {
    name: cleanText(input?.name),
    company: cleanText(input?.company),
    phone: cleanText(input?.phone),
    email: cleanText(input?.email),
    region: cleanText(input?.region),
    remark: cleanText(input?.remark)
  };
  const errors: Record<string, string> = {};
  if (!customer.name) errors.name = t("请填写联系人姓名", "Enter a contact name");
  else if (customer.name.length > quoteLimits.name) errors.name = t("姓名过长", "The name is too long");
  if (!customer.company) errors.company = t("请填写公司名称", "Enter a company name");
  else if (customer.company.length > quoteLimits.company) errors.company = t("公司名称过长", "The company name is too long");
  if (!customer.phone) errors.phone = t("请填写联系电话", "Enter a phone number");
  else if (customer.phone.length > quoteLimits.phone) errors.phone = t("电话号码过长", "The phone number is too long");
  if (!customer.email || !isEmail(customer.email) || customer.email.length > quoteLimits.email) errors.email = t("请填写有效邮箱", "Enter a valid email address");
  if (customer.region.length > quoteLimits.region) errors.form = t("地区内容过长", "The region is too long");
  if (customer.remark.length > quoteLimits.remark) errors.form = t(`备注最多 ${quoteLimits.remark} 个字符`, `The remark can be at most ${quoteLimits.remark} characters`);
  return { customer, errors };
}

/** Status and note changes sent by the admin page. Returns null when the body is not usable. */
export function parseQuoteProgressUpdates(body: unknown): Array<Pick<QuoteRequest, "id" | "status" | "salesNote">> | null {
  const quotes = (body as { quotes?: unknown } | null)?.quotes;
  if (!Array.isArray(quotes) || quotes.length > quoteLimits.progressUpdates) return null;
  const updates: Array<Pick<QuoteRequest, "id" | "status" | "salesNote">> = [];
  for (const entry of quotes) {
    const item = entry as { id?: unknown; status?: unknown; salesNote?: unknown } | null;
    const id = cleanText(item?.id);
    const salesNote = typeof item?.salesNote === "string" ? item.salesNote : "";
    if (!id || !quoteStatuses.includes(item?.status as QuoteRequest["status"]) || salesNote.length > quoteLimits.salesNote) return null;
    updates.push({ id, status: item!.status as QuoteRequest["status"], salesNote });
  }
  return updates;
}

/** Unique, time-ordered inquiry number. The random suffix avoids collisions when two arrive in the same millisecond. */
export function newQuoteId(now = Date.now(), random = Math.random) {
  return `Q${now}${Math.floor(random() * 1000).toString().padStart(3, "0")}`;
}
