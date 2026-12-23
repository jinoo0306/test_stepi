"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ArrowDown, ChevronDown, ChevronsDown, ChevronsUp, ChevronUp, TableProperties } from "lucide-react";
import { checkLogin, failText, type PrelimUploadKind } from "@/lib/api";

/** 하단 상세표 접기. 처음엔 접힘, 요약에서 특정 지원자로 이동해 왔으면 펼침 */
export function Fold({ title, hint, tools, open = false, children }: { title: string; hint?: ReactNode; tools?: ReactNode; open?: boolean; children: ReactNode }) {
  const [on, setOn] = useState(open);
  return (
    <details className="panel fold" open={on} onToggle={(e) => setOn(e.currentTarget.open)}>
      <summary>
        <h2>{title}</h2>
        {hint && <span className="hint">{hint}</span>}
        {tools && <div className="hdtools">{tools}</div>}
        <span className="fold-t">
          {on ? "접기" : "펼치기"}
          <ChevronDown size={18} aria-hidden="true" />
        </span>
      </summary>
      {children}
    </details>
  );
}

export const BLABEL: Record<string, string> = { confirm: "위배 확정", dismiss: "문제 없음", hold: "보류" };
/** 값을 잇는 가운뎃점. 줄은 기호 앞에서만 바뀌어 기호가 줄 끝에 남지 않음(양쪽을 다 묶으면 긴 목록이 꺾이지 못해 넘침) */
export const DOT = " ·\u00a0";
export const STAGES = ["서류", "필기", "면접"] as const;
export const OUT_STAGES = ["서류", "필기"] as const;

/** 수험번호가 없던 지원자의 내부 키(번호없음-N행·임시-N행)는 화면에 '번호 없음'으로만 보임. 키·링크는 원래 값 */
export function shownNo(no: string): string {
  return no.startsWith("번호없음-") || no.startsWith("임시-") ? "번호 없음" : no;
}

export function Dash({ v, mono }: { v: string | null | undefined; mono?: boolean }) {
  return v ? <span className={mono ? "mono" : undefined}>{v}</span> : <span className="no2 dash">-</span>;
}

/** to: 근무 종료일. 비어 있으면 서버가 2년 판정을 못 하고 미해당으로 둔 것이라 화면에서만 확인 필요로 보임(엑셀은 그대로) */
export function Y2({ yes, to }: { yes: boolean; to?: string | null }) {
  const w = y2Word(yes, to);
  return <span className={yes ? "yes2" : w === "확인 필요" ? "chk2" : "no2"}>{w}</span>;
}
export const y2Word = (yes: boolean, to?: string | null) => (yes ? "해당(2년 이내)" : to === "" || to === null ? "확인 필요" : "미해당");

function XIcon({ cap }: { cap: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
      <rect x="2.5" y="1.5" width="17" height="15" rx="1.5" fill="#1d6f42" />
      <path d="M6.6 5.2 11 12.8M11 5.2 6.6 12.8" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M13.2 5.6h3.4M13.2 9h3.4M13.2 12.4h3.4" stroke="#fff" strokeWidth="1.2" strokeLinecap="round" />
      {cap && <rect x="4" y="15" width="14" height="6.4" rx="1.4" fill="#a2191f" />}
    </svg>
  );
}

/** 표별 엑셀 버튼. 서버가 attachment 로 내려주므로 링크로 엶.
 * 세션이 서버에서 끝났으면 링크가 엑셀 대신 로그인 화면을 받으므로 먼저 확인함(토큰 받기 길과 같음) */
export function XBtn({ href, cap, title }: { href: string; cap?: string; title: string }) {
  return (
    <button
      className={`xbtn${cap ? " xmark" : ""}`}
      type="button"
      title={title}
      aria-label={title}
      onClick={async () => {
        try {
          await checkLogin(await fetch("/api/api-token", { method: "POST", cache: "no-store" }));
        } catch (e) {
          if (!(e instanceof Error && e.message === "로그인이 필요합니다.")) alert(failText(e, "엑셀 다운로드에 실패하였습니다."));
          return;
        }
        const a = document.createElement("a");
        a.href = href;
        a.download = "";
        document.body.appendChild(a);
        a.click();
        a.remove();
      }}
    >
      <XIcon cap={!!cap} />
      <span>{cap || "전체"} 엑셀</span>
    </button>
  );
}

export function UpBtn({
  kind,
  label,
  fileName,
  busy,
  onPick,
}: {
  kind: PrelimUploadKind;
  label: string;
  fileName?: string;
  busy: boolean;
  onPick: (kind: PrelimUploadKind, file: File) => void;
}) {
  return (
    <label className={`upbtn${fileName ? " done" : ""}`} aria-disabled={busy}>
      <span aria-hidden="true">{fileName ? "✓" : "⬆"}</span>
      {busy ? "업로드 중" : fileName || label}
      <input
        type="file"
        accept=".xlsx,.csv"
        className="sr-only"
        disabled={busy}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) onPick(kind, f);
        }}
      />
    </label>
  );
}

/** 위에 붙는 탭 줄이 가리는 높이. 스크롤로 옮길 때 빼야 가리는 줄이 없음 */
export const tabsH = () => (document.querySelector(".prelim .tabs") as HTMLElement | null)?.offsetHeight ?? 0;

/** 지금 탭의 '지원자별 상세 내역' 구역(접는 구역이거나 일반 구역) */
const detailPanel = () =>
  [...document.querySelectorAll<HTMLElement>(".prelim .panel")].find(
    (el) => el.querySelector(":scope > summary > h2, :scope > header > h2")?.textContent === "지원자별 상세 내역",
  );

/** 표의 미판정. 누르면 지원자별 상세 내역을 펼치고 그 지원자 카드(data-no)로 바로 내려감 */
export function Undecided({ no }: { no: string }) {
  const open = () => {
    const el = detailPanel();
    if (!el) return;
    if (el instanceof HTMLDetailsElement) el.open = true;
    const card = el.querySelector(`[data-no="${CSS.escape(no)}"]`) ?? el;
    scrollTo({ top: card.getBoundingClientRect().top + scrollY - tabsH() - 8 });
  };
  return (
    <button type="button" className="undec" onClick={open}>
      미판정
      <ArrowDown size={14} aria-hidden="true" />
    </button>
  );
}

/** 긴 화면 오른쪽 아래 이동 버튼(12/2 회의, 상세 내역 이동은 12/7). 한 단계는 한 화면(Page Down 처럼 보이는 높이의 90%) */
export function ScrollJump() {
  const [at, setAt] = useState({ top: true, end: false, long: false, detail: false });
  useEffect(() => {
    const read = () => {
      const h = document.documentElement.scrollHeight;
      const n = { top: scrollY < 4, end: scrollY + innerHeight >= h - 4, long: h > innerHeight * 2, detail: !!detailPanel() };
      setAt((p) => (p.top === n.top && p.end === n.end && p.long === n.long && p.detail === n.detail ? p : n));
    };
    read();
    // 탭을 바꾸거나 표를 펼쳐 길이가 바뀌어도 다시 잼
    const ro = new ResizeObserver(read);
    ro.observe(document.body);
    addEventListener("scroll", read, { passive: true });
    addEventListener("resize", read);
    return () => {
      ro.disconnect();
      removeEventListener("scroll", read);
      removeEventListener("resize", read);
    };
  }, []);
  if (!at.long) return null;
  // 맨 위·맨 아래·상세 내역은 바로 옮김(12/7 기관 요청: 부드러운 스크롤이 느림), 한 화면씩은 부드럽게
  const go = (top: number, now?: boolean) =>
    scrollTo({ top, behavior: now || matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  const page = () => (innerHeight - tabsH()) * 0.9;
  const toDetail = () => {
    const el = detailPanel();
    if (!el) return;
    if (el instanceof HTMLDetailsElement) el.open = true;
    go(el.getBoundingClientRect().top + scrollY - tabsH(), true);
  };
  // 끝에서도 disabled 로 하지 않음: 누른 버튼이 꺼지면 키보드 포커스가 사라짐
  const btn = (label: string, off: boolean, top: () => number, icon: ReactNode, now?: boolean) => (
    <button type="button" aria-label={label} aria-disabled={off} onClick={() => !off && go(top(), now)}>
      {icon}
    </button>
  );
  return (
    <div className="jump" data-print-hide>
      {at.detail && (
        <button type="button" aria-label="상세 내역 탭 이동" onClick={toDetail}>
          <TableProperties size={20} aria-hidden="true" />
        </button>
      )}
      {btn("맨 위로", at.top, () => 0, <ChevronsUp size={22} aria-hidden="true" />, true)}
      {btn("한 화면 위로", at.top, () => scrollY - page(), <ChevronUp size={22} aria-hidden="true" />)}
      {btn("한 화면 아래로", at.end, () => scrollY + page(), <ChevronDown size={22} aria-hidden="true" />)}
      {btn("맨 아래로", at.end, () => document.documentElement.scrollHeight, <ChevronsDown size={22} aria-hidden="true" />, true)}
    </div>
  );
}
