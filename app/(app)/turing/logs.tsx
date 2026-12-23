"use client";

import { Fragment, useEffect, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { ApiError, api, failReason, type InferenceLog, type TuringMetricsResponse } from "@/lib/api";
import { Bar, Skeleton } from "@/components/page-skeleton";
import { formatStamp } from "@/lib/format-date";
import { nameOf } from "../jobs/job-list";

// 단계 이름은 INFLOG-001 계약의 단계 이름을 화면 말로 옮김
const STAGE: Record<string, string> = {
  axis_generate: "5축 생성", axis_prob: "5축 확률", summary: "요약", interview: "면접 질문",
  paper: "논문 분석", dept_fit: "직군 적합도", ask: "분석 결과 질문",
};
const COLS = "grid grid-cols-[20px_76px_100px_minmax(0,1fr)_150px_72px_minmax(0,1.2fr)] gap-3 items-center";
// 연구실 백엔드는 기록 API 가 없어 404, 기관은 없는 분석일 때 404
const NO_API = "이 서버에서 이 분석의 추론 기록을 찾지 못하였습니다. 모델 입력·출력 기록은 기관 서버에서 남습니다.";

type Logs = { key: string; items: InferenceLog[] } | { key: string; error: string } | null;
export type LogPick = { job: string; applicant: string };

const tokens = (n: number | null) => (n == null ? "-" : n.toLocaleString());

// 지원자 한 명씩 부름. 분석 전체 기록은 입력 전문이 수천 건이라 한 번에 받지 않음
export default function LogTab({ data, state, pick }: { data: TuringMetricsResponse | null; state: string | null; pick: LogPick | null }) {
  const jobs = [...(data?.jobs ?? [])].reverse();
  // 처음 고른 분석을 붙잡아 둠(60초 새로고침으로 최근 분석이 바뀌어도 그대로)
  const [job, setJob] = useState<string | null>(pick?.job ?? jobs[0]?.job_id ?? null);
  const [applicant, setApplicant] = useState<string | null>(pick?.applicant ?? null);
  const [people, setPeople] = useState<{ job: string; ids: string[] } | { job: string; error: string } | null>(null);
  const [logs, setLogs] = useState<Logs>(null);
  const [onlyFailed, setOnlyFailed] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const jobId = job ?? jobs[0]?.job_id ?? null;
  const ids = people && people.job === jobId && "ids" in people ? people.ids : null;
  const who = applicant && (!ids || ids.includes(applicant)) ? applicant : ids?.[0] ?? null;
  // 늦게 온 앞 분석·지원자의 응답은 버림
  const key = `${jobId}|${who}`;

  useEffect(() => {
    if (!jobId) return;
    let alive = true;
    api.applicantsSummary(jobId).then(
      (rows) => alive && setPeople({ job: jobId, ids: rows.map((r) => r.applicant_id) }),
      (e) => alive && setPeople({ job: jobId, error: failReason(e) }),
    );
    return () => { alive = false; };
  }, [jobId]);

  useEffect(() => {
    if (!jobId || !who) return;
    let alive = true;
    const k = `${jobId}|${who}`;
    api.getInferenceLogs(jobId, who).then(
      (r) => alive && setLogs({ key: k, items: r.items }),
      (e) => alive && setLogs({ key: k, error: e instanceof ApiError && e.status === 404 ? NO_API : `추론 기록을 불러오지 못하였습니다. ${failReason(e)}` }),
    );
    return () => { alive = false; };
  }, [jobId, who]);

  function pickJob(id: string) {
    setJob(id);
    setApplicant(null);
    setOpen(null);
  }
  function pickApplicant(id: string) {
    setApplicant(id);
    setOpen(null);
  }

  if (state) return <div className="py-16 text-center text-[15px] text-[var(--ink-muted)]">{state}</div>;
  if (!data) {
    return (
      <Skeleton label="로그를 불러오는 중입니다" className="mt-8 space-y-3">
        <Bar className="h-10 w-full" />
        {[0, 1, 2, 3].map((i) => <Bar key={i} className="h-11 w-full" />)}
      </Skeleton>
    );
  }
  if (!jobId) return <div className="py-16 text-center text-[15px] text-[var(--ink-muted)]">고른 기간에 분석이 없습니다.</div>;

  const cur = logs?.key === key ? logs : null;
  const items = cur && "items" in cur ? cur.items : null;
  const failed = items?.filter((l) => l.status !== "ok").length ?? 0;
  const shown = items?.filter((l) => !onlyFailed || l.status !== "ok") ?? [];
  const select = "h-10 px-3 text-[14px] border border-[var(--line-strong)] rounded-lg bg-[var(--paper)] max-w-[340px]";

  return (
    <section className="mt-8">
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="inline-flex rounded-lg border border-[var(--line-strong)] overflow-hidden" role="group" aria-label="기록 거르기">
          {[{ off: false, label: "전체", n: items?.length }, { off: true, label: "실패", n: items ? failed : undefined }].map((c) => (
            <button
              key={c.label}
              type="button"
              data-log-chip
              aria-pressed={onlyFailed === c.off}
              onClick={() => setOnlyFailed(c.off)}
              className={`px-3.5 h-9 text-[14px] border-l border-[var(--line)] first:border-l-0 transition ${onlyFailed === c.off ? "bg-[var(--ink)] text-white font-semibold" : "bg-[var(--paper)] text-[var(--ink-2)] hover:bg-[var(--bg-2)]"}`}
            >
              {c.label}{c.n != null && <> <span className="tabular-nums">{c.n}</span></>}
            </button>
          ))}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <select data-log-job aria-label="분석" value={jobId} onChange={(e) => pickJob(e.target.value)} className={select}>
            {!jobs.some((j) => j.job_id === jobId) && <option value={jobId}>{jobId}</option>}
            {jobs.map((j) => (
              <option key={j.job_id} value={j.job_id}>{nameOf(j)} · {formatStamp(j.request_id ? j.created_at.slice(0, 10) : j.created_at)}</option>
            ))}
          </select>
          <select data-log-applicant aria-label="지원자" value={who ?? ""} onChange={(e) => pickApplicant(e.target.value)} className={`${select} w-[160px]`} disabled={!ids}>
            {!ids && <option value={who ?? ""}>{who ?? "지원자"}</option>}
            {ids?.map((id) => <option key={id} value={id}>{id}</option>)}
          </select>
        </div>
      </div>

      <div className="bg-[var(--paper)] border border-[var(--line-strong)] rounded-xl overflow-hidden">
        <div className={`${COLS} px-4 py-3 bg-[var(--bg-2)] border-b border-[var(--line-strong)] text-[13.5px] font-semibold text-[var(--ink-muted)]`}>
          <div />
          <div>시각</div>
          <div>단계</div>
          <div>모델 · 프롬프트</div>
          <div className="text-right">토큰 입력 · 출력</div>
          <div className="text-right">걸린 시간</div>
          <div>결과</div>
        </div>
        {people && "error" in people && people.job === jobId ? (
          <div className="py-10 px-4 text-[14px] text-[var(--ink-muted)]">지원자 목록을 불러오지 못하였습니다. {people.error}</div>
        ) : ids?.length === 0 ? (
          <div data-log-empty className="py-10 px-4 text-[14px] text-[var(--ink-muted)]">이 분석에 지원자가 없습니다.</div>
        ) : cur && "error" in cur ? (
          <div data-log-empty className="py-10 px-4 text-[14px] text-[var(--ink-muted)]">{cur.error}</div>
        ) : !items ? (
          <Skeleton label="추론 기록을 불러오는 중입니다">
            {[0, 1, 2].map((i) => <div key={i} className="px-4 py-3.5 border-b border-[var(--line)] last:border-b-0"><Bar className="h-4 w-full" /></div>)}
          </Skeleton>
        ) : items.length === 0 ? (
          <div data-log-empty className="py-10 px-4 text-[14px] text-[var(--ink-muted)]">이 지원자의 추론 기록이 없습니다.</div>
        ) : shown.length === 0 ? (
          <div className="py-10 px-4 text-[14px] text-[var(--ink-muted)]">실패한 요청이 없습니다.</div>
        ) : shown.map((l) => {
          const isOpen = open === l.id;
          return (
            <Fragment key={l.id}>
              <button
                type="button"
                data-log-row
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? null : l.id)}
                className={`${COLS} w-full text-left px-4 py-3 border-b border-[var(--line)] text-[14px] tabular-nums hover:bg-[var(--bg-2)] transition`}
              >
                <span className="text-[var(--ink-muted)]">{isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}</span>
                <span className="text-[13px] text-[var(--ink-muted)]">{l.created_at.slice(11, 19)}</span>
                <span className="font-semibold text-[var(--ink)]">{STAGE[l.stage] ?? l.stage}{l.attempt > 1 && <span className="ml-1 text-[12px] font-normal text-[var(--ink-muted)]">{l.attempt}회째</span>}</span>
                <span className="truncate text-[13px] text-[var(--ink-muted)]">{[l.model, l.prompt_version].filter(Boolean).join(" · ") || "-"}</span>
                <span className="text-right text-[13px]">{tokens(l.prompt_tokens)} · {tokens(l.completion_tokens)}</span>
                <span className="text-right text-[13px]">{(l.duration_ms / 1000).toFixed(1)}초</span>
                <span className={`truncate text-[13px] ${l.status === "ok" ? "text-[var(--good)]" : "text-[var(--bad)] font-semibold"}`}>
                  {l.status === "ok" ? "성공" : `실패 · ${l.error ?? "사유 없음"}`}
                </span>
              </button>
              {isOpen && (
                <div data-log-io className="px-4 py-4 border-b border-[var(--line)] grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {[["모델이 받은 입력", l.input || "입력 없음"], ["모델이 낸 출력", l.output == null ? "출력 없음" : typeof l.output === "string" ? l.output : JSON.stringify(l.output, null, 2)]].map(([head, body]) => (
                    <div key={head} className="min-w-0">
                      <div className="mb-2 text-[13px] font-semibold text-[var(--ink-2)]">{head}</div>
                      <pre className="max-h-[420px] overflow-auto whitespace-pre-wrap break-all rounded-lg border border-[var(--line)] bg-[var(--paper)] p-3 text-[12.5px] leading-relaxed text-[var(--ink)]">{body}</pre>
                    </div>
                  ))}
                </div>
              )}
            </Fragment>
          );
        })}
      </div>
      <div className="mt-2 text-[12.5px] text-[var(--ink-muted)]">모델 요청 한 번마다 입력과 출력을 남깁니다. 원문을 지운 분석은 입력·출력이 비어 있습니다.</div>
    </section>
  );
}
