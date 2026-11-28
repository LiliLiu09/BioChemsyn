import { NextResponse } from "next/server";
import { adminDenied } from "@/lib/adminAuth";
import { getSiteContent, saveSiteContent } from "@/lib/cms";
import { mergeSiteContent } from "@/lib/content-locale";
import type { SiteContent } from "@/lib/types";
import { contentSaveError } from "../content-errors";

export async function GET() {
  const denied = await adminDenied();
  if (denied) return denied;
  const site = await getSiteContent();
  return NextResponse.json({ site });
}

export async function PUT(request: Request) {
  const denied = await adminDenied();
  if (denied) return denied;
  const currentSite = await getSiteContent();
  const patch = (await request.json()) as Partial<SiteContent>;
  const site = mergeSiteContent(currentSite, patch);
  try { await saveSiteContent(site); } catch (error) { return contentSaveError(error, request); }
  return NextResponse.json({ ok: true, site });
}
