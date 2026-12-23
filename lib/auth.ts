import type { NextResponse } from "next/server";

const encoder = new TextEncoder();

async function getKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

function toBase64Url(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(s: string): ArrayBuffer {
  const pad = s.length % 4 === 0 ? "" : "=".repeat(4 - (s.length % 4));
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + pad;
  const bin = atob(b64);
  const buf = new ArrayBuffer(bin.length);
  const view = new Uint8Array(buf);
  for (let i = 0; i < bin.length; i++) view[i] = bin.charCodeAt(i);
  return buf;
}

// 세션 쿠키: <무활동 마감>-<최대 마감>.<sig> 또는 <무활동 마감>-<최대 마감>:<아이디>[~r].<sig> (초, 아이디 글자는 백엔드 USERNAME_RE, ~r 은 리뷰어 ACCT-002)
const SESSION_RE = /^(\d+)-(\d+)(?::([a-z0-9._-]{3,32})(~r)?)?\.([A-Za-z0-9_-]+)$/;

export const SESSION_COOKIE = "polaris_session";
/** 화면이 남은 시간을 세는 쿠키 <무활동 마감>.<최대 마감>.<쓴 시각>. 비밀이 아니라 JS 가 읽음 */
export const SESSION_TIME_COOKIE = "polaris_session_t";
export const SESSION_IDLE_SECONDS = 2 * 60 * 60;
export const SESSION_MAX_SECONDS = 8 * 60 * 60;

// https 가 없는 기관 내부망 대비. 기본은 켜짐
export const secureCookie = () => process.env.NODE_ENV === "production" && process.env.SESSION_COOKIE_SECURE !== "false";

export async function signSession(exp: number, abs: number, secret: string, account?: string | null, reviewer = false): Promise<string> {
  const key = await getKey(secret);
  const payload = `${exp}-${abs}${account ? `:${account}${reviewer ? "~r" : ""}` : ""}`;
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  return `${payload}.${toBase64Url(sig)}`;
}

/** 서명이 맞는 세션의 마감과 아이디. 마감이 지났어도 돌려줌(로그아웃 까닭을 알리려고) */
export async function readSession(
  token: string,
  secret: string,
): Promise<{ exp: number; abs: number; account: string | null; reviewer: boolean } | null> {
  const m = SESSION_RE.exec(token ?? "");
  if (!m || !secret) return null;
  // 개인 계정 로그인을 켜면 아이디 없는 공유 세션은 받지 않음(ACCT-001)
  if (process.env.ACCOUNT_LOGIN === "1" && !m[3]) return null;
  try {
    const ok = await crypto.subtle.verify("HMAC", await getKey(secret), fromBase64Url(m[5]), encoder.encode(token.slice(0, token.lastIndexOf("."))));
    return ok ? { exp: Number(m[1]), abs: Number(m[2]), account: m[3] ?? null, reviewer: !!m[4] } : null;
  } catch {
    return null;
  }
}

export async function verifySession(token: string, secret: string): Promise<boolean> {
  const s = await readSession(token, secret);
  return !!s && s.exp * 1000 >= Date.now();
}

/** 세션을 새로 씀(로그인, 활동). 무활동 마감은 지금부터 SESSION_IDLE_SECONDS 뒤이고 최대 마감을 넘지 않음. maxAge 가 없어 브라우저를 닫으면 사라짐 */
export async function writeSession(res: NextResponse, secret: string, abs: number, account?: string | null, reviewer = false): Promise<void> {
  const now = Math.floor(Date.now() / 1000);
  const exp = Math.min(now + SESSION_IDLE_SECONDS, abs);
  const opts = { sameSite: "lax", secure: secureCookie(), path: "/" } as const;
  res.cookies.set(SESSION_COOKIE, await signSession(exp, abs, secret, account, reviewer), { ...opts, httpOnly: true });
  res.cookies.set(SESSION_TIME_COOKIE, `${exp}.${abs}.${now}`, opts);
}

/** 검증을 마친 세션의 무활동 마감(초). API 토큰이 세션보다 오래 살지 않게 씀 */
export const sessionExp = (token: string): number => Number(SESSION_RE.exec(token)?.[1]) || 0;

/** 검증을 마친 세션의 아이디. 공유 비밀번호 세션이면 null */
export const sessionAccount = (token: string): string | null => SESSION_RE.exec(token)?.[3] ?? null;
/** 검증을 마친 세션이 리뷰어인지(ACCT-002). 서버도 계정으로 거르므로 화면을 줄이는 데만 씀 */
export const sessionReviewer = (token: string): boolean => SESSION_RE.exec(token)?.[4] === "~r";

// 리뷰어가 여는 화면·경로(ACCT-002). 나머지 화면은 /jobs 로 보내고 /api/ 는 403
const REVIEWER_PATHS = [/^\/jobs$/, /^\/jobs\/(?!new$)[^/]+$/, /^\/jobs\/[^/]+\/applicants\/[^/]+$/, /^\/settings$/, /^\/api\/(api-token|login|logout)$/];
export const reviewerMayOpen = (pathname: string): boolean => REVIEWER_PATHS.some((re) => re.test(pathname));

/**
 * 백엔드 app/api_auth.py 가 검증하는 토큰. 키는 서버 전용 API_AUTH_SECRET (로그인 키와 별개).
 * 형식: v1.<base64url(JSON)>.<base64url(HMAC-SHA256("v1.<body>"))>
 */
export async function signApiToken(claims: Record<string, unknown>, secret: string): Promise<string> {
  const body = toBase64Url(encoder.encode(JSON.stringify(claims)).buffer as ArrayBuffer);
  const sig = await crypto.subtle.sign("HMAC", await getKey(secret), encoder.encode(`v1.${body}`));
  return `v1.${body}.${toBase64Url(sig)}`;
}
