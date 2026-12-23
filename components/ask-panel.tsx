"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, BotMessageSquare, Crosshair, Send, X } from "lucide-react";
import { api, ApiError, failText, type AskCitation } from "@/lib/api";
import { showSource } from "@/lib/show-source";

// 결과 조회 간격(ms). 답 제한 시간은 서버(ASK_TIMEOUT_SECONDS)가 정함
const POLL_MS = 2000;
// 질문 글자 수 한도. 서버 ASK_MAX_QUESTION_CHARS 와 같은 값(넘으면 서버가 400)
const MAX_CHARS = 500;
// 추천 질문(임시값, CHAT-001 FR-011)
const SUGGESTIONS = ["직무 적합도가 가장 낮은 축의 근거는?", "면접에서 더 확인할 점은?", "인재상 O 판정 근거는?"];

const SECTION_NAMES: Record<string, string> = {
  profile: "기본 정보",
  summary: "종합 요약",
  dept_fit: "직군 적합도",
  interview: "추천 면접 질문",
  talent: "인재상 유형",
  edu_career: "학력 · 이력",
};
const sectionName = (s: string) =>
  s.startsWith("job_fit:") ? `직무 적합도 ${s.slice(8)}` : (SECTION_NAMES[s] ?? s);

type Turn = { question: string; answer?: string; citations?: AskCitation[]; error?: string };

/** 지원자 한 명의 분석 결과에 묻고 답 받기(CHAT-001). 오른쪽 아래 카드. 대화는 이 화면 상태에만 있음 */
export default function AskPanel({ jobId, applicantId }: { jobId: string; applicantId: string }) {
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  // 문장을 펼친 근거 칩(문답 번호-근거 번호)과, 그 칸이 화면에 없을 때의 표시
  const [shown, setShown] = useState<string | null>(null);
  const [missing, setMissing] = useState<string | null>(null);
  const fab = useRef<HTMLButtonElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const opened = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    if (!open && opened.current) fab.current?.focus();
    opened.current ||= open;
  }, [open]);
  useEffect(() => {
    body.current?.scrollTo({ top: body.current.scrollHeight });
  }, [turns, open]);
  useEffect(() => {
    body.current?.querySelector("[data-ask-open]")?.scrollIntoView({ block: "nearest" });
  }, [shown]);

  const update = (i: number, patch: Partial<Turn>) =>
    alive.current && setTurns((prev) => prev.map((t, j) => (j === i ? { ...t, ...patch } : t)));

  const submit = async (raw: string) => {
    const question = raw.trim();
    if (busy || !question) return;
    const history = turns.flatMap((t) => (t.answer ? [{ question: t.question, answer: t.answer }] : []));
    const i = turns.length;
    setTurns([...turns, { question }]);
    setText("");
    setBusy(true);
    try {
      const { task_id } = await api.ask(jobId, applicantId, question, history);
      while (alive.current) {
        await new Promise((r) => setTimeout(r, POLL_MS));
        // 망 오류·502·504 는 다음 조회 때 다시 하고 그 밖 실패는 끝냄(제한 시간은 서버 503 이 정함)
        const res = await api.askResult(jobId, applicantId, task_id).catch((e) => {
          if (e instanceof ApiError && e.status !== 502 && e.status !== 504) throw e;
          return null;
        });
        if (res?.status === "done") {
          update(i, { answer: res.answer, citations: res.citations });
          break;
        }
      }
    } catch (e) {
      update(i, { error: failText(e, "질문에 실패하였습니다.") });
    } finally {
      if (alive.current) setBusy(false);
    }
  };

  if (!open)
    return (
      <button
        ref={fab}
        type="button"
        data-print-hide
        aria-label="분석 결과 질문"
        onClick={() => setOpen(true)}
        className="group fixed right-[16px] bottom-[28px] z-30 inline-flex items-center justify-center w-[64px] h-[64px] rounded-full bg-[var(--primary)] text-white shadow-[0_6px_20px_rgba(27,26,64,0.28)]"
      >
        <BotMessageSquare size={28} />
        {/* 아이콘만 있어 마우스를 올리거나 키보드로 오면 이름을 보임 */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-full top-1/2 -translate-y-1/2 mr-[14px] whitespace-nowrap px-[14px] py-[9px] rounded-[8px] bg-[var(--ink)] text-[15px] font-bold opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
        >
          분석 결과 질문
        </span>
      </button>
    );

  return (
    <div
      role="dialog"
      aria-label="분석 결과 질문"
      data-print-hide
      onKeyDown={(e) => e.key === "Escape" && !e.nativeEvent.isComposing && setOpen(false)}
      className="fixed right-[16px] bottom-[28px] z-30 flex flex-col w-[420px] h-[620px] max-w-[calc(100vw-48px)] max-h-[calc(100vh-56px)] bg-[var(--paper)] border border-[var(--line-strong)] rounded-[10px] shadow-[0_12px_40px_rgba(27,26,64,0.28)] overflow-hidden"
    >
      <div className="shrink-0 flex items-start justify-between gap-3 px-[20px] pt-[16px] pb-[14px] bg-[var(--primary)] text-white">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <BotMessageSquare size={20} />
            <h2 className="text-[18px] font-bold tracking-[-0.012em]">분석 결과 질문</h2>
          </div>
          <p className="mt-1.5 text-[13.5px] text-white/80 break-keep">
            <b className="text-white tabular-nums">{applicantId}</b>의 분석 결과에 있는 문장을 근거로 답합니다.
          </p>
        </div>
        <button type="button" aria-label="닫기" onClick={() => setOpen(false)} className="mt-0.5 p-1 text-white focus-visible:outline-white">
          <X size={18} />
        </button>
      </div>

      {/* 읽기 프로그램 알림 자리는 미리 있어야 읽힘 */}
      <p className="sr-only" aria-live="polite">
        {busy ? "답을 만드는 중입니다." : ""}
      </p>
      <div ref={body} className="flex-1 overflow-auto px-[20px] py-[18px]">
        {turns.length === 0 ? (
          <>
            <p className="text-[15px] leading-[1.7] text-[var(--ink-muted)]">이 지원자의 분석 결과에 대해 물어보세요.</p>
            <div className="mt-3.5 flex flex-col items-start gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => void submit(s)}
                  className="px-[13px] py-[7px] rounded-full border border-[var(--line-strong)] text-[14px] text-left text-[var(--ink)] hover:border-[var(--ink)]"
                >
                  {s}
                </button>
              ))}
            </div>
          </>
        ) : (
          turns.map((t, i) => (
            <div key={i} className={i > 0 ? "mt-4" : ""}>
              <p className="ml-auto w-fit max-w-[84%] px-[14px] py-[9px] rounded-[16px_16px_4px_16px] bg-[var(--primary)] text-white text-[15px] leading-[1.6] whitespace-pre-wrap">
                {t.question}
              </p>
              <div className="mt-3.5 flex items-start gap-2">
                <span
                  aria-hidden="true"
                  className="mt-[2px] shrink-0 inline-flex items-center justify-center w-[28px] h-[28px] rounded-full border border-[var(--line-strong)] text-[var(--ink)]"
                >
                  <BotMessageSquare size={16} />
                </span>
                <div className="min-w-0 flex-1 pt-[3px]">
                  {t.error ? (
                    <p role="alert" className="flex items-start gap-1.5 text-[15px] leading-[1.7] text-[var(--bad)]">
                      <AlertTriangle size={16} className="mt-[4px] shrink-0" />
                      {t.error}
                    </p>
                  ) : t.answer == null ? (
                    <div className="ask-skel" aria-hidden="true">
                      <i />
                      <i />
                      <i />
                    </div>
                  ) : (
                    <>
                      <p className="text-[15px] leading-[1.7] text-[var(--ink)] whitespace-pre-wrap">{t.answer}</p>
                      {!!t.citations?.length && (
                        <ul className="mt-2.5 flex flex-wrap gap-1.5">
                          {t.citations.map((c, k) => {
                            const key = `${i}-${k}`;
                            return (
                              <li key={k}>
                                {/* 누르면 인용 문장을 펼치고, 결과에 있는 근거는 그 칸으로 감 */}
                                <button
                                  type="button"
                                  aria-expanded={shown === key}
                                  onClick={() => {
                                    setMissing(null);
                                    setShown(shown === key ? null : key);
                                    if (shown !== key && c.in_result) showSource(c.section, c.text, () => setMissing(key));
                                  }}
                                  className={`inline-flex items-center gap-[5px] px-[10px] py-[5px] rounded-full border text-[12.5px] ${
                                    c.in_result
                                      ? `font-bold text-[var(--ink)] hover:border-[var(--ink)] ${shown === key ? "border-[var(--ink)]" : "border-[var(--line-strong)]"}`
                                      : "border-[var(--bad)] text-[var(--bad)]"
                                  }`}
                                >
                                  {c.in_result && <Crosshair size={12} className="shrink-0" />}
                                  {sectionName(c.section)}
                                  {!c.in_result && " 결과에 없음"}
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                      {t.citations?.map(
                        (c, k) =>
                          shown === `${i}-${k}` && (
                            <div
                              key={k}
                              data-ask-open
                              className="mt-2 scroll-mb-3 px-3 py-[9px] rounded-lg border border-[var(--ink)] text-[13.5px] leading-[1.6] text-[var(--ink-muted)]"
                            >
                              {c.text}
                              {missing === `${i}-${k}` && (
                                <p role="status" className="mt-1 text-[12.5px]">
                                  이 항목은 지금 화면에 표시되지 않습니다.
                                </p>
                              )}
                            </div>
                          ),
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      <form
        className="shrink-0 px-[20px] pt-[14px] pb-[16px] border-t border-[var(--line)]"
        onSubmit={(e) => {
          e.preventDefault();
          void submit(text);
        }}
      >
        {/* 세 줄 높이 고정. 줄이 늘어도 첫 줄과 버튼은 제자리 */}
        <div className="ask-row">
          <textarea
            autoFocus
            value={text}
            maxLength={MAX_CHARS}
            placeholder="예: 직무 적합도 근거를 알려줘"
            aria-label="질문"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void submit(text);
              }
            }}
          />
          <button
            type="submit"
            aria-label="질문하기"
            disabled={busy || !text.trim()}
            className="btn-primary inline-flex items-center justify-center w-[36px] h-[36px] p-0! shrink-0"
          >
            <Send size={16} />
          </button>
        </div>
        <p className="mt-2 flex justify-between gap-3 text-[12.5px] text-[var(--ink-muted)]">
          대화는 화면을 떠나면 저장되지 않습니다.
          <span className={`tabular-nums ${text.length >= MAX_CHARS ? "text-[var(--bad)] font-bold" : ""}`}>
            {text.length} / {MAX_CHARS}자
          </span>
        </p>
      </form>
    </div>
  );
}
