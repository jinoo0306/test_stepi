"use client";

import { useEffect, useLayoutEffect, useRef, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import StepiLogo from "@/components/stepi-logo";
import PasswordInput from "@/components/password-input";
import loginBg from "@/public/login-bg.jpg";
import loginTitle from "@/public/login-title.svg";

const EXPIRED_PW = "입력 시간이 초과되어 비밀번호가 변경되지 않았습니다.\n다시 로그인해 주십시오.";
const EXPIRED_ENROLL = "등록 시간이 지났습니다.\n다시 로그인하면 새 QR 이 나오니, 앱에 넣은 예전 항목은 지우고 새로 등록해 주십시오.";

function LoginInner() {
  const router = useRouter();
  const params = useSearchParams();
  // 우리 사이트 안 경로만 허용 (//, /\ 는 다른 사이트로 갈 수 있음. 탭·줄바꿈은 주소 해석 때 지워져 // 가 됨)
  const raw = params.get("next") ?? "";
  const next = /^\/(?![/\\])[^\t\n\r]*$/.test(raw) ? raw : "/prelim";
  // 자동 로그아웃·사용 중지로 왔으면 안내 줄을 까닭으로 바꿔 빨간 글씨로(proxy.ts, session-timer.tsx, lib/api.ts)
  const why = params.get("reason");
  const out = why === "idle" ? "2시간 동안 사용하지 않아 로그아웃 되었습니다.\n다시 로그인해 주세요."
    : why === "max" ? "로그인한 지 8시간이 지나 로그아웃 되었습니다.\n다시 로그인해 주세요."
    : why === "disabled" ? "사용 중지된 계정입니다.\n관리자에게 문의해 주십시오." : undefined;
  const [pw, setPw] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  // 개인 계정 로그인(ACCT-001): 켜져 있으면 아이디 칸, 비밀번호를 바꿔야 하면 바꾸기 단계
  // 설정을 받기 전에는 로그인 단추를 막음(아이디 칸 없이 보내지 않게)
  const [accountLogin, setAccountLogin] = useState<boolean | null>(null);
  const [username, setUsername] = useState("");
  const [pw2, setPw2] = useState("");
  // 비밀번호가 맞은 뒤 남은 단계: 비밀번호 바꾸기, 2차 인증 코드(MFA-001), 첫 등록
  const [step, setStep] = useState<"change_password" | "otp" | "enroll" | null>(null);
  const [enroll, setEnroll] = useState<{ secret: string; qr: string } | null>(null);
  // 비밀번호를 바꾸는 이유(임시 비밀번호 / 90일 경과)와 이 단계가 끝나는 시각(ms)
  const [reason, setReason] = useState<string | null>(null);
  const [deadline, setDeadline] = useState<number | null>(null);
  const [left, setLeft] = useState(0);
  const changing = step === "change_password";
  const coding = step === "otp" || step === "enroll";

  useEffect(() => {
    fetch("/api/login", { cache: "no-store" })
      .then((r) => r.json())
      .then((j: { account_login?: boolean }) => setAccountLogin(!!j.account_login))
      .catch(() => setAccountLogin(false));
  }, []);

  // 비밀번호 바꾸기·OTP 등록 단계의 남은 시간. 다 되면 처음 로그인으로 돌림
  const timed = changing || step === "enroll";

  // 안내 자리는 내용만큼 펼치고, 화면 아래에 여유가 있으면 늘어난 만큼 창 아래 여백을 빼서 창 윗변이 움직이지 않게 함
  const cardRef = useRef<HTMLElement>(null);
  const msgRef = useRef<HTMLDivElement>(null);
  const showMsg = (timed && deadline !== null) || !!err;
  useLayoutEffect(() => {
    const box = msgRef.current;
    const card = cardRef.current;
    const inner = box?.firstElementChild as HTMLElement | null;
    const row = card?.parentElement;
    if (!box || !card || !inner || !row) return;
    const fit = () => {
      const h = inner.offsetHeight;
      const base = card.offsetHeight - box.offsetHeight;
      box.style.height = `${h}px`;
      card.style.marginBottom = `${-Math.min(h, Math.max(0, window.innerHeight - row.offsetTop - base - h))}px`;
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(inner);
    window.addEventListener("resize", fit);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, []);
  useEffect(() => {
    if (!timed || deadline === null) return;
    const tick = () => {
      const s = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setLeft(s);
      // 보내는 중이면 응답을 기다림(마지막 순간에 바뀐 것을 실패로 보이지 않게)
      if (s > 0 || loading) return;
      setErr(changing ? EXPIRED_PW : EXPIRED_ENROLL);
      setStep(null);
      setEnroll(null);
      setDeadline(null);
      setPw("");
      setPw2("");
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [timed, changing, deadline, loading]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (changing && pw !== pw2) {
      setErr("새 비밀번호가 서로 다릅니다.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          changing ? { new_password: pw } : coding ? { code: pw.replace(/\s/g, "") } : accountLogin ? { username, password: pw } : { password: pw },
        ),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        // 단계 표가 끝났으면 처음부터 다시 로그인
        if (j.restart) {
          setStep(null);
          setEnroll(null);
          setPw("");
        }
        setErr(
          j.restart && step === "enroll" ? EXPIRED_ENROLL : (j.error ?? "로그인에 실패하였습니다."),
        );
        setLoading(false);
        return;
      }
      if (changing) window.alert("비밀번호가 변경되었습니다.");
      if (j.step) {
        setStep(j.step);
        setEnroll(j.enroll ?? null);
        setReason(j.reason ?? null);
        setErr(null);
        setLeft(j.seconds ?? 300);
        setDeadline(Date.now() + (j.seconds ?? 300) * 1000);
        setPw("");
        setPw2("");
        setLoading(false);
        return;
      }
      router.replace(next);
    } catch {
      setErr("서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주십시오.");
      setLoading(false);
    }
  };

  return (
    <main className="stepi-login relative flex min-h-screen flex-col overflow-hidden bg-[var(--p-50)]">
      {/* 배경: Unsplash 무료 사진(7FqOISWr5V0)을 로고색 #373282 단계로 다시 칠한 그림. 입력칸 초점은 주황 밑줄 대신 남색 테두리 */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <style>{`
          html:has(.stepi-login) { scrollbar-gutter: auto }
          .stepi-login .input:focus { box-shadow: inset 0 0 0 1px var(--p-700) }
          .stepi-login .input, .stepi-login .btn-primary { font-size: 17px }
        `}</style>
        <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url(${loginBg.src})` }} />
      </div>

      <header className="relative z-10 px-6 sm:px-10 lg:px-16 pt-6 sm:pt-8">
        <StepiLogo size={56} />
      </header>

      <div className="relative z-10 mx-auto flex w-full max-w-[1120px] flex-1 flex-col justify-center gap-10 px-6 pb-12 sm:px-10 lg:flex-row lg:items-center lg:gap-16 xl:gap-24">
        <div className="hidden lg:block">
          {/* 제목은 그림의 윤곽을 딴 글자. 원본과 스크립트는 저장소 밖 stepi 루트 design/로그인제목글자-20261222/ */}
          <h1>
            {/* eslint-disable-next-line @next/next/no-img-element -- 고정 SVG 한 장 */}
            <img src={loginTitle.src} alt="AI 채용지원 시스템" width={loginTitle.width} height={loginTitle.height} className="h-[58px] w-auto xl:h-[67px]" />
          </h1>
          <span aria-hidden className="mt-6 flex gap-[7px]">
            <i className="size-2 rounded-full bg-[var(--s-500)]" />
            <i className="size-2 rounded-full bg-[var(--p-700)]" />
            <i className="size-2 rounded-full bg-[var(--p-700)]" />
          </span>
          {/* 로고의 영문 줄처럼 제목 폭에 맞춰 양끝 정렬 */}
          <p className="mt-[18px] w-0 min-w-full text-[10.5px] font-bold text-[var(--p-600)] [text-align-last:justify] xl:text-[12px] xl:tracking-[0.03em]">
            AI-BASED JOB FIT ANALYSIS AND COMPETENCY ASSESSMENT SYSTEM
          </p>
        </div>

        <section ref={cardRef} className="w-full max-w-[420px] break-keep self-center transition-[margin] duration-200 motion-reduce:transition-none rounded-2xl border border-white/70 bg-white/90 p-8 shadow-[0_24px_60px_-20px_rgba(27,26,64,0.35)] sm:p-10 lg:self-auto">
          <h1 className="mb-1 text-[15px] font-semibold text-[var(--p-500)] lg:hidden">AI 채용지원 시스템</h1>
          <h2 className="text-[26px] font-bold text-[var(--ink)]">로그인</h2>
          <p className={`mt-2 mb-7 whitespace-pre-line text-[16px] leading-[1.7] ${out && !step ? "text-[var(--bad)]" : "text-[var(--ink-muted)]"}`}>
            {changing
              ? `${reason === "expired"
                  ? "비밀번호를 변경한 지 90일이 지났습니다."
                  : "임시 비밀번호로 로그인하셨습니다."}\n비밀번호를 변경한 후 이용하실 수 있습니다.\n9자 이상이고 영문자·숫자·특수문자를 모두 넣어 주십시오.`
              : step === "enroll"
                ? "처음 로그인입니다.\n휴대폰에 Google Authenticator 또는\nMicrosoft Authenticator 앱을 설치하고,\n아래 QR 을 찍거나 키를 넣은 뒤\n앱에 나온 6자리 숫자를 입력해 주십시오."
              : step === "otp"
                ? "휴대폰 OTP 앱에 나온 6자리 숫자를 입력해 주십시오."
              : out ?? (accountLogin
                ? "개인 아이디와 비밀번호를 입력해 주십시오."
                : "인사팀에 공유된 비밀번호를 입력해 주십시오.")}
          </p>

          <form onSubmit={submit} className="space-y-5">
            {enroll && (
              <div className="space-y-3">
                {/* eslint-disable-next-line @next/next/no-img-element -- 서버가 만든 SVG 데이터 주소 */}
                <img src={enroll.qr} alt="OTP 등록 QR" width={168} height={168} className="mx-auto block rounded-lg border border-[var(--line)] bg-white" />
                <div className="text-[15px] text-[var(--ink-muted)]">
                  QR 을 찍을 수 없으면 이 키를 앱에 직접 넣어 주십시오.
                  <div className="mt-1 font-mono text-[16px] text-[var(--ink)] select-all">
                    {enroll.secret.match(/.{1,4}/g)?.join(" ")}
                  </div>
                </div>
                <p className="text-[15px] font-bold text-[var(--ink)]">OTP 앱의 클라우드 백업은 꺼 두고 사용해 주십시오.</p>
              </div>
            )}
            {accountLogin && !step && (
              <label className="block">
                <span className="block text-[15px] text-[var(--ink-muted)] mb-2">아이디</span>
                <input
                  className="input"
                  placeholder="아이디 입력"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoFocus
                  required
                  autoComplete="username"
                  autoCapitalize="none"
                />
              </label>
            )}
            <label className="block">
              <span className="block text-[15px] text-[var(--ink-muted)] mb-2">
                {changing ? "새 비밀번호" : coding ? "인증 코드" : "비밀번호"}
              </span>
              {coding ? (
                <input
                  key={step ?? "current"}
                  type="text"
                  className="input"
                  placeholder="6자리 숫자 입력"
                  value={pw}
                  onChange={(e) => setPw(e.target.value)}
                  onInput={(e) => setPw((e.target as HTMLInputElement).value)}
                  autoFocus
                  required
                  inputMode="numeric"
                  autoComplete="one-time-code"
                />
              ) : (
                <PasswordInput
                  key={step ?? "current"}
                  placeholder="비밀번호 입력"
                  value={pw}
                  onChange={(e) => setPw(e.target.value)}
                  onInput={(e) => setPw((e.target as HTMLInputElement).value)}
                  autoFocus={!accountLogin || !!step}
                  required
                  autoComplete={changing ? "new-password" : "current-password"}
                />
              )}
            </label>
            {changing && (
              <label className="block">
                <span className="block text-[15px] text-[var(--ink-muted)] mb-2">새 비밀번호 확인</span>
                <PasswordInput
                  placeholder="비밀번호 입력"
                  value={pw2}
                  onChange={(e) => setPw2(e.target.value)}
                  required
                  autoComplete="new-password"
                />
              </label>
            )}

            <div ref={msgRef} className="mb-0 h-0 overflow-hidden transition-[height] duration-200 motion-reduce:transition-none">
              <div className={showMsg ? "pb-5" : undefined}>
                {timed && deadline !== null && (
                  <p className="text-[15px] text-[var(--ink-muted)] tabular-nums">
                    남은 시간 {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
                  </p>
                )}
                {err && <p role="alert" className="whitespace-pre-line text-[16px] leading-[1.7] text-[var(--bad)]">{err}</p>}
              </div>
            </div>

            <button
              type="submit"
              className="btn-primary w-full"
              disabled={loading || accountLogin === null}
            >
              {loading ? "확인 중" : changing ? "비밀번호 바꾸기" : coding ? "확인" : "로그인"}
            </button>
          </form>

          <p className="mt-7 border-t border-[var(--line)] pt-5 text-[14px] leading-[1.7] text-[var(--ink-muted)]">
            본 시스템은 채용 의사결정의 보조 지표로 사용되며,
            <br />
            최종 판단은 면접관이 합니다.
            <br />
            본 시스템은 권한이 부여된 사용자만 이용할 수 있습니다.
            <br />
            비밀번호 분실 시 시스템 관리자에게 문의해 주십시오.
          </p>
        </section>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginInner />
    </Suspense>
  );
}
