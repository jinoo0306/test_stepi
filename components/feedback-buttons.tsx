"use client";

import { MessageSquare, ThumbsUp, ThumbsDown } from "lucide-react";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { api, failText, type FeedbackEntry } from "@/lib/api";

// 서버 의견 길이 한도(schemas.py FeedbackUpsertRequest.comment max_length)
const MAX_COMMENT = 1000;

/** 계정 아이디 옆 태그(관리자, 사용 중지) */
export const tagCls = "shrink-0 inline-block px-2 py-0.5 rounded-full border border-[var(--line-strong)] text-[11px] font-normal text-[var(--ink-muted)]";

/** 긴 의견은 세 줄까지 보이고 넘치면 전체 보기. 숨었다가 보일 때도 다시 잼 */
export function Clamp({ text, className = "mt-0.5 text-[var(--ink-muted)]" }: { text: string; className?: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [long, setLong] = useState(false);
  const [full, setFull] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || full) return;
    const ob = new ResizeObserver(() => setLong(el.scrollHeight > el.clientHeight + 1));
    ob.observe(el);
    return () => ob.disconnect();
  }, [full, text]);
  return (
    <>
      <p ref={ref} className={`${className} max-w-[68ch] whitespace-pre-wrap break-words ${full ? "" : "line-clamp-3"}`}>
        {text}
      </p>
      {long && (
        <button type="button" aria-expanded={full} onClick={() => setFull(!full)} className="mt-0.5 text-[13.5px] font-semibold text-[var(--ink)] underline underline-offset-2">
          {full ? "접기" : "전체 보기"}
        </button>
      )}
    </>
  );
}

interface Props {
  jobId: string;
  applicantId: string;
  component: string;
  itemKey?: string;
  initialRating: boolean | null;
  /** 내 피드백에 붙인 의견(ACCT-002) */
  initialComment?: string | null;
  /** 관리자에게만: 다른 계정과 계정 없는 옛 피드백(ACCT-002 FR-009) */
  others?: FeedbackEntry[];
  label?: string;
  size?: "sm" | "md";
  /** 적절함·부적절함 없이 의견 칸만 늘 펼침(종합 의견, ACCT-002 FR-017) */
  commentOnly?: boolean;
  /** 관리자·핵심인재 유사도: 의견 단추·칸 없이 적절함·부적절함만, 종합 의견은 others 만 읽음(ACCT-002 CHG-003) */
  noComment?: boolean;
}

/** 저장된 피드백을 못 불러왔으면(failed) 만들지 않음. 모른 채 저장하면 전에 쓴 의견을 빈 값으로 덮음.
 *  한 번 만든 뒤에는 다시 읽기가 실패해도 남겨 쓰던 글을 지킴 */
export default function FeedbackButtons({ failed = false, ...props }: Props & { failed?: boolean }) {
  const [ready, setReady] = useState(!failed);
  if (!failed && !ready) setReady(true);
  return ready ? <Buttons {...props} /> : null;
}

function Buttons({
  jobId,
  applicantId,
  component,
  itemKey = "",
  initialRating,
  initialComment = null,
  others = [],
  label,
  size = "md",
  commentOnly = false,
  noComment = false,
}: Props) {
  const [rating, setRating] = useState<boolean | null>(initialRating);
  const [comment, setComment] = useState<string>(initialComment ?? "");
  const [draft, setDraft] = useState<string>(initialComment ?? "");
  const [open, setOpen] = useState(false);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const popId = useId();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const dim = size === "sm" ? "h-7 px-2 text-[12.5px]" : "h-8 px-2.5 text-[13px]";
  const iconSize = size === "sm" ? 14 : 16;
  const commentOpen = commentOnly || open;
  const dirty = draft.trim() !== comment;

  // 저장하지 않은 의견이 있으면 새로고침·창 닫기 때 묻고 떠남(화면 안 이동은 칸을 벗어날 때 저장됨)
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // 뒤로 가기처럼 칸이 초점을 잃지 않고 떠나도 쓰던 의견을 저장함. 저장 중이면 그 저장이 보낸 값과 견줌
  const sent = useRef<{ rating: boolean | null; comment: string }>({ rating, comment });
  const latest = useRef({ rating, comment, draft, isPending });
  useEffect(() => {
    latest.current = { rating, comment, draft, isPending };
  });
  useEffect(
    () => () => {
      const { rating: r0, comment: c, draft: d, isPending: busy } = latest.current;
      const r = busy ? sent.current.rating : r0;
      const text = d.trim();
      if (d === c || text === (busy ? sent.current.comment : c)) return;
      void (r === null && !text
        ? api.deleteFeedback(jobId, applicantId, component, itemKey)
        : api.upsertFeedback(jobId, applicantId, { component, item_key: itemKey, rating: r, comment: text || null })
      ).catch(() => {});
    },
    [jobId, applicantId, component, itemKey],
  );

  // 평가와 의견을 한 건으로 저장. 둘 다 비면 지움(서버는 둘 다 빈 저장을 422 로 거절)
  const save = (nextRating: boolean | null, nextComment: string, after?: () => void) => {
    setError(null);
    sent.current = { rating: nextRating, comment: nextComment };
    startTransition(async () => {
      try {
        if (nextRating === null && !nextComment) {
          if (rating !== null || comment) await api.deleteFeedback(jobId, applicantId, component, itemKey);
        } else {
          await api.upsertFeedback(jobId, applicantId, {
            component,
            item_key: itemKey,
            rating: nextRating,
            comment: nextComment || null,
          });
        }
        setRating(nextRating);
        setComment(nextComment);
        // 리뷰 모아 보기가 새로고침 없이 다시 읽음(ACCT-002 AC-041)
        window.dispatchEvent(new Event("feedback-saved"));
        after?.();
      } catch (e) {
        setError(failText(e, "저장하지 못하였습니다."));
      }
    });
  };

  // 쓰던 의견이 있으면 같이 저장함. 같은 단추를 다시 누르면 평가만 뺌. 부적절함을 새로 누르면 의견 칸을 펼침
  const pick = (next: boolean) => {
    const text = draft.trim();
    if (rating === next) return save(null, text, () => setDraft(text));
    save(next, text, () => {
      setDraft(text);
      if (next === false && !noComment) {
        setOpen(true);
        requestAnimationFrame(() => textRef.current?.focus());
      }
    });
  };

  // 의견 칸을 벗어나거나 닫을 때 바뀐 글을 저장함
  const flush = () => {
    const text = draft.trim();
    if (text !== comment) save(rating, text, () => setDraft(text));
  };

  const toggle = () => {
    if (open) flush();
    setOpen(!open);
    if (!open) requestAnimationFrame(() => textRef.current?.focus());
  };
  // 부품 안 단추를 누를 때 의견 칸이 초점을 잃지 않게 해 저장이 두 번 겹치지 않게 함
  const keepFocus = (e: React.MouseEvent) => e.preventDefault();

  const baseBtn = `${dim} inline-flex items-center gap-1.5 whitespace-nowrap rounded-[2px] border transition disabled:opacity-50`;
  const idleBtn = "border-[var(--line-strong)] text-[var(--ink-muted)] hover:bg-[var(--bg-2)]";

  // 판정은 줄 오른쪽 한 열에 아이콘과 글자로. 종합 의견 카드만 긴 글을 세 줄로 접음
  const rows = (list: FeedbackEntry[]) => (
    <ul className="divide-y divide-[var(--line)]">
      {list.map((o) => (
        <li key={o.account} className="py-2.5 first:pt-0 last:pb-0 text-[14.5px] leading-[1.6]">
          <div className="flex items-start justify-between gap-3">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold text-[var(--ink)]">
              <span className="break-all" translate="no">{o.account || "계정 없음"}</span>
              {o.account_role === "admin" && <span className={tagCls}>관리자</span>}
              {o.account_status === "disabled" && <span className={tagCls}>사용 중지</span>}
            </span>
            {o.rating !== null && (
              <span className={`inline-flex shrink-0 items-center gap-1 ${o.rating ? "text-[var(--good)]" : "text-[var(--bad)]"}`}>
                {o.rating ? <ThumbsUp size={14} aria-hidden="true" /> : <ThumbsDown size={14} aria-hidden="true" />}
                {o.rating ? "적절함" : "부적절함"}
              </span>
            )}
          </div>
          {o.comment &&
            (commentOnly ? (
              <Clamp text={o.comment} />
            ) : (
              <p className="mt-0.5 max-w-[68ch] text-[var(--ink-muted)] whitespace-pre-wrap break-words">{o.comment}</p>
            ))}
        </li>
      ))}
    </ul>
  );
  // 리뷰어를 위에, 관리자 옛 글과 계정 없는 줄은 접어 둠. 리뷰어 줄이 없으면 펼친 채로(ACCT-002 CHG-005)
  // 역할을 받지 못했으면(옛 서버 응답, 계정 없는 로그인) 묶지 않고 전처럼 한 목록
  const grouped = others.some((o) => o.account_role != null);
  const reviewers = others.filter((o) => o.account_role === "reviewer");
  const rest = others.filter((o) => o.account_role !== "reviewer");
  const othersList = !grouped ? (
    rows(others)
  ) : (
    <>
      {/* 종합 의견 카드는 제목 옆에 리뷰어 수가 있어 묶음 이름을 되풀이하지 않음 */}
      {reviewers.length > 0 && rest.length > 0 && !commentOnly && (
        <div className="mb-2 text-[13px] text-[var(--ink-muted)] tabular-nums">리뷰어 {reviewers.length}</div>
      )}
      {rows(reviewers)}
      {rest.length > 0 && (
        <details open={reviewers.length === 0} className={reviewers.length > 0 ? "mt-2.5 border-t border-[var(--line)] pt-2.5" : ""}>
          <summary className="cursor-pointer text-[13px] text-[var(--ink-muted)] tabular-nums">그 밖의 계정 {rest.length}</summary>
          <div className="mt-2.5">{rows(rest)}</div>
        </details>
      )}
    </>
  );
  // 다른 계정 단추와 창 머리에 붙이는 적절함·부적절함 수(보이는 줄 전부를 셈, 없는 쪽은 안 그림)
  const up = others.filter((o) => o.rating === true).length;
  const down = others.filter((o) => o.rating === false).length;
  const tally = (
    <>
      {up > 0 && (
        <span className="inline-flex items-center gap-0.5 text-[var(--good)]">
          <ThumbsUp size={13} aria-hidden="true" />
          {up}
        </span>
      )}
      {down > 0 && (
        <span className="inline-flex items-center gap-0.5 text-[var(--bad)]">
          <ThumbsDown size={13} aria-hidden="true" />
          {down}
        </span>
      )}
    </>
  );

  // 관리자의 종합 의견 카드: 리뷰어들의 의견을 카드 안에 바로 보임
  if (noComment && commentOnly) return othersList;

  return (
    <div className={commentOnly ? "w-full" : "flex flex-col items-end gap-2"}>
      <div className="flex items-center gap-1.5">
        {label && (
          <span className="text-[11px] uppercase tracking-wider text-[var(--ink-muted)] mr-1">
            {label}
          </span>
        )}
        {!commentOnly && (
          <>
            <button
              type="button"
              aria-pressed={rating === true}
              onMouseDown={keepFocus}
              onClick={() => pick(true)}
              disabled={isPending}
              className={`${baseBtn} ${
                rating === true ? "bg-[var(--good)]/12 border-[var(--good)] text-[var(--good)]" : idleBtn
              }`}
            >
              <ThumbsUp size={iconSize} strokeWidth={1.8} aria-hidden="true" />
              적절함
            </button>
            <button
              type="button"
              aria-pressed={rating === false}
              onMouseDown={keepFocus}
              onClick={() => pick(false)}
              disabled={isPending}
              className={`${baseBtn} ${
                rating === false ? "bg-[var(--bad)]/10 border-[var(--bad)] text-[var(--bad)]" : idleBtn
              }`}
            >
              <ThumbsDown size={iconSize} strokeWidth={1.8} aria-hidden="true" />
              부적절함
            </button>
            {!noComment && <button
              type="button"
              aria-expanded={open}
              aria-controls={`${popId}-t`}
              onMouseDown={keepFocus}
              onClick={toggle}
              disabled={isPending}
              title={comment || "의견 쓰기"}
              className={`${baseBtn} ${comment ? "border-[var(--ink)] text-[var(--ink)]" : idleBtn}`}
            >
              <MessageSquare size={iconSize} strokeWidth={1.8} aria-hidden="true" />
              의견
            </button>}
          </>
        )}
        {others.length > 0 && (
          <>
            <button
              type="button"
              popoverTarget={`${popId}-o`}
              aria-label={`다른 계정 ${others.length}${up ? `, 적절함 ${up}` : ""}${down ? `, 부적절함 ${down}` : ""}`}
              className={`${baseBtn} ${idleBtn} tabular-nums`}
            >
              다른 계정 {others.length}
              {(up > 0 || down > 0) && <span aria-hidden="true" className="h-3.5 border-l border-[var(--line-strong)]" />}
              {tally}
            </button>
            <div id={`${popId}-o`} popover="auto" aria-labelledby={`${popId}-oh`} className="panel m-auto w-[min(560px,90vw)] max-h-[70vh] overflow-auto p-5">
              <div className="mb-3 flex items-center justify-between gap-3 text-[14px] font-semibold text-[var(--ink)]">
                <span id={`${popId}-oh`}>다른 계정의 피드백</span>
                <span className="inline-flex items-center gap-2 tabular-nums">{tally}</span>
              </div>
              {othersList}
            </div>
          </>
        )}
      </div>
      {error && <p role="alert" className={`${commentOnly ? "" : "max-w-[260px] text-balance text-right "}text-[12.5px] leading-[1.6] text-[var(--bad)]`}>{error}</p>}
      {/* 의견 칸: 부적절함을 누르거나 의견 단추로 펼침. 칸을 벗어나거나 닫으면 저장함 */}
      {commentOpen && (
        <div className={commentOnly ? "w-full" : "w-[min(420px,80vw)]"}>
          <textarea
            id={`${popId}-t`}
            ref={textRef}
            value={draft}
            maxLength={MAX_COMMENT}
            rows={commentOnly ? 4 : 3}
            aria-label="의견 (선택, 1,000자 이내)"
            placeholder={rating === false ? "어떤 점이 부적절한지 적어 주십시오." : "의견 (선택, 1,000자 이내)"}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={flush}
            className="w-full rounded-md border border-[var(--line-strong)] p-2.5 text-[14.5px] leading-[1.6]"
          />
          <div className="mt-2 flex items-center justify-end gap-2">
            <span className={`mr-auto text-[12.5px] tabular-nums ${draft.length >= MAX_COMMENT ? "text-[var(--bad)] font-bold" : "text-[var(--ink-muted)]"}`}>
              {draft.length} / {MAX_COMMENT}자
            </span>
            <button
              type="button"
              onMouseDown={keepFocus}
              disabled={isPending || !dirty}
              onClick={() => {
                const text = draft.trim();
                save(rating, text, () => {
                  setDraft(text);
                  if (!commentOnly) setOpen(false);
                });
              }}
              className="btn-primary"
            >
              저장
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
