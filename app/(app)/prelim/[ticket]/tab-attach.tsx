"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { Check, ChevronLeft, ChevronRight, Loader2, X } from "lucide-react";
import { hasHangul, downloadUrl, type PrelimAttachItem, type PrelimResult, type PrelimUnreadRow, type PrelimVerdict } from "@/lib/api";
import {
  browseZip,
  isPaused,
  readZip,
  recallZip,
  rememberZip,
  startAttachUpload,
  useAttachUpload,
  type ZipHandle,
} from "../attach-upload";
import { Fold, XBtn, shownNo, tabsH } from "./parts";
import type { Ctx } from "./result-view";
import { useColFilter } from "./col-filter";

export const pageLabel = (a: PrelimAttachItem) =>
  a.is_image ? "표지" : a.hits.length ? a.hits.map((n) => `${n}p`).join(", ") : "파일명";
/** 위배 종류의 기본값. 접힌 지원자 줄에서는 세지 않음 */
const NAME_MATCH = "성명 매칭";
/** 직접 봐야 해서 위배 종류 가운데 이것만 칠함 */
const HAND_MASK = "수기 마스킹";
/** 위배 종류 열 값. 판정이 아니라 검출 성격이라 담당자가 판정을 바꿔도 시스템 제안 사유를 그대로 씀 */
const kindOf = (a: PrelimAttachItem) =>
  a.hand_mask ? HAND_MASK : a.suggested?.reason?.trim() || (a.in_filename || a.hits.length === 0 ? "파일명" : NAME_MATCH);
/** 접힌 지원자 줄 종류 순서. 여기에 없는 값은 나온 순서대로 뒤에 */
const KIND_ORDER = [HAND_MASK, "파일명", "다중 성명 나열", "가림 확인", "텍스트 확인 결과 성명 미검출"];
const IMAGE_RE = /\.(jpe?g|png|bmp|tiff?|gif)$/i;
/** 쪽 그림을 보여 줄 수 있는 형식(pdf, 이미지). docx·hwp 는 발췌 문장만 */
export const canRender = (a: { file: string }) => /\.pdf$/i.test(a.file) || IMAGE_RE.test(a.file);
/** 확인하지 못한 파일 줄을 판정 버튼·보기 창이 쓰는 첨부 항목 모양으로 */
export const unreadItem = (r: PrelimUnreadRow): PrelimAttachItem => ({
  id: r.id, no: r.no, name: r.name, cat: r.cat, file: r.file, total: r.total, lang: "", match: "", hits: [], snip: "",
});
/** 보관된 원본이 있고 쪽 그림을 그릴 수 있는 줄만 전체 보기 */
const canPeek = (r: PrelimUnreadRow) => r.stored && r.total > 0 && canRender(r);
export const attachPageUrl = (ticket: string, id: string, n: number) =>
  downloadUrl(`/prelim/results/${encodeURIComponent(ticket)}/attach/${encodeURIComponent(id)}/page/${n}`);
export const langLabel = (a: PrelimAttachItem) => `${a.lang}(${a.match})`;

/** 담당자가 누른 판정이 없으면 시스템 제안 판정을 보여 줌 */
export function attachState(a: PrelimAttachItem, v: Record<string, PrelimVerdict>): { value?: string; reason?: string | null } {
  const mine = v[a.id];
  // none: 시스템 제안을 담당자가 미판정으로 되돌린 것
  if (mine?.value === "none") return {};
  if (mine) return mine;
  return a.suggested ?? {};
}

export function attText(st: { value?: string; reason?: string | null }) {
  if (!st.value) return { cls: "non", t: "미판정" };
  if (st.value === "confirm") return { cls: "v", t: "위배" };
  if (st.value === "hold") return { cls: "hd", t: "보류" };
  return { cls: "ok", t: st.reason?.trim() ? `위배 아님(${st.reason})` : "위배 아님" };
}

// 접힌 지원자 줄의 판정 합계. 판정 버튼과 같은 말
const VERDICT_WORD: Record<string, string> = { confirm: "위배", dismiss: "문제 없음", hold: "보류", "": "미판정" };

/** order 순서로 건수를 셈. ['a','b','a'], ['a','b'] → ['a 2', 'b 1'] */
const tally = (xs: string[], order: string[]) =>
  order.map((k) => [k, xs.filter((x) => x === k).length] as const).filter(([, c]) => c > 0).map(([k, c]) => `${k} ${c}`);

/** 접힌 줄의 종류 이름만 한 줄로. 말줄임된 칸만 마우스를 올리면 전체를 말풍선으로 */
const Kinds = ({ xs, w }: { xs: string[]; w: number }) => {
  const t = [...new Set(xs)].join(", ");
  const [tip, setTip] = useState(false);
  return (
    <div
      className="ptip"
      onMouseEnter={(e) => {
        const el = e.currentTarget.firstElementChild as HTMLElement;
        setTip(el.scrollWidth > el.clientWidth);
      }}
      onMouseLeave={() => setTip(false)}
    >
      <div className="ptx" style={{ maxWidth: w }}>
        {t}
      </div>
      {tip && (
        <span className="tipbox" role="tooltip">
          {t}
        </span>
      )}
    </div>
  );
};

export const attachFileUrl = (ticket: string, id: string) =>
  downloadUrl(`/prelim/results/${encodeURIComponent(ticket)}/attach/${encodeURIComponent(id)}`);

function Excerpt({ text, match }: { text: string; match: string }) {
  const i = match ? text.indexOf(match) : -1;
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <b>{match}</b>
      {text.slice(i + match.length)}
    </>
  );
}

export function Viewer({
  ticket,
  item,
  mode,
  onMode,
  onClose,
  bar,
  onStep,
  unread,
}: {
  ticket: string;
  item: PrelimAttachItem;
  mode: "hit" | "all";
  onMode: (m: "hit" | "all") => void;
  onClose: () => void;
  /** 머리 아래 줄(판정 버튼·이전 다음 파일). 첨부 탭만 줌 */
  bar?: ReactNode;
  /** 좌우 방향키로 이전·다음 파일 */
  onStep?: (d: -1 | 1) => void;
  /** 확인하지 못한 파일의 사유. 주면 매칭 대신 사유를 보이고 모든 쪽을 보여 줌 */
  unread?: string;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return onClose();
      // 사유 칸에 쓰는 중이거나 Shift·Ctrl 등을 누른 방향키는 글자 이동·선택에 양보
      const typing = e.target instanceof HTMLElement && e.target.closest("input, textarea");
      if (!onStep || typing || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      onStep(e.key === "ArrowLeft" ? -1 : 1);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, onStep]);

  let pages: number[];
  if (mode === "hit") pages = item.hits;
  else {
    // 확인하지 못한 파일은 시스템이 못 본 쪽을 담당자가 봐야 하므로 가산점 보기 창과 같은 30쪽까지
    const upto = Math.min(item.total, unread === undefined ? 8 : 30);
    pages = Array.from({ length: upto }, (_, i) => i + 1);
    item.hits.forEach((h) => {
      if (!pages.includes(h)) pages.push(h);
    });
    pages.sort((x, y) => x - y);
  }
  const render = canRender(item);

  return (
    <div className="vw" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="vw-box" role="dialog" aria-modal="true" aria-labelledby="vw-title">
        <header className="vw-head">
          <div>
            <h2 id="vw-title">{item.file}</h2>
            <div className="hint">
              수험번호 <span className="mono">{shownNo(item.no)}</span> · {item.name} · {item.cat} ·{" "}
              {unread ?? `매칭 ${pageLabel(item)} (${item.lang})`}
            </div>
          </div>
          <div className="vw-tools">
            {unread === undefined && (
              <div className="seg2">
                <button type="button" aria-pressed={mode === "hit"} onClick={() => onMode("hit")}>
                  해당 페이지 보기
                </button>
                <button type="button" aria-pressed={mode === "all"} onClick={() => onMode("all")}>
                  전체 보기
                </button>
              </div>
            )}
            <a className="btn quiet sm" href={attachFileUrl(ticket, item.id)} style={{ textDecoration: "none" }}>
              다운로드
            </a>
          </div>
          <button className="ref-close vw-x" type="button" onClick={onClose} aria-label="닫기" title="닫기">
            <X size={20} aria-hidden="true" />
          </button>
        </header>
        {bar && <div className="vw-bar">{bar}</div>}
        {/* 파일을 넘기면 맨 위부터 */}
        <div className="vw-body" key={item.id}>
          {item.in_filename && (
            <div className="rulebox">파일명에 성명이 포함되어 있습니다: <b>{item.file}</b></div>
          )}
          {pages.length === 0 && !item.in_filename && <div className="vw-more">본문에서 검출된 페이지가 없습니다.</div>}
          {pages.map((n) => {
            const hit = item.hits.includes(n);
            const boxes = item.boxes?.[String(n)] ?? [];
            return (
              <div className={`pg ${hit ? "hit" : ""} ${render ? "img" : ""}`} key={n}>
                <div className="pg-no">
                  <span>{item.is_image ? "표지" : `${n} / ${item.total}p`}</span>
                  {hit && <span className="tag hard">성명 매칭{render && boxes.length === 0 ? " · 위치를 표시할 수 없습니다" : ""}</span>}
                </div>
                {render ? (
                  <div className="pgimg">
                    {/* eslint-disable-next-line @next/next/no-img-element -- 백엔드가 그린 PNG, 크기 미리 알 수 없음 */}
                    <img src={attachPageUrl(ticket, item.id, n)} alt={`${item.file} ${n}페이지`} loading="lazy" draggable={false} />
                    {boxes.map(([x0, y0, x1, y1], i) => (
                      <span
                        key={i}
                        className="hl"
                        style={{ left: `${x0 * 100}%`, top: `${y0 * 100}%`, width: `${(x1 - x0) * 100}%`, height: `${(y1 - y0) * 100}%` }}
                      />
                    ))}
                  </div>
                ) : (
                  <>
                    <div className="sk m" />
                    <div className="sk" />
                  </>
                )}
                {hit ? (
                  <p className="line">
                    <Excerpt text={item.excerpts?.[String(n)] ?? item.snip} match={item.match} />
                  </p>
                ) : (
                  !render && <div className="sk s" />
                )}
                {!render && (
                  <>
                    <div className="sk" />
                    <div className="sk s" />
                  </>
                )}
              </div>
            );
          })}
          {!render && (
            <div className="vw-more">이 파일 형식은 페이지 미리보기를 지원하지 않습니다. 원본을 다운로드하여 확인해 주십시오.</div>
          )}
          {mode === "all" && item.total > pages.length && (
            <div className="vw-more">
              전체 {item.total}p 중 {pages.length}p 표시 · 나머지는 원본을 다운로드하여 확인해 주십시오.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** zip 고르기 버튼. 파일 핸들을 쓸 수 있으면 핸들까지 넘겨 새로고침 뒤에도 기억하게 함 */
function ZipPick({ label, onFile }: { label: string; onFile: (f: File, h?: ZipHandle) => void }) {
  return (
    <label className="btn tertiary" style={{ cursor: "pointer" }}>
      {label}
      <input
        type="file"
        accept=".zip"
        hidden
        onClick={(e) => browseZip(e, onFile)}
        onChange={(e) => {
          const f = e.currentTarget.files?.[0];
          e.currentTarget.value = "";
          if (f) onFile(f);
        }}
      />
    </label>
  );
}

const startFresh = (ticket: string, f: File, h?: ZipHandle) => {
  if (h) void rememberZip(ticket, h);
  startAttachUpload(ticket, f, null);
};

/** 끊긴 첨부 zip 업로드를 받은 곳부터 이어 올림. 기억한 파일이 있으면 버튼 하나로, 없으면 같은 파일을 다시 골라서(PRELIM-002) */
export function AttachResume({ ticket, data }: { ticket: string; data: PrelimResult }) {
  const [saved, setSaved] = useState<ZipHandle | null>(null);
  const [other, setOther] = useState<{ f: File; h?: ZipHandle } | null>(null);
  useEffect(() => {
    let alive = true;
    void recallZip(ticket).then((h) => alive && setSaved(h ?? null));
    return () => {
      alive = false;
    };
  }, [ticket]);
  const received = data.attach_received ?? 0;
  const pct = data.attach_size ? Math.floor((received / data.attach_size) * 100) : 0;
  // 다시 읽을 때 서버가 받은 크기가 늘면 다른 창이 올리는 중. 멈춘 것으로 보여 이어 올리기를 누르면 그 창과 부딪힘
  // still: 늘어난 뒤 그대로였던 횟수(늘어난 적 없으면 null). 조각 사이에 잠깐 그대로여도 6번(약 30초)까지는 올리는 중으로 봄
  const mine = useAttachUpload(ticket);
  const [seen, setSeen] = useState<{ data: PrelimResult; still: number | null }>({ data, still: null });
  if (seen.data !== data) {
    const grew = received > (seen.data.attach_received ?? 0);
    setSeen({ data, still: grew ? 0 : seen.still === null ? null : seen.still + 1 });
  }
  const use = (f: File, h?: ZipHandle) => {
    if (f.name !== data.attach_name || f.size !== data.attach_size) return setOther({ f, h });
    setOther(null);
    if (h) void rememberZip(ticket, h);
    startAttachUpload(ticket, f, received, data.attach_id);
  };
  if (seen.still !== null && seen.still < 6 && !mine?.error) return <div>다른 창에서 첨부 실적 zip 파일을 업로드하고 있습니다({pct}% 받음).</div>;
  return (
    <div className="grid gap-2">
      <div>
        첨부 실적 zip 업로드가 멈췄습니다({pct}% 받음). 같은 파일로 이어 올릴 수 있습니다.
        {!saved && <> 처음 고른 파일({data.attach_name})을 다시 골라 주십시오.</>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {saved && (
          <button
            className="btn primary"
            type="button"
            onClick={async () => {
              const f = await readZip(saved);
              if (f) use(f, saved);
              else setSaved(null);
            }}
          >
            이어 올리기
          </button>
        )}
        <ZipPick label="파일 다시 고르기" onFile={use} />
      </div>
      {other && (
        <div role="alert" className="flex flex-wrap items-center gap-2" style={{ color: "var(--red-text)" }}>
          처음 고른 파일과 다릅니다({data.attach_name}). 같은 파일을 고르거나 고른 파일을 처음부터 다시 올려 주십시오.
          <button
            className="btn sm"
            type="button"
            onClick={() => {
              setOther(null);
              startFresh(ticket, other.f, other.h);
            }}
          >
            처음부터 다시 올리기
          </button>
        </div>
      )}
    </div>
  );
}

export default function AttachTab({ ctx }: { ctx: Ctx }) {
  const { data, derived, verdicts, judge, focusNo, exportUrl, ticket } = ctx;
  const [viewing, setViewing] = useState<{ id: string; mode: "hit" | "all" } | null>(null);
  const attach = data.view.attach;
  const kpi = derived.summary_fixed.kpi;
  const current = viewing ? attach.find((a) => a.id === viewing.id) : null;
  const status = data.attach_status;
  const up = useAttachUpload(ticket);
  // 열지 못했거나 일부만 확인한 파일. 줄·판정 대상은 서버 계산(derive)을 그대로 씀
  const unread = (status === "done" && derived.attach_unread) || [];
  const peekable = unread.filter(canPeek);
  const [peekId, setPeekId] = useState<string | null>(null);
  const peek = peekable.find((r) => r.id === peekId) ?? null;

  // 사유는 입력 즉시 화면에 반영하고, 입력이 멈추거나 칸을 벗어나면 저장함
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const timers = useRef<Record<string, { t: ReturnType<typeof setTimeout>; save: () => void }>>({});
  // id 별로 마지막으로 보낸 사유. 응답 전 다시 고친 값도 이것과 비교해야 저장을 건너뛰지 않음
  const sent = useRef<Record<string, string>>({});
  // 사유 저장 상태 표시. 입력 중 -> 저장 중 -> 저장됨(시각) 또는 실패
  const [saveState, setSaveState] = useState<
    Record<string, { s: "typing" | "saving" | "saved" | "error"; at?: string }>
  >({});
  const markSave = (id: string, s: "typing" | "saving" | "saved" | "error" | null) =>
    setSaveState((m) => {
      const next = { ...m };
      if (s === null) delete next[id];
      else next[id] = { s, at: s === "saved" ? new Date().toTimeString().slice(0, 5) : undefined };
      return next;
    });
  const dropDraft = (id: string) =>
    setDrafts((d) => {
      const rest = { ...d };
      delete rest[id];
      return rest;
    });
  const flushReason = (id: string) => {
    const p = timers.current[id];
    if (!p) return;
    clearTimeout(p.t);
    delete timers.current[id];
    p.save();
  };
  const typeReason = (id: string, text: string, saved: string) => {
    setDrafts((d) => ({ ...d, [id]: text }));
    markSave(id, "typing");
    const prev = timers.current[id];
    if (prev) clearTimeout(prev.t);
    const save = () => {
      if (text === (sent.current[id] ?? saved)) {
        // 고쳤다가 원래대로 돌아왔으면 저장할 것이 없음
        if (sent.current[id] === undefined) markSave(id, null);
        return;
      }
      sent.current[id] = text;
      markSave(id, "saving");
      void judge("attach", id, "dismiss", text || null).then((ok) => {
        if (sent.current[id] !== text) return; // 그사이 더 고쳤으면 그 저장 결과를 따름
        delete sent.current[id];
        if (!timers.current[id]) markSave(id, ok ? "saved" : "error");
        const item = attach.find((x) => x.id === id);
        if (ok && item) closeIfDone(item);
        // 입력이 멈춘 뒤에만 비움. 성공이면 서버 값과 같고, 실패면 서버 값으로 되돌아감
        if (!timers.current[id]) dropDraft(id);
      });
    };
    timers.current[id] = { t: setTimeout(() => flushReason(id), 600), save };
  };
  // 탭을 옮겨도 입력 중이던 사유를 잃지 않게 남은 저장을 보냄
  useEffect(() => {
    const pending = timers.current;
    return () => {
      for (const id of Object.keys(pending)) {
        clearTimeout(pending[id].t);
        pending[id].save();
      }
    };
  }, []);

  // 저장 전 입력 중인 사유까지 반영한 판정
  const stateOf = (a: PrelimAttachItem) => {
    const saved = attachState(a, verdicts.attach);
    const draft = drafts[a.id];
    return saved.value === "dismiss" && draft !== undefined ? { ...saved, reason: draft } : saved;
  };
  // 판정 완료로 치는 건: 위배, 문제 없음(사유는 선택). 보류는 아직 끝나지 않은 것
  const settled = (a: PrelimAttachItem) => {
    const st = attachState(a, verdicts.attach);
    return st.value === "confirm" || st.value === "dismiss";
  };
  // 그 지원자의 확인하지 못한 파일까지 모두 끝났는지(줄 접기·다음 지원자 찾기)
  const unreadDone = (no: string) => unread.every((r) => r.no !== no || !r.judge || settled(unreadItem(r)));
  const fileBtns = (a: PrelimAttachItem) => (
    <div className="jbtns">
      <button className="jbtn" type="button" onClick={() => setViewing({ id: a.id, mode: "hit" })}>
        해당 페이지 보기
      </button>
      <button className="jbtn" type="button" onClick={() => setViewing({ id: a.id, mode: "all" })}>
        전체 보기
      </button>
      <a className="jbtn" href={attachFileUrl(ticket, a.id)} style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", color: "inherit" }}>
        다운로드
      </a>
    </div>
  );
  const judgeCell = (a: PrelimAttachItem, inViewer = false) => {
    const saved = attachState(a, verdicts.attach);
    const st = stateOf(a);
    const t = attText(st);
    // 같은 버튼을 다시 누르면 미판정. 시스템 제안이 있는 건은 none 을 저장해야 제안이 되살아나지 않음
    const press = (val: "confirm" | "dismiss" | "hold") => {
      flushReason(a.id);
      dropDraft(a.id);
      const next = st.value === val ? (a.suggested ? "none" : null) : val;
      void judge("attach", a.id, next, next === "dismiss" ? (saved.reason ?? null) : null).then((ok) => {
        // 보기 창 안에서 한 판정은 창 뒤 표를 움직이지 않음
        if (!ok || inViewer) return;
        // 위배를 하나라도 확정하면 그 지원자를 접고 아래쪽부터 판정이 덜 끝난 지원자를 펼침(12/7 기관 요청)
        if (next === "confirm") advance(a.no);
        else closeIfDone(a, true);
      });
    };
    const jbtn = (val: "confirm" | "dismiss" | "hold", cls: string, label: string) => (
      <button className={`jbtn ${cls}`} type="button" aria-pressed={st.value === val} onClick={() => press(val)}>
        {label}
      </button>
    );
    return (
      <div className="jcell">
        <div className="jbtns">
          {jbtn("confirm", "c", "위배 확정")}
          {jbtn("dismiss", "d", "문제 없음")}
          {jbtn("hold", "h", "보류")}
          {/* 표에서는 위배 종류 열에 보임 */}
          {inViewer && a.hand_mask && <span className="tag rtag r-hand">{HAND_MASK}</span>}
        </div>
        {st.value === "dismiss" && (
          <textarea
            rows={2}
            value={st.reason ?? ""}
            placeholder="사유 입력(예: 가림 확인, 다중 성명 나열, 동명이인 확인)"
            aria-label="문제 없음 사유"
            onChange={(e) => typeReason(a.id, e.target.value, saved.reason ?? "")}
            onBlur={() => {
              flushReason(a.id);
              if (!inViewer) closeIfDone(a);
            }}
          />
        )}
        {st.value === "dismiss" && saveState[a.id] && (
          <span className={`jsave ${saveState[a.id].s}`} role="status">
            {saveState[a.id].s === "typing"
              ? "입력 중"
              : saveState[a.id].s === "saving"
                ? "저장 중"
                : saveState[a.id].s === "saved"
                  ? `✓ 저장됨 ${saveState[a.id].at}`
                  : "저장에 실패하여 이전 사유로 되돌렸습니다. 다시 입력해 주십시오."}
          </span>
        )}
        <span className={`jtext ${t.cls}`}>{t.t}</span>
      </div>
    );
  };
  const group = (xs: PrelimAttachItem[]) =>
    xs.reduce<{ no: string; name: string; items: PrelimAttachItem[] }[]>((acc, a) => {
      const p = acc.find((x) => x.no === a.no);
      if (p) p.items.push(a);
      else acc.push({ no: a.no, name: a.name, items: [a] });
      return acc;
    }, []);
  const people = group(attach);
  // 후보 건으로 거르고 지원자로 다시 묶음. 남은 건이 없는 지원자는 줄째 숨김
  const t = useColFilter(attach, (a) => a.id, {
    no: { get: (a) => a.no, sort: true },
    cat: { get: (a) => a.cat, filter: true },
    lang: { get: (a) => a.lang, filter: true },
    kind: { get: kindOf, filter: true },
    dec: { get: (a) => VERDICT_WORD[stateOf(a).value ?? ""], filter: true },
  });
  const shownPeople = group(t.shown);
  // 다음 지원자는 보이는 지원자 중에서, 덜 끝났는지는 그 지원자 전체 후보로 봄
  const shownFull = shownPeople.map((sp) => people.find((q) => q.no === sp.no)!);
  const shownRef = useRef(shownFull);
  useEffect(() => {
    shownRef.current = shownFull;
  });
  // 지원자 줄은 처음에 접어 둠. 다른 탭에서 지원자를 골라 넘어오면 그 지원자만 펼침
  const [open, setOpen] = useState<Set<string>>(() => new Set(focusNo ? [focusNo] : []));
  const [seenFocus, setSeenFocus] = useState(focusNo);
  // 지원자 후보를 모두 판정하면 그 지원자 줄을 한 번만 접음. 다시 펼친 줄은 그대로 둠
  const closed = useRef(new Set<string>());
  const close = (no: string) =>
    setOpen((s) => {
      const next = new Set(s);
      next.delete(no);
      return next;
    });
  const closeOnce = (no: string, next: boolean) => {
    if (closed.current.has(no)) return;
    closed.current.add(no);
    if (next) advance(no);
    else close(no);
  };
  // 타이머·저장 응답 뒤에는 그때의 판정으로 봐야 함(보류로 바꿨거나 저장이 실패했으면 접지 않음)
  const settledRef = useRef(settled);
  const unreadDoneRef = useRef(unreadDone);
  useEffect(() => {
    settledRef.current = settled;
    unreadDoneRef.current = unreadDone;
  });
  // 그 지원자 후보가 모두 끝났으면 한 번 접음. 누른 곳이 접히는 줄에 밀리지 않게 클릭이 끝난 뒤 보고, 사유를 쓰는 중이면 접지 않음
  // next: 판정 버튼을 누른 직후에만 다음 지원자를 펼침(사유 칸에서 나올 때는 방금 누른 곳에서 화면이 떠나지 않게 접기만)
  const closeIfDone = (a: PrelimAttachItem, next = false) =>
    setTimeout(() => {
      if (!document.hasFocus() || document.activeElement?.tagName === "TEXTAREA") return;
      if (attach.every((x) => x.no !== a.no || settledRef.current(x)) && unreadDoneRef.current(a.no)) closeOnce(a.no, next);
    }, 300);
  // 그 지원자를 접고 아래쪽부터 판정이 덜 끝난 지원자를 펼침. 열 메뉴로 거르거나 정렬했으면 보이는 순서대로
  const advance = (no: string) => {
    const order = shownRef.current;
    const i = order.findIndex((p) => p.no === no);
    const to = [...order.slice(i + 1), ...order.slice(0, i)].find((q) => !q.items.every((x) => settledRef.current(x)) || !unreadDoneRef.current(q.no));
    if (to) openNext(no, to.no);
    else close(no);
  };
  const openNext = (from: string, to: string) => {
    // 접힌 줄이 빠진 뒤의 자리를 재야 함(그리기 전에 재면 접힌 높이만큼 더 내려감)
    flushSync(() =>
      setOpen((s) => {
        const next = new Set(s);
        next.delete(from);
        next.add(to);
        return next;
      }),
    );
    // 지원자 줄(수험번호·성명)이 위에 붙는 탭 줄에 가리지 않게 그 높이만큼 덜 올림
    const row = document.querySelector(`tr[data-no="${CSS.escape(to)}"]`);
    if (row) scrollTo({ top: row.getBoundingClientRect().top + scrollY - tabsH(), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  if (focusNo !== seenFocus) {
    setSeenFocus(focusNo);
    if (focusNo) setOpen((s) => new Set(s).add(focusNo));
  }

  if (isPaused(status, up)) {
    return (
      <div className="rulebox" role="status">
        {up?.error && <div style={{ color: "var(--red-text)" }}>{up.error}</div>}
        <AttachResume ticket={ticket} data={data} />
      </div>
    );
  }
  // 업로드·검사가 끝나기 전에는 표 대신 진행 중 표시만
  if (["uploading", "queued", "scanning"].includes(status)) {
    return (
      <div className="empty flex items-center justify-center gap-2" role="status" aria-live="polite">
        <Loader2 size={16} className="animate-spin" aria-hidden="true" />
        {status === "uploading" ? "첨부 실적 zip 파일을 업로드하고 있습니다." : "첨부 실적을 검사하고 있습니다."}
      </div>
    );
  }

  // 팝업 이전·다음 파일: 표 순서(지원자별) 그대로, 마지막 파일 다음은 다음 지원자 첫 파일
  const at = current ? attach.indexOf(current) : -1;
  const mine = current ? attach.filter((x) => x.no === current.no) : [];
  const step = (d: -1 | 1) => {
    const n = attach[at + d];
    if (!n || !viewing) return;
    setViewing({ id: n.id, mode: viewing.mode });
    setOpen((s) => new Set(s).add(n.no));
  };
  // 확인하지 못한 파일 보기 창의 이전·다음: 볼 수 있는 줄만 표 순서대로
  const peekAt = peek ? peekable.indexOf(peek) : -1;
  const peekMine = peek ? peekable.filter((r) => r.no === peek.no) : [];
  const peekStep = (d: -1 | 1) => {
    const n = peekable[peekAt + d];
    if (n) setPeekId(n.id);
  };

  return (
    <>
      {unread.length > 0 && (
        <Fold title="확인하지 못한 파일" hint={`${unread.length}건`} open>
          <div className="tblwrap">
            <table className="dtable">
              <thead>
                <tr>
                  <th>파일</th>
                  <th style={{ width: 300 }}>사유</th>
                  <th style={{ width: 180 }}>원본 확인</th>
                  <th style={{ width: 290 }}>판정 내용</th>
                </tr>
              </thead>
              <tbody>
                {unread.map((r, n) => (
                  <tr key={`${r.id}:${n}`}>
                    <td style={{ wordBreak: "break-all" }}>{r.path}</td>
                    <td>{r.why}</td>
                    <td>
                      {r.stored && (
                        <div className="jbtns">
                          {canPeek(r) && (
                            <button className="jbtn" type="button" onClick={() => setPeekId(r.id)}>
                              전체 보기
                            </button>
                          )}
                          <a className="jbtn" href={attachFileUrl(ticket, r.id)} style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", color: "inherit" }}>
                            다운로드
                          </a>
                        </div>
                      )}
                    </td>
                    {/* 검출 파일 표의 줄 접기·다음 지원자 펼치기와 엮지 않으려고 보기 창 모드로 */}
                    <td>{r.judge && judgeCell(unreadItem(r), true)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Fold>
      )}

      <div className="panel">
        <header>
          <h2>검토 결과 요약표</h2>
          <div className="hdtools">
            {t.note ?? (
              <span className="hint">
                {kpi.attach_done} / {kpi.attach_total}건
              </span>
            )}
            <XBtn href={exportUrl("attach")} title="전체 엑셀 다운로드" />
            <XBtn href={exportUrl("attach-v")} cap="위배" title="위배 확정 엑셀 다운로드" />
          </div>
        </header>
        {status === "none" ? (
          <div className="empty">첨부 실적 zip 파일을 업로드하지 않았습니다.</div>
        ) : status === "failed" ? (
          <div className="empty grid justify-items-center gap-3" role="alert">
            <div>첨부 실적 검사에 실패하였습니다.{hasHangul(data.attach_error) ? ` ${data.attach_error}` : ""}</div>
            {up?.error && <div>{up.error}</div>}
            <ZipPick label="다시 올리기" onFile={(f, h) => startFresh(ticket, f, h)} />
          </div>
        ) : (
          <div className="tblwrap">
            <table className="dtable">
              <thead>
                <tr>
                  <th>{t.head("no", "수험번호 · 성명 · 파일명 · 원본 확인")}</th>
                  <th style={{ width: 180 }}>{t.head("cat", "실적 카테고리")}</th>
                  <th style={{ width: 140 }}>{t.head("lang", "매칭 언어")}</th>
                  <th style={{ width: 120 }}>매칭 페이지</th>
                  <th style={{ width: 120 }}>{t.head("kind", "위배 종류")}</th>
                  <th style={{ width: 290 }}>{t.head("dec", "판정 내용")}</th>
                </tr>
              </thead>
              {shownPeople.map((sp, pi) => {
                // 지원자 줄의 건수·판정 요약은 거르기 전 전체 후보로 셈, 펼친 줄만 거른 후보
                const p = shownFull[pi];
                const on = open.has(p.no);
                // 확인하지 못한 파일까지 본 서버 배지. api 재시작 전 응답이면 검출 파일만으로
                const badge = derived.summary_fixed.attach_people?.[p.no]
                  ?? (p.items.some((a) => stateOf(a).value === "confirm") ? "confirm" : p.items.every(settled) ? "done" : "open");
                const verdictSum = tally(p.items.map((a) => VERDICT_WORD[stateOf(a).value ?? ""]), Object.values(VERDICT_WORD)).map((s) => s.replace(/ /g, "\u00a0")).join("\u00a0· ");
                const toggle = () =>
                  setOpen((s) => {
                    const next = new Set(s);
                    if (on) next.delete(p.no);
                    else next.add(p.no);
                    return next;
                  });
                return (
                  <tbody key={p.no}>
                    <tr data-no={p.no} className={`prow ${focusNo === p.no ? "focus" : ""}`} onClick={() => !window.getSelection()?.toString() && toggle()}>
                      <td>
                        {/* 누르면 지원자 줄 onClick 으로 올라가 펼침 */}
                        <button type="button" className="ptog" aria-expanded={on}>
                          <ChevronRight size={16} aria-hidden="true" />
                          <span className="mono">{shownNo(p.no)}</span>
                          <span className="nm">{p.name}</span>
                        </button>
                        <span className="hint">·&nbsp;위배&nbsp;후보&nbsp;{p.items.length}건</span>
                      </td>
                      <td>
                        <Kinds xs={p.items.map((a) => a.cat)} w={160} />
                      </td>
                      <td>
                        <Kinds xs={p.items.map((a) => a.lang)} w={120} />
                      </td>
                      <td />
                      {/* 담당자가 펼치기 전에 처리 방식이 갈리는 종류를 미리 봄 */}
                      <td>
                        <div style={{ display: "grid", gap: 4, justifyItems: "start" }}>
                          {(() => {
                            const ks = p.items.map(kindOf).filter((k) => k !== NAME_MATCH);
                            // 건수만 다음 줄로 떨어지지 않게 줄바꿈 없는 공백으로 이음
                            return [...new Set([...KIND_ORDER, ...ks])]
                              .filter((k) => ks.includes(k))
                              .map((k) => (
                                <span key={k} className={k === HAND_MASK ? "tag rtag r-hand" : "hint"}>
                                  {`${k}\u00a0${ks.filter((x) => x === k).length}`}
                                </span>
                              ));
                          })()}
                        </div>
                      </td>
                      <td>
                        {/* 위배가 하나라도 확정된 지원자는 남은 건과 상관없이 감점 대상 */}
                        {badge === "confirm" ? (
                          <span className="badge red pok">위배 확정</span>
                        ) : badge === "done" && (
                          <span className="badge ok pok">
                            <Check size={14} aria-hidden="true" />
                            판정 완료
                          </span>
                        )}
                        <span className="hint">{verdictSum}</span>
                      </td>
                    </tr>
                    {on &&
                      sp.items.map((a) => (
                        <tr key={a.id} className="psub" style={{ animation: "tipin .18s ease-out" }}>
                          <td className="pind">
                            <div className="fcell">
                              <span className="fname2">{a.file}</span>
                              {fileBtns(a)}
                            </div>
                          </td>
                          <td>{a.cat}</td>
                          <td style={{ whiteSpace: "nowrap" }}>{langLabel(a)}</td>
                          <td className="mono" style={{ whiteSpace: "normal" }}>{pageLabel(a)}</td>
                          <td>{a.hand_mask ? <span className="tag rtag r-hand">{kindOf(a)}</span> : kindOf(a)}</td>
                          <td>{judgeCell(a)}</td>
                        </tr>
                      ))}
                  </tbody>
                );
              })}
            </table>
          </div>
        )}
      </div>

      {current && viewing && (
        <Viewer
          ticket={ticket}
          item={current}
          mode={viewing.mode}
          onMode={(m) => setViewing({ id: current.id, mode: m })}
          onClose={() => setViewing(null)}
          onStep={step}
          bar={
            <>
              {judgeCell(current, true)}
              <span className="vw-nav">
                <button className="jbtn" type="button" aria-label="이전 파일" aria-disabled={!attach[at - 1]} onClick={() => step(-1)}>
                  <ChevronLeft size={16} aria-hidden="true" />
                </button>
                {current.name} 파일 {mine.indexOf(current) + 1} / {mine.length}
                <button className="jbtn" type="button" aria-label="다음 파일" aria-disabled={!attach[at + 1]} onClick={() => step(1)}>
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              </span>
            </>
          }
        />
      )}
      {peek && (
        <Viewer
          ticket={ticket}
          item={unreadItem(peek)}
          mode="all"
          onMode={() => {}}
          onClose={() => setPeekId(null)}
          onStep={peekStep}
          unread={peek.why}
          bar={
            <>
              {judgeCell(unreadItem(peek), true)}
              <span className="vw-nav">
                <button className="jbtn" type="button" aria-label="이전 파일" aria-disabled={!peekable[peekAt - 1]} onClick={() => peekStep(-1)}>
                  <ChevronLeft size={16} aria-hidden="true" />
                </button>
                {peek.name} 파일 {peekMine.indexOf(peek) + 1} / {peekMine.length}
                <button className="jbtn" type="button" aria-label="다음 파일" aria-disabled={!peekable[peekAt + 1]} onClick={() => peekStep(1)}>
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              </span>
            </>
          }
        />
      )}
    </>
  );
}
