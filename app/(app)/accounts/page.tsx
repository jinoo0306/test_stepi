"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, Trash2, Users, X } from "lucide-react";
import { api, apiFetch, failText, type JobSummary } from "@/lib/api";
import PageHeader from "@/components/page-header";
import PasswordInput from "@/components/password-input";
import { Bar, SkeletonTable } from "@/components/page-skeleton";
import { nameOf } from "../jobs/job-list";

type Account = {
  username: string;
  status: string;
  must_change: boolean;
  password_changed_at: string;
  created_by: string;
  otp?: boolean;
  role?: "admin" | "reviewer";
  jobs?: string[];
  // 기한이 있는 지정만(CHG-006). expired 는 서버가 한국 시각으로 셈
  job_until?: Record<string, { date: string; expired: boolean }>;
};


const day = (iso: string) =>
  new Date(iso).toLocaleDateString("ko-KR", { year: "numeric", month: "2-digit", day: "2-digit" });

// 비밀번호 바꾼 날과 같은 꼴(2026. 01. 05.)
const ymd = (d: string) => `${d.replaceAll("-", ". ")}.`;

const ITEM = "flex w-full items-center gap-2 px-3.5 py-2 text-[14px] hover:bg-[var(--bg-2)] disabled:opacity-50";

/** 관리자 개인 계정 목록과 만들기·비밀번호 초기화·사용 중지·다시 쓰기(ACCT-001). 바꾼 것은 권한 설정 기록에 남음 */
export default function AccountsPage() {
  const [list, setList] = useState<Account[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"admin" | "reviewer">("admin");
  // 리뷰어에게 지정할 분석 건 목록(ACCT-002). 삭제된 건은 목록에 없음
  const [jobs, setJobs] = useState<JobSummary[]>([]);
  const [pick, setPick] = useState<Record<string, string>>({});
  const [until, setUntil] = useState<Record<string, string>>({});
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });
  // 목록 200건 밖이거나 삭제된 분석은 확인 창과 title 에 번호로 보임
  const jobLabel = (id: string) => {
    const j = jobs.find((x) => x.job_id === id);
    return j ? nameOf(j) : id;
  };
  const [resetFor, setResetFor] = useState<string | null>(null);
  const [resetPw, setResetPw] = useState("");
  // 자기 OTP 초기화·사용 중지·삭제는 못함(백엔드도 거절)
  const [me, setMe] = useState<string | null>(null);
  // 줄 끝 "관리" 목록은 한 번에 한 줄만 열림
  const [menu, setMenu] = useState<string | null>(null);
  const [roleView, setRoleView] = useState<"admin" | "reviewer" | null>(null);
  const roleOf = (a: Account) => (a.role === "reviewer" ? "reviewer" : "admin");
  const menuBox = useRef<HTMLDivElement>(null);
  const closeMenu = (focusBack: boolean) => {
    const b = menuBox.current?.querySelector<HTMLButtonElement>("[aria-haspopup]");
    setMenu(null);
    if (focusBack) b?.focus();
  };

  useEffect(() => {
    if (!menu) return;
    menuBox.current?.querySelector<HTMLButtonElement>("[role=menuitem]:not(:disabled)")?.focus();
    const out = (e: MouseEvent) => {
      if (menuBox.current?.contains(e.target as Node)) return;
      const b = menuBox.current?.querySelector<HTMLButtonElement>("[aria-haspopup]");
      setMenu(null);
      // 바깥의 다른 입력칸을 누른 것이 아니면 초점을 관리 단추로 돌림
      if (!(e.target as Element).closest("button,a,input,select,textarea,label")) requestAnimationFrame(() => b?.focus());
    };
    document.addEventListener("mousedown", out);
    return () => document.removeEventListener("mousedown", out);
  }, [menu]);

  const menuKeys = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") return closeMenu(true);
    const items = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("[role=menuitem]:not(:disabled)")];
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    const next = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: items.length - 1 }[e.key];
    if (next === undefined || !items.length) return;
    e.preventDefault();
    items[(next + items.length) % items.length].focus();
  };

  const load = useCallback(async () => {
    const r = await apiFetch("/accounts").catch(() => null);
    if (r?.ok) return setList((await r.json()) as Account[]);
    const d = r && (await r.json().catch(() => ({}))).detail;
    setErr(typeof d === "string" ? d : r ? "목록을 불러오지 못하였습니다." : "서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주십시오.");
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 첫 조회
    load();
    // 못 불러오면 지정한 분석이 모두 "목록에 없는 분석"으로 보여 까닭을 알림
    api.listJobs({ limit: 200 }).then((l) => setJobs(l.items), (e) => setErr(failText(e, "분석 목록을 불러오지 못하였습니다.")));
    fetch("/api/login", { cache: "no-store" })
      .then((r) => r.json())
      .then((j: { account?: string | null }) => setMe(j.account ?? null))
      .catch(() => {});
  }, [load]);

  /** 성공하면 true. 실패하면 응답 detail 을 그대로 보임 */
  const send = async (path: string, body?: object, method = "POST") => {
    setBusy(true);
    setErr(null);
    try {
      const r = await apiFetch(path, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (!r.ok) {
        const d = (await r.json().catch(() => ({}))).detail;
        setErr(typeof d === "string" ? d : "요청을 처리하지 못하였습니다.");
        return false;
      }
      await load();
      return true;
    } catch {
      setErr("서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주십시오.");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (await send("/accounts", { username, password, role })) {
      setUsername("");
      setPassword("");
      setRole("admin");
      setRoleView(null); // 다른 역할만 보고 있어도 방금 만든 계정이 보이게
    }
  };

  const reset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (resetFor && (await send(`/accounts/${encodeURIComponent(resetFor)}/reset-password`, { password: resetPw }))) {
      setResetFor(null);
      setResetPw("");
    }
  };

  return (
    <div className="px-6 lg:px-10 py-9 max-w-[1100px] mx-auto">
      <PageHeader
        eyebrow="환경 설정"
        icon={Users}
        title="계정 관리"
        description="관리자·리뷰어 개인 계정을 만들고, 리뷰어가 볼 분석 건을 지정하고, 비밀번호와 OTP 를 초기화하고, 사용 중지하거나 삭제합니다. 삭제한 계정은 복구할 수 없고 같은 아이디로 다시 만들 수 없습니다. 바꾼 내용은 권한 설정 기록에 남습니다."
      />

      <section className="mt-8 panel">
        <div className="flex items-center gap-2.5 pb-3.5 mb-4 border-b border-[var(--line)]">
          <span className="mark" />
          <h2 className="text-[20px] font-bold tracking-[-0.01em] text-[var(--ink)]">계정 만들기</h2>
        </div>
        <form onSubmit={create} className="flex flex-wrap items-end gap-3">
          <label className="block flex-1 min-w-[12rem]">
            <span className="block text-[13px] text-[var(--ink-muted)] mb-2">아이디</span>
            <input className="input" placeholder="아이디 입력" value={username} onChange={(e) => setUsername(e.target.value)} required autoComplete="off" autoCapitalize="none" />
          </label>
          <label className="block flex-1 min-w-[12rem]">
            <span className="block text-[13px] text-[var(--ink-muted)] mb-2">처음 비밀번호</span>
            <PasswordInput placeholder="비밀번호 입력" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="new-password" />
          </label>
          <label className="block w-[8.5rem]">
            <span className="block text-[13px] text-[var(--ink-muted)] mb-2">역할</span>
            <select className="input h-[calc(3.16rem+2px)]" value={role} onChange={(e) => setRole(e.target.value as "admin" | "reviewer")}>
              <option value="admin">관리자</option>
              <option value="reviewer">리뷰어</option>
            </select>
          </label>
          <button type="submit" className="btn-primary h-[calc(3.16rem+2px)]" disabled={busy}>만들기</button>
        </form>
        <p className="mt-3 text-[13px] text-[var(--ink-muted)]">
          비밀번호는 9자 이상이고 영문자·숫자·특수문자를 모두 넣어야 합니다. 처음 로그인할 때 본인이 새 비밀번호로 바꿉니다.
          리뷰어는 지정받은 지원자 분석 결과만 보고 피드백을 남깁니다.
        </p>
      </section>

      {err && <p className="mt-6 text-[14px] text-[var(--bad)]">{err}</p>}

      <section className="mt-6">
        {list === null ? (
          !err && (
            <>
              <Bar className="mb-4 h-[38px] w-60" />
              <SkeletonTable rows={3} />
            </>
          )
        ) : (
          <>
          <div className="mb-4">
            <div className="inline-flex rounded-lg border border-[var(--line-strong)] overflow-hidden" role="group" aria-label="역할">
              {([null, "admin", "reviewer"] as const).map((k) => (
                <button
                  key={k ?? "all"}
                  type="button"
                  aria-pressed={roleView === k}
                  onClick={() => { setRoleView(k); setMenu(null); }}
                  className={`px-3.5 h-9 text-[14px] border-l border-[var(--line)] first:border-l-0 transition ${roleView === k ? "bg-[var(--ink)] text-white font-semibold" : "bg-[var(--paper)] text-[var(--ink-2)] hover:bg-[var(--bg-2)]"}`}
                >
                  {k === null ? "전체" : k === "reviewer" ? "리뷰어" : "관리자"} <span className="tabular-nums">{k === null ? list.length : list.filter((a) => roleOf(a) === k).length}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="bg-[var(--paper)] border border-[var(--line-strong)] rounded-xl">
            <div className="grid grid-cols-[minmax(0,1fr)_3.5rem_minmax(0,1fr)_7.25rem_minmax(0,.8fr)_6rem] gap-4 px-4 py-3 rounded-t-xl bg-[var(--bg-2)] border-b border-[var(--line-strong)] text-[13.5px] font-semibold tracking-wide text-[var(--ink-muted)]">
              <div>아이디</div>
              <div>역할</div>
              <div>상태</div>
              <div>비밀번호 바꾼 날</div>
              <div>만든 사람</div>
              <div className="text-right">관리</div>
            </div>
            {roleView !== null && !list.some((a) => roleOf(a) === roleView) && (
              <div className="py-10 px-4 text-center text-[14.5px] text-[var(--ink-muted)]">조건에 맞는 계정이 없습니다.</div>
            )}
            {/* 로그인한 계정을 맨 위로, 사용 중지 계정은 맨 아래로 */}
            {list.filter((a) => roleView === null || roleOf(a) === roleView).sort((a, b) => Number(b.username === me) - Number(a.username === me) || Number(a.status !== "active") - Number(b.status !== "active")).map((a) => (
              <div key={a.username} className="px-4 py-3.5 border-b border-[var(--line)] last:border-b-0">
                <div className="grid grid-cols-[minmax(0,1fr)_3.5rem_minmax(0,1fr)_7.25rem_minmax(0,.8fr)_6rem] items-center gap-4">
                  <div className="text-[15px] font-medium text-[var(--ink)] truncate" title={a.username}>{a.username}</div>
                  <div className="text-[14px] text-[var(--ink-muted)]">{a.role === "reviewer" ? "리뷰어" : "관리자"}</div>
                  <div className="text-[14px] text-[var(--ink-muted)]">
                    {a.status === "active" ? "사용 중" : "사용 중지"}
                    {a.must_change && a.status === "active" ? " · 바꾸기 전" : ""}
                  </div>
                  <div className="text-[13.5px] tabular-nums text-[var(--ink-muted)]">{day(a.password_changed_at)}</div>
                  <div className="text-[13.5px] text-[var(--ink-muted)] truncate">{a.created_by}</div>
                  <div
                    ref={menu === a.username ? menuBox : undefined}
                    className="relative flex justify-end"
                    onKeyDown={menuKeys}
                    onBlur={(e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setMenu(null); }}
                  >
                    <button
                      type="button"
                      aria-haspopup="menu"
                      aria-expanded={menu === a.username}
                      onClick={() => setMenu(menu === a.username ? null : a.username)}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[2px] border border-[var(--line-strong)] bg-[var(--paper)] px-2.5 py-1.5 text-[13.5px] text-[var(--ink)] hover:border-[var(--primary)] aria-expanded:border-[var(--primary)]"
                    >
                      관리
                      <ChevronDown size={14} strokeWidth={1.7} aria-hidden="true" />
                    </button>
                    {menu === a.username && (
                      <div role="menu" aria-label={`${a.username} 관리`} className="absolute right-0 top-[calc(100%+4px)] z-20 min-w-[170px] py-1 bg-[var(--paper)] border border-[var(--line-strong)] rounded-[2px] shadow-[0_6px_16px_rgba(0,0,0,0.14)] text-left">
                        <button role="menuitem" type="button" className={`${ITEM} text-[var(--ink)]`} disabled={busy} onClick={() => { closeMenu(true); setResetFor(resetFor === a.username ? null : a.username); setResetPw(""); }}>
                          비밀번호 초기화
                        </button>
                        {a.otp && a.username !== me && (
                          <button
                            role="menuitem"
                            type="button"
                            className={`${ITEM} text-[var(--ink)]`}
                            disabled={busy}
                            onClick={() => {
                              closeMenu(true);
                              if (window.confirm(`${a.username} 의 OTP 를 초기화합니다. 다음 로그인 때 다시 등록합니다.`))
                                send(`/accounts/${encodeURIComponent(a.username)}/reset-otp`);
                            }}
                          >
                            OTP 초기화
                          </button>
                        )}
                        {/* 자기 계정은 사용 중지·삭제하지 못함(백엔드도 거절) */}
                        {a.username !== me && (
                          <>
                            <button
                              role="menuitem"
                              type="button"
                              className={`${ITEM} text-[var(--ink)]`}
                              disabled={busy}
                              onClick={() => {
                                closeMenu(true);
                                // 누르면 줄이 위아래로 옮겨 가므로 같은 자리를 다시 눌러 다른 계정이 바뀌지 않게 확인
                                if (window.confirm(a.status === "active"
                                  ? `${a.username} 계정을 사용 중지합니다. 바로 로그아웃되고 다시 로그인할 수 없습니다.`
                                  : `${a.username} 계정을 다시 쓰게 합니다.`))
                                  send(`/accounts/${encodeURIComponent(a.username)}/${a.status === "active" ? "disable" : "enable"}`);
                              }}
                            >
                              {a.status === "active" ? "사용 중지" : "다시 쓰기"}
                            </button>
                            <div role="separator" className="my-1 h-px bg-[var(--line)]" />
                            <button
                              role="menuitem"
                              type="button"
                              className={`${ITEM} text-[var(--bad)]`}
                              disabled={busy}
                              onClick={() => {
                                closeMenu(true);
                                if (window.confirm(`${a.username} 계정을 삭제합니다. 바로 로그아웃되고 목록에서 사라집니다. 복구할 수 없고 같은 아이디로 다시 만들 수 없습니다.`))
                                  send(`/accounts/${encodeURIComponent(a.username)}/delete`);
                              }}
                            >
                              <Trash2 size={14} strokeWidth={1.7} aria-hidden="true" />
                              삭제
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                {a.role === "reviewer" && a.status === "active" && (
                  <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[13.5px]">
                    <span className="w-[5.5rem] flex-none text-[var(--ink-muted)]">지정한 분석</span>
                    {(a.jobs ?? []).length === 0 && <span className="text-[var(--ink-soft)]">없음</span>}
                    {(a.jobs ?? []).map((id) => {
                      const u = a.job_until?.[id];
                      const name = jobs.some((j) => j.job_id === id) ? jobLabel(id) : "목록에 없는 분석";
                      const tail = u ? (u.expired ? " · 기한 지남" : ` · ${ymd(u.date)}까지`) : "";
                      const text = name + tail;
                      return (
                        <span key={id} className="inline-flex items-center max-w-[320px] rounded-[2px] border border-[var(--line-strong)] bg-[var(--paper)] text-[13px] leading-[1.5] text-[var(--ink)] hover:border-[var(--primary)]">
                          <button
                            type="button"
                            className="inline-flex min-w-0 items-center py-0.5 pl-2 pr-1 text-left disabled:opacity-50"
                            disabled={busy}
                            title={`${u?.expired ? `${name} · ${ymd(u.date)}까지` : text} 기한 바꾸기`}
                            aria-label={`${text} 기한 바꾸기`}
                            onClick={() => {
                              setPick({ ...pick, [a.username]: id });
                              setUntil({ ...until, [a.username]: u?.date ?? "" });
                            }}
                          >
                            <span className="truncate">{name}</span>
                            {u && <span className={`flex-none whitespace-pre ${u.expired ? "text-[var(--bad)]" : ""}`}>{tail}</span>}
                          </button>
                          <button
                            type="button"
                            className="flex-none py-0.5 px-1.5 disabled:opacity-50"
                            disabled={busy}
                            title={`${jobLabel(id)} 지정 빼기`}
                            aria-label={`${jobLabel(id)} 지정 빼기`}
                            onClick={() =>
                              window.confirm(`${a.username} 에게서 ${jobLabel(id)} 지정을 뺍니다.`) &&
                              send(`/accounts/${encodeURIComponent(a.username)}/jobs/${encodeURIComponent(id)}`, undefined, "DELETE")
                            }
                          >
                            <X size={13} aria-hidden="true" />
                          </button>
                        </span>
                      );
                    })}
                    {/* form: 덜 넣은 날짜가 빈 값(기한 없음)으로 저장되지 않게 브라우저가 보내기 전에 막음 */}
                    <form
                      className="ml-auto flex flex-wrap items-center justify-end gap-1.5"
                      onSubmit={async (e) => {
                        e.preventDefault();
                        // 날짜를 비우면 기한 없음
                        const body = { expires_on: until[a.username] || null };
                        if (await send(`/accounts/${encodeURIComponent(a.username)}/jobs/${encodeURIComponent(pick[a.username])}`, body)) {
                          setPick({ ...pick, [a.username]: "" });
                          setUntil({ ...until, [a.username]: "" });
                        }
                      }}
                    >
                      <select
                        className="h-8 w-[220px] max-w-full rounded-[2px] border border-[var(--line-strong)] bg-[var(--paper)] px-2 text-[13.5px] text-[var(--ink)]"
                        aria-label={`${a.username} 에게 지정할 분석`}
                        value={pick[a.username] ?? ""}
                        onChange={(e) => {
                          // 이름표에서 불러온 기한을 다른 분석에 넘기지 않음
                          if ((a.jobs ?? []).includes(pick[a.username])) setUntil({ ...until, [a.username]: "" });
                          setPick({ ...pick, [a.username]: e.target.value });
                        }}
                      >
                        <option value="">분석 선택</option>
                        {/* 이름표에서 고른 지정 건은 목록 밖이거나 삭제된 분석이어도 항목으로 둠 */}
                        {pick[a.username] && !jobs.some((j) => j.job_id === pick[a.username]) && (
                          <option value={pick[a.username]}>목록에 없는 분석</option>
                        )}
                        {jobs.filter((j) => !(a.jobs ?? []).includes(j.job_id) || j.job_id === pick[a.username]).map((j) => (
                          <option key={j.job_id} value={j.job_id}>{nameOf(j)}</option>
                        ))}
                      </select>
                      <label className="inline-flex items-center gap-1.5 text-[var(--ink-muted)]" title="비워 두면 기한 없이 지정합니다.">
                        접속 권한 기한
                        <input
                          type="date"
                          className="h-8 rounded-[2px] border border-[var(--line-strong)] bg-[var(--paper)] px-2 text-[13.5px] text-[var(--ink)]"
                          min={today}
                          value={until[a.username] ?? ""}
                          onChange={(e) => setUntil({ ...until, [a.username]: e.target.value })}
                        />
                      </label>
                      <button
                        type="submit"
                        className="inline-flex h-8 items-center whitespace-nowrap rounded-[2px] border border-[var(--primary)] bg-[var(--primary)] px-2.5 text-[13.5px] font-semibold text-white hover:bg-[var(--p-800)] disabled:opacity-50 disabled:cursor-not-allowed"
                        disabled={busy || !pick[a.username]}
                      >
                        {(a.jobs ?? []).includes(pick[a.username]) ? "기한 바꾸기" : "지정"}
                      </button>
                    </form>
                  </div>
                )}
                {resetFor === a.username && (
                  <form onSubmit={reset} className="mt-3 flex flex-wrap items-center justify-end gap-3">
                    <PasswordInput className="w-full max-w-[260px]" placeholder="새 비밀번호 입력" value={resetPw} onChange={(e) => setResetPw(e.target.value)} required autoFocus autoComplete="new-password" />
                    <button type="submit" className="btn-primary" disabled={busy}>초기화</button>
                  </form>
                )}
              </div>
            ))}
          </div>
          </>
        )}
      </section>
    </div>
  );
}
