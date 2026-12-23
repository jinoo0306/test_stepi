import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, SESSION_TIME_COOKIE, readSession, reviewerMayOpen, secureCookie, verifySession, writeSession } from "./lib/auth";

const PUBLIC_PATHS = ["/login", "/api/login", "/api/logout"];

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const token = req.cookies.get(SESSION_COOKIE)?.value ?? "";
  const secret = process.env.SESSION_SECRET ?? "";
  if (PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(p + "/"))) {
    // 로그인된 채 로그인 화면을 열면 가려던 화면으로 보냄. 우리 사이트 안 화면만. 까닭(reason)을 달고 온 것은 로그아웃이 덜 된 것이라 그대로 둠
    if (pathname === "/login" && !req.nextUrl.searchParams.has("reason") && (await verifySession(token, secret))) {
      const next = req.nextUrl.searchParams.get("next") || "/prelim";
      const to = URL.canParse(next, req.nextUrl) ? new URL(next, req.nextUrl) : null;
      const ok = to && to.origin === req.nextUrl.origin && !/^\/(login|api)(\/|$)/.test(to.pathname);
      return NextResponse.redirect(ok ? to : new URL("/prelim", req.nextUrl));
    }
    return NextResponse.next();
  }
  const s = await readSession(token, secret);
  if (!s || s.exp * 1000 < Date.now()) {
    const reason = s ? (s.exp >= s.abs ? "max" : "idle") : null;
    // 바꾸는 /api/ 요청을 로그인 화면으로 넘기면 브라우저가 POST /login 으로 따라가 405 가 됨. 401 과 까닭으로 돌려줌
    if (pathname.startsWith("/api/") && req.method !== "GET")
      return NextResponse.json({ detail: "로그인이 필요합니다. 다시 로그인해 주십시오.", reason }, { status: 401 });
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    // 돌아갈 화면은 ? 뒤까지 담음. /api/ 는 화면이 아니라 next 없이 기본 화면으로 보냄
    url.search = "";
    if (!pathname.startsWith("/api/")) url.searchParams.set("next", pathname + req.nextUrl.search);
    if (reason) url.searchParams.set("reason", reason);
    return NextResponse.redirect(url);
  }
  if (s.reviewer && !reviewerMayOpen(pathname)) {
    if (pathname.startsWith("/api/")) return NextResponse.json({ detail: "이 계정으로는 볼 수 없는 화면입니다.", code: "reviewer_forbidden" }, { status: 403 });
    // 로그인 뒤 기본 화면(/prelim)으로 온 것은 알리지 않음
    return NextResponse.redirect(new URL(pathname === "/" || pathname === "/prelim" ? "/jobs" : "/jobs?denied=1", req.nextUrl));
  }
  const res = NextResponse.next();
  // 활동이면 무활동 시간을 다시 셈: 주소창·새로고침으로 연 화면, 화면이 알린 조작(x-user-activity), /api/ 의 바꾸는 요청(일괄 PDF 등).
  // 화면 안 이동·자동 새로고침(router.refresh)·미리 받기·토큰 갱신은 세지 않음(화면 이동은 session-timer 가 알림)
  const action = req.method !== "GET" && pathname.startsWith("/api/") && pathname !== "/api/api-token";
  // http 로 도는 곳(기관 내부망)은 브라우저가 sec-fetch 머리글을 보내지 않아 Accept 로 화면 요청을 알아봄(인쇄용 iframe 도 셈)
  const dest = req.headers.get("sec-fetch-dest");
  const page = dest === "document" || (dest === null && req.method === "GET" && (req.headers.get("accept") ?? "").includes("text/html"));
  // 무활동 마감이 없는 세션(일괄 PDF 변환기)은 무활동 마감이 있는 것으로 바꿔 쓰지 않음
  if (action || page || req.headers.get("x-user-activity") === "1") {
    if (s.exp < s.abs) await writeSession(res, secret, s.abs, s.account, s.reviewer);
    // 최대 마감에 닿은 세션도 화면이 남은 시간을 바로 세도록 쓴 시각만 새로 씀
    else res.cookies.set(SESSION_TIME_COOKIE, `${s.exp}.${s.abs}.${Math.floor(Date.now() / 1000)}`, { sameSite: "lax", secure: secureCookie(), path: "/" });
  }
  return res;
}

export const config = {
  // 확장자로 거르지 않음: /jobs/<id>/applicants/x.png 처럼 화면 주소 끝에 확장자를 붙여 로그인을 건너뛸 수 있었음
  // public/ 의 그림은 import 로 쓰여 /_next/ 아래로 나감
  matcher: ["/((?!_next/|favicon.ico).*)"],
};
