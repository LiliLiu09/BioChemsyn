import { NextResponse } from "next/server";
import { adminDenied } from "@/lib/adminAuth";
import { getQuotes, updateQuoteProgress } from "@/lib/cms";
import { parseQuoteProgressUpdates } from "@/lib/quote-input";

export async function GET() {
  const denied = await adminDenied();
  if (denied) return denied;
  const quotes = await getQuotes();
  return NextResponse.json({ quotes });
}

/**
 * Saves status and sales-note changes. Only those two fields are updated, matched
 * by inquiry id; no inquiry is ever created or deleted here, so an out-of-date
 * admin page cannot remove inquiries submitted after it was opened.
 */
export async function PUT(request: Request) {
  const denied = await adminDenied();
  if (denied) return denied;
  const updates = parseQuoteProgressUpdates(await request.json().catch(() => null));
  if (!updates) return NextResponse.json({ message: "Invalid inquiry data." }, { status: 400 });
  await updateQuoteProgress(updates);
  return NextResponse.json({ ok: true, quotes: await getQuotes() });
}
