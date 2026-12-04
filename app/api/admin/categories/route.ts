import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { adminDenied } from "@/lib/adminAuth";
import { getCategoryTree, saveCategoryTree } from "@/lib/cms";
import { validateCategoryTree } from "@/lib/category-tree";
import { contentSaveError } from "../content-errors";

export async function GET() {
  const denied = await adminDenied();
  if (denied) return denied;
  return NextResponse.json({ tree: await getCategoryTree() });
}

export async function PUT(request: Request) {
  const denied = await adminDenied();
  if (denied) return denied;
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid JSON." }, { status: 400 }); }
  const checked = validateCategoryTree((body as { tree?: unknown } | null)?.tree);
  if (!checked.ok) return NextResponse.json({ code: "INVALID_CATEGORY_TREE", error: checked.error }, { status: 400 });
  try { await saveCategoryTree(checked.tree); } catch (error) { return contentSaveError(error, request); }
  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true, tree: checked.tree });
}
