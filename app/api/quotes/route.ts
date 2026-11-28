import { NextResponse } from "next/server";
import { addQuote, getProducts } from "@/lib/cms";
import { sendQuoteNotification } from "@/lib/email";
import type { QuoteLine, QuoteRequest } from "@/lib/types";
import { translate } from "@/lib/i18n";
import { newQuoteId, normalizeIncomingLines, validateQuoteCustomer } from "@/lib/quote-input";
import { clientAddress, rateLimit } from "@/lib/rate-limit";

const submissionsPerWindow = 5;
const submissionWindowMs = 10 * 60 * 1000;

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { customer?: Record<string, unknown>; lines?: unknown; locale?: string } | null;
  const locale = body?.locale === "en" ? "en" : "zh";
  const t = (zh: string, en: string) => translate(locale, zh, en);

  if (!body || typeof body !== "object") {
    return NextResponse.json({ errors: { form: t("提交内容无效，请刷新页面后重试", "The request was not valid. Refresh the page and try again.") } }, { status: 400 });
  }

  const limited = rateLimit(`quote:${clientAddress(request)}`, submissionsPerWindow, submissionWindowMs);
  if (!limited.ok) {
    return NextResponse.json(
      { errors: { form: t("提交过于频繁，请稍后再试，或直接通过电话或邮件联系我们。", "Too many requests. Please try again later, or contact us by phone or email.") } },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSeconds) } }
    );
  }

  const { customer, errors } = validateQuoteCustomer(body.customer, t);
  const incomingLines = normalizeIncomingLines(body.lines);
  if (incomingLines.length === 0) errors.lines = t("请先添加需要询价的产品", "Add products before requesting a quotation");

  if (Object.keys(errors).length > 0) {
    return NextResponse.json({ errors }, { status: 400 });
  }

  const products = await getProducts();
  const lines: QuoteLine[] = incomingLines
    .map((line) => {
      const product = products.find((item) => item.id === line.id);
      if (!product) return null;
      return {
        productId: product.id,
        sku: product.sku,
        nameCn: product.nameCn,
        nameEn: product.nameEn,
        cas: product.cas,
        packageSize: product.packageSize,
        qty: line.qty
      };
    })
    .filter((line): line is QuoteLine => Boolean(line));

  if (lines.length === 0) {
    return NextResponse.json({ errors: { lines: t("询价产品不存在或已被删除", "These products are no longer available. Please update your inquiry cart.") } }, { status: 400 });
  }

  const quote: QuoteRequest = {
    id: newQuoteId(),
    status: "待处理",
    createdAt: new Date().toISOString(),
    customer,
    lines,
    salesNote: ""
  };

  // Only this inquiry is written; existing inquiries are never rewritten or deleted.
  await addQuote(quote);

  // The inquiry is already saved. A mail provider problem must not turn into an
  // error for the customer (who would then submit the same inquiry again).
  const email = await sendQuoteNotification(quote).catch((error: unknown) => ({
    ok: false as const,
    error: error instanceof Error ? error.message : "Email notification failed"
  }));
  if (!email.ok) console.error(`Quote ${quote.id} saved, but the notification email failed: ${email.error}`);

  // Return only what the form needs; provider error text stays in the server log.
  return NextResponse.json({ ok: true, quote: { id: quote.id } });
}
