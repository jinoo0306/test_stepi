"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X, ChevronDown, ChevronRight, Minus } from "lucide-react";
import {
  type AxisResult,
  type ItemResult,
  type Evidence,
  type Verdict,
  evidenceFor,
  formatScore100,
  formatAxisScore,
  TALENT_SCORE_DISPLAY_MAX,
} from "@/lib/talent-evaluation";
import { useFocusTrap } from "@/lib/use-focus-trap";

/**
 * 인재상 하나의 문항별 판정과 근거를 보여주는 오른쪽 패널.
 *
 * --- 왜 패널인가 ---
 *    "점수는 왠만하면 다 근거가 있어야 한다"가 이 기능의 목적임.
 *    점수만 크게 띄우고 근거를 감추면 만들 이유가 없음. 목록을 뒤에 남겨 두고
 *    오른쪽에서 밀려 나오므로, 인재상을 이어서 눌러 비교할 수 있음
 *
 * --- createPortal 이 필요한 이유 ---
 *    sidebar.tsx 의 <aside> 가 md:sticky 라 자체 stacking context 를 만듦.
 *    그 안에서 z-50 을 줘도 사이드바 내부에서만 통하고, layout.tsx 에서
 *    <main> 이 <aside> 뒤에 오므로 본문 글자가 패널 위로 올라옴.
 *    talent-select-modal.tsx 가 같은 이유로 포털을 씀
 *
 * --- N(판정 불가) 를 따로 묶어 접는 이유 ---
 *    N 은 분모에서 빠짐. 미충족이 아니라 판정 자체를 못 한 것임.
 *    줄이 많으면 실제로 봐야 할 미충족이 묻히므로 맨 뒤에 회색으로 묶고 접을 수 있게 함
 */

const VERDICT_LABEL = { O: "충족", X: "미충족", N: "판정 불가" } as const;
const VERDICT_GROUPS = [["O", "충족"], ["X", "미충족"], ["U", "확인되지 않음"], ["N", "판정 불가"]] as const;

export default function TalentEvidenceDrawer({
  axis,
  applicantId,
  onReport,
  onOverride,
  overrideError,
  focusItemId,
  onClose,
}: {
  axis: AxisResult;
  applicantId: string;
  /** "판정 틀림" 을 누르고 취소함 */
  onReport?: (item: ItemResult, reported: boolean) => void;
  /** 담당자가 판정을 바꿈. null 은 되돌리기 */
  onOverride?: (item: ItemResult, verdict: Verdict | null) => void;
  /** 판정 바꾸기가 실패한 문항과 까닭 */
  overrideError?: { itemId: string; text: string } | null;
  /** 처음부터 펼쳐 보일 문항(분석 결과 질문의 근거) */
  focusItemId?: string | null;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  // 펼쳐 놓은 문항. 여러 개를 동시에 열어 비교할 수 있어야 함
  const [open, setOpen] = useState<string[]>(focusItemId ? [focusItemId] : []);
  // 사유를 바로 읽게 처음엔 펼쳐 둠
  const [showN, setShowN] = useState(true);

  const toggle = useCallback((id: string) => {
    setOpen((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }, []);

  // Esc 로 닫기
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // 초점을 패널 안에 가두고, 닫힐 때 눌렀던 자리로 돌려줌
  useFocusTrap(dialogRef);

  useEffect(() => {
    if (focusItemId) dialogRef.current?.querySelector(`[data-item="${CSS.escape(focusItemId)}"]`)?.scrollIntoView({ block: "start" });
  }, [focusItemId]);

  // 패널이 떠 있는 동안 뒤쪽 페이지 스크롤을 잠금
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  if (typeof document === "undefined") return null;

  const row = (item: ItemResult) => (
    <ItemRow
      item={item}
      applicantId={applicantId}
      onReport={onReport}
      onOverride={onOverride}
      overrideError={overrideError?.itemId === item.item_id ? overrideError.text : null}
      open={open.includes(item.item_id)}
      onToggle={() => toggle(item.item_id)}
    />
  );

  return createPortal(
    <>
      <style>{`
        @keyframes stepi-drawer-slide {
          from { transform: translateX(100%); }
          to   { transform: translateX(0); }
        }
        @media (prefers-reduced-motion: reduce){
          .stepi-drawer-slide { animation: none !important; }
        }
      `}</style>

      {/* 배경: 클릭하면 닫힘 */}
      <div
        className="fixed inset-0 z-50 flex justify-end bg-[rgba(27,26,64,0.32)]"
        onClick={onClose}
      >
        {/* 본체: 배경 클릭이 여기까지 번지지 않게 막음 */}
        <div
          ref={dialogRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label={`${axis.axis} 판정 근거`}
          onClick={(e) => e.stopPropagation()}
          className="stepi-drawer-slide flex h-full w-full max-w-[560px] flex-col bg-[var(--paper)] shadow-[-12px_0_40px_rgba(27,26,64,0.28)] outline-none"
          style={{ animation: "stepi-drawer-slide 0.22s cubic-bezier(0.22,0.68,0.28,1) both" }}
        >
          {/* --- 머리 --- */}
          <div className="shrink-0 border-b border-[var(--line)] px-5 pt-4 pb-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="min-w-0 truncate text-[18.5px] font-bold text-[var(--ink)]">{axis.axis}</h3>

                </div>
                <p className="mt-1 text-[13.5px] text-[var(--ink-muted)] tabular-nums">
                  충족 {axis.o_count} · 미충족 {axis.x_count - (axis.unfound_count ?? 0)}
                  {axis.unfound_count !== undefined && ` · 확인되지 않음 ${axis.unfound_count}`} · 판정 불가 {axis.n_count}
                </p>
              </div>
              <div className="flex shrink-0 items-start gap-3">
                <div className="text-right">
                  <div className="serif text-[22.5px] leading-none tabular-nums text-[var(--ink)]">
                    {formatAxisScore(axis)}
                    {axis.score !== null && (
                      <span className="ml-1 text-[14.5px] text-[var(--ink-soft)]">
                        / {TALENT_SCORE_DISPLAY_MAX}
                      </span>
                    )}
                  </div>
                </div>
                <button
                  onClick={onClose}
                  aria-label="닫기"
                  className="mt-0.5 rounded p-1 text-[var(--ink-muted)] transition hover:bg-[var(--bg-2)] hover:text-[var(--ink)]"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* 점수가 왜 이 값인지 한 줄로 밝힘. 소수점이 붙은 이유가 여기 있음 */}
            <p className="mt-2.5 text-[13px] leading-[1.6] text-[var(--ink-muted)]">
              {axis.unconfirmed
                ? "지원서에서 충족을 확인한 문항이 없어 점수를 산출하지 않았습니다."
                : axis.score_basis === null
                ? "이 인재상에 판정이 끝나지 않은 문항이 있어 점수를 산출하지 않았습니다."
                : axis.score === null
                ? "판정 가능한 문항이 없어 점수를 산출하지 못하였습니다."
                : axis.score_basis === "mix"
                ? `문항 ${axis.items.length}개 중 ${axis.o_count}개를 충족하였습니다. 충족한 문항 수와 이 인재상의 판정을 마친 지원자 ${axis.peer_count}명 중 순위를 함께 반영하여 ${formatScore100(axis.score)}점입니다.`
                : axis.score_basis === "count"
                ? `문항 ${axis.items.length}개 중 ${axis.o_count}개를 충족하였습니다. 이 인재상의 판정을 마친 지원자가 5명 미만이어서 충족한 문항 수로만 계산한 점수는 ${formatScore100(axis.score)}점입니다.`
                : axis.n_count > 0
                  ? `문항 ${axis.items.length}개 중 판정할 수 없는 ${axis.n_count}개는 계산에서 제외하였습니다. 나머지 ${axis.effective_total}개 중 ${axis.o_count}개를 충족하여 ${formatScore100(axis.score)}점입니다.`
                  : `문항 ${axis.items.length}개 중 ${axis.o_count}개를 충족하여 ${formatScore100(axis.score)}점입니다.`}
            </p>

            {!axis.defined && (
              <p className="mt-1.5 text-[13px] leading-[1.6] text-[var(--ink-soft)]">
                이 인재상은 문항표가 없어 아래 문항을 예시로 표시합니다.
              </p>
            )}
          </div>

          {/* --- 문항 목록: 서버 판정에 사용된 근거를 표시함 --- */}
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
            <div className="space-y-4">
              {VERDICT_GROUPS.map(([v, label]) => {
                const items = axis.items.filter((i) => (i.unfound ? "U" : i.verdict) === v);
                if (items.length === 0) return null;
                const fold = v === "N";
                const head = (
                  <>
                    <span className="shrink-0 font-semibold text-[var(--ink)]">{label}</span>
                    <span className="h-px flex-1 bg-[var(--line-strong)]" />
                    <span className="shrink-0 tabular-nums text-[var(--ink-muted)]">{items.length}개</span>
                    {fold && (showN ? <ChevronDown size={15} className="shrink-0 text-[var(--ink-soft)]" /> : <ChevronRight size={15} className="shrink-0 text-[var(--ink-soft)]" />)}
                  </>
                );
                return (
                  <section key={v}>
                    {fold ? (
                      <button
                        type="button"
                        onClick={() => setShowN((x) => !x)}
                        aria-expanded={showN}
                        className="flex w-full items-center gap-2.5 rounded px-1 py-1 text-left text-[13.5px] transition hover:bg-[var(--bg-2)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--secondary)]"
                      >
                        {head}
                      </button>
                    ) : (
                      <h4 className="flex items-center gap-2.5 px-1 py-1 text-[13.5px]">{head}</h4>
                    )}
                    {(!fold || showN) && (
                      <ul>
                        {groupByLadder(items).map((g) =>
                          g.ladder ? (
                            // 계단 문항은 한 덩어리로 묶음. 흩어 놓으면 각각 다른 근거인 줄로 읽힘
                            <li key={g.items[0].item_id}>
                              <div className="my-1 rounded-lg border border-[var(--line)] px-2.5 pt-2 pb-1">
                                <div className="mb-1 px-1 text-[12px] font-medium tracking-wide text-[var(--ink-soft)]">
                                  {g.ladder} 단계
                                </div>
                                <ul>
                                  {g.items.map((item) => (
                                    <li key={item.item_id}>{row(item)}</li>
                                  ))}
                                </ul>
                              </div>
                            </li>
                          ) : (
                            g.items.map((item) => <li key={item.item_id}>{row(item)}</li>)
                          ),
                        )}
                      </ul>
                    )}
                  </section>
                );
              })}
            </div>
          </div>

        </div>
      </div>
    </>,
    document.body,
  );
}

/** 계단(ladder) 이 같은 문항끼리 묶음. 원래 순서는 유지함 */
function groupByLadder(items: ItemResult[]): Array<{ ladder: string | null; items: ItemResult[] }> {
  const out: Array<{ ladder: string | null; items: ItemResult[] }> = [];
  for (const item of items) {
    const group = item.ladder ? item.ladder.split("-")[0] : null;
    const last = out[out.length - 1];
    if (group && last && last.ladder === group) {
      last.items.push(item);
    } else {
      out.push({ ladder: group, items: [item] });
    }
  }
  return out;
}

/** 판정 표시. 테두리 없이 글자만, O 초록 · X 적색, N 은 회색 줄표 */
function VerdictBadge({ verdict: given, unfound }: { verdict: ItemResult["verdict"]; unfound?: boolean }) {
  // 확인되지 않음은 붉은 X 로 그리면 불합격처럼 읽혀 판정 불가와 같은 회색 줄로 그림
  const verdict = unfound ? "N" : given;
  const style =
    verdict === "O"
      ? "text-[var(--good)]"
      : verdict === "X"
        ? "text-[var(--bad)]"
        : "text-[var(--ink-muted)]";
  return (
    // role 없는 span 의 aria-label 은 스크린리더가 무시하고 "O" 를 그대로 읽음
    <span
      role="img"
      aria-label={unfound ? "확인되지 않음" : verdict === "O" ? "충족" : verdict === "X" ? "미충족" : "판정 불가"}
      className={`mt-[1px] inline-flex h-[21px] w-[21px] shrink-0 items-center justify-center text-[16px] font-extrabold ${style}`}
    >
      {verdict === "N" ? <Minus size={16} strokeWidth={2.5} aria-hidden="true" /> : <span aria-hidden="true">{verdict}</span>}
    </span>
  );
}

function ItemRow({
  item,
  applicantId,
  onReport,
  onOverride,
  overrideError,
  open,
  onToggle,
}: {
  item: ItemResult;
  applicantId: string;
  onReport?: (item: ItemResult, reported: boolean) => void;
  onOverride?: (item: ItemResult, verdict: Verdict | null) => void;
  overrideError: string | null;
  open: boolean;
  onToggle: () => void;
}) {
  const review = item.flags.includes("judgment_boundary");
  const pending = item.judged_by === "pending";
  // 판정 불가는 펼치지 않아도 왜 못 했는지 보이게 사유를 줄에 적음
  const why = item.verdict === "N" ? item.reason : null;
  const meta = why || pending || item.overridden || item.reported || review || item.flags.includes("date_calc") || item.flags.includes("data_sparse");
  // 근거는 펼칠 때만 만듦. 34유형 전부를 미리 만들면 대부분 버려짐
  const evidence = useMemo(
    () => (open ? evidenceFor(applicantId, item) : []),
    [open, applicantId, item],
  );
  return (
    <div data-item={item.item_id} className="border-b border-[var(--line)] last:border-b-0">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-start gap-2.5 rounded px-1 py-1.5 text-left transition hover:bg-[var(--bg-2)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--secondary)]"
      >
        <VerdictBadge verdict={item.verdict} unfound={item.unfound} />
        <span className="min-w-0 flex-1">
          <span className="block text-[14.5px] leading-[1.55] text-[var(--ink)]">{item.question}</span>
          {meta && (
            <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-[var(--ink-soft)]">
              {why && <span>{why}</span>}
              {pending && !item.overridden && <span>판정 대기</span>}
              {item.overridden && <span className="font-semibold text-[var(--ink)]">담당자 변경 (AI 판정 {VERDICT_LABEL[item.ai_verdict ?? "N"]})</span>}
              {item.reported && <span className="text-[var(--bad)]">판정 틀림</span>}
              {review && <span className="text-[var(--secondary-2)]">검토 권장</span>}
              {item.flags.includes("date_calc") && <span>날짜 계산</span>}
              {item.flags.includes("data_sparse") && <span>자료 부족</span>}
            </span>
          )}
        </span>
        {open ? (
          <ChevronDown size={15} className="mt-1 shrink-0 text-[var(--ink-soft)]" />
        ) : (
          <ChevronRight size={15} className="mt-1 shrink-0 text-[var(--ink-soft)]" />
        )}
      </button>

      {open && (
        <div className="space-y-3 pb-3.5 pl-[31px] pr-1">
          <Field label="판정 규칙">
            <p className="text-[13.5px] leading-[1.65] text-[var(--ink-2)]">{item.rule}</p>
          </Field>

          {item.verdict === "N" && item.judged_by !== "pending" && (
            <Field label="판정 불가">
              {item.reason && <p className="text-[13.5px] leading-[1.65] text-[var(--ink-2)]">{item.reason}</p>}
              <p className="mt-1 text-[12.5px] leading-[1.6] text-[var(--secondary-2)]">
                점수 계산에서 제외되었습니다.
              </p>
            </Field>
          )}

          {evidence.length > 0 && (
            <Field label="근거">
              <ul className="space-y-2.5">
                {evidence.map((ev, i) => (
                  <li key={i}>
                    <EvidenceView ev={ev} />
                  </li>
                ))}
              </ul>
            </Field>
          )}

          {item.verdict === "X" && !item.overridden && (
            <Field label="판정">
              <p className="text-[13.5px] leading-[1.65] text-[var(--ink-2)]">
                조건을 충족하는 근거를 찾지 못하였습니다.
              </p>
            </Field>
          )}

          {item.x_example && (
            <Field label="미충족 예시">
              <p className="text-[13.5px] leading-[1.65] text-[var(--ink-muted)]">{item.x_example}</p>
            </Field>
          )}

          {item.judged_by === "ai" && (onOverride || onReport) && (
            <Field label="판정 바꾸기">
              <div className="flex flex-wrap gap-1.5">
                {onOverride && (["O", "X", "N"] as const).map((v) => {
                  const on = !!item.overridden && item.verdict === v;
                  return (
                    <button
                      key={v}
                      type="button"
                      aria-pressed={on}
                      onClick={() => onOverride(item, on ? null : v)}
                      className={`rounded border px-2.5 py-1 text-[12.5px] transition hover:bg-[var(--bg-2)] ${
                        on ? "border-[var(--ink)] font-semibold text-[var(--ink)]" : "border-[var(--line-strong)] text-[var(--ink-muted)]"
                      }`}
                    >
                      {VERDICT_LABEL[v]}
                    </button>
                  );
                })}
                {onReport && (
                  <button
                    type="button"
                    aria-pressed={!!item.reported}
                    onClick={() => onReport(item, !item.reported)}
                    className={`rounded border px-2.5 py-1 text-[12.5px] transition hover:bg-[var(--bg-2)] ${
                      item.reported ? "border-[var(--bad)] font-semibold text-[var(--bad)]" : "border-[var(--line-strong)] text-[var(--ink-muted)]"
                    }`}
                  >
                    판정 틀림
                  </button>
                )}
                {onOverride && item.overridden && (
                  <button
                    type="button"
                    onClick={() => onOverride(item, null)}
                    className="rounded px-2.5 py-1 text-[12.5px] text-[var(--ink-muted)] underline transition hover:text-[var(--ink)]"
                  >
                    AI 판정으로 되돌리기
                  </button>
                )}
              </div>
              {overrideError && <p role="alert" className="mt-1.5 text-[12.5px] leading-[1.6] text-[var(--bad)]">{overrideError}</p>}
            </Field>
          )}
        </div>
      )}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1 text-[11.5px] uppercase tracking-wide text-[var(--ink-muted)]">{label}</div>
      {children}
    </div>
  );
}

/** 인용 근거 이름표. 지원정보 엑셀 머리글의 묶음 이름(백엔드 talent_ai_judge._TABLES)과 같음 */
const EV_LABEL: Record<Evidence["type"], string> = {
  education: "학력", career: "경력", paper: "논문", papers: "논문", essay: "자기소개서",
  certificates: "자격증", languages: "공인 외국어시험", projects: "연구과제 참여",
  books: "저서 및 기타", theses: "학위논문", skills: "경력사항과 보유기술",
};

/**
 * 근거는 종류마다 다르게 보여줌.
 * 자소서 인용은 papers-section.tsx 의 관례를 그대로 따름
 * (좌측 세로선 + italic + 곡선 따옴표).
 */
function EvidenceView({ ev }: { ev: Evidence }) {
  if (ev.type === "essay") {
    return (
      <div>
        <p className="border-l-2 border-[var(--line-strong)] pl-2.5 text-[13.5px] italic leading-[1.7] text-[var(--ink-muted)]">
          “{ev.quote}”
        </p>
        <p className="mt-1 pl-2.5 text-[12px] text-[var(--ink-soft)]">
          자기소개서 {ev.essay_index != null && `${ev.essay_index}번 `}{ev.question && `· ${ev.question}`}
        </p>
      </div>
    );
  }

  if (ev.quote) {
    // AI 판정이 댄 학력·경력·논문·그 밖의 지원정보 줄
    return (
      <div className="rounded border border-[var(--line)] px-2.5 py-2">
        <p className="text-[13.5px] leading-[1.55] text-[var(--ink)]">{ev.quote}</p>
        <p className="mt-1 text-[12px] text-[var(--ink-soft)]">{EV_LABEL[ev.type]}</p>
      </div>
    );
  }

  if (ev.type === "paper") {
    return (
      <div className="rounded border border-[var(--line)] px-2.5 py-2">
        <div className="flex items-start justify-between gap-2">
          <p className="text-[13.5px] leading-[1.55] text-[var(--ink)]">{ev.title}</p>
          {ev.match_status !== "matched" && (
            // 자기보고 서지 메타일 뿐 원문으로 확인된 게 아님. 1022건 중 1010건이 여기 해당함
            <span className="shrink-0 rounded-full border border-[var(--line-strong)] px-1.5 py-[1px] text-[11.5px] text-[var(--ink-soft)]">
              미검증
            </span>
          )}
        </div>
        <p className="mt-1 text-[12px] text-[var(--ink-soft)] tabular-nums">
          {ev.journal} · {ev.year} · 저자 {ev.author_order}
        </p>
      </div>
    );
  }

  if (ev.type === "career") {
    return (
      <div className="rounded border border-[var(--line)] px-2.5 py-2">
        <p className="text-[13.5px] leading-[1.55] text-[var(--ink)]">
          {ev.company} {ev.title_text && <span className="text-[var(--ink-muted)]">{ev.title_text}</span>}
        </p>
        <p className="mt-1 text-[12px] text-[var(--ink-soft)] tabular-nums">{ev.period_text}</p>
      </div>
    );
  }

  return (
    <div className="rounded border border-[var(--line)] px-2.5 py-2">
      <p className="text-[13.5px] leading-[1.55] text-[var(--ink)]">
        {ev.school}
        {ev.degree && <span className="ml-1.5 text-[var(--ink-muted)]">{ev.degree}</span>}
        {ev.status && <span className="ml-1.5 text-[var(--ink-soft)]">{ev.status}</span>}
      </p>
      <p className="mt-1 whitespace-pre-line text-[12px] leading-[1.6] text-[var(--ink-soft)]">
        {ev.major_field ?? ev.major}
      </p>
      <p className="mt-1 text-[12px] text-[var(--ink-soft)] tabular-nums">{ev.period_text}</p>
    </div>
  );
}
