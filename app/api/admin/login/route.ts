import { NextResponse } from "next/server";
import { adminCookieName, adminSessionMaxAge, authenticateAdmin, createAdminSession } from "@/lib/adminAuth";
import { clientAddress, rateLimit } from "@/lib/rate-limit";

const attemptsPerAddress = 10;
// Higher per-account limit: it slows down guessing spread over many addresses, while a
// stranger still cannot easily lock the real administrator out of their own account.
const attemptsPerAccount = 30;
const attemptWindowMs = 15 * 60 * 1000;

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { email?: unknown; password?: unknown } | null;
  const email = typeof body?.email === "string" ? body.email.slice(0, 254) : "";
  const password = typeof body?.password === "string" ? body.password.slice(0, 1024) : "";
  if (!body || !email || !password) {
    return NextResponse.json({ message: "请输入账号和密码" }, { status: 400 });
  }

  // Slow down password guessing: limit by visitor address and, separately, by account.
  const byAddress = rateLimit(`login-ip:${clientAddress(request)}`, attemptsPerAddress, attemptWindowMs);
  const byAccount = rateLimit(`login-account:${email.trim().toLowerCase()}`, attemptsPerAccount, attemptWindowMs);
  const blocked = !byAddress.ok ? byAddress : !byAccount.ok ? byAccount : null;
  if (blocked) {
    return NextResponse.json(
      { message: "尝试次数过多，请稍后再试" },
      { status: 429, headers: { "Retry-After": String(blocked.retryAfterSeconds) } }
    );
  }

  const forwardedProtocol = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const secureCookie = forwardedProtocol ? forwardedProtocol === "https" : new URL(request.url).protocol === "https:";

  try {
    const user = await authenticateAdmin(email, password);
    if (!user) {
      return NextResponse.json({ message: "账号或密码错误" }, { status: 401 });
    }

    const token = await createAdminSession(user.id);
    const response = NextResponse.json({ ok: true });
    response.cookies.set(adminCookieName, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: secureCookie,
      path: "/",
      maxAge: adminSessionMaxAge
    });

    return response;
  } catch {
    return NextResponse.json({ message: "登录服务暂时不可用，请检查数据库配置" }, { status: 503 });
  }
}
