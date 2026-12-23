"use client";

import Link from "next/link";
import { useState } from "react";
import JobStatusBadge from "@/components/job-status-badge";
import JobRowDeleteButton from "@/components/job-row-delete-button";
import ListFilter from "@/components/list-filter";
import { usePager } from "@/components/list-pager";
import { failedLabel, type JobStatus, type JobSummary } from "@/lib/api";
import { formatDate, formatShortDateTime } from "@/lib/format-date";

// 좁은 화면(xl 미만)에서는 생성일, 시작 시간 칸을 숨김
const ROW_GRID =
  "grid grid-cols-[minmax(0,1fr)_88px_96px_134px] xl:grid-cols-[minmax(0,1fr)_88px_96px_96px_96px_134px] items-center gap-4";
const WIDE_ONLY = "hidden xl:block";
const CELL = "text-right text-[13.5px] text-[var(--ink-muted)] tabular-nums";
const FILTERS: [JobStatus | "all", string][] = [
  ["all", "전체"],
  ["running", "분석 중"],
  ["pending", "대기"],
  ["done", "완료"],
  ["failed", "실패"],
  ["cancelled", "중단"],
];

// 백엔드가 KST 벽시계 시각을 시간대 없이 내려주므로 파싱과 출력을 같은 기준으로 맞춤
const formatTime = (value?: string | null) => (value ? formatShortDateTime(new Date(value)) : "-");

// 요청 양식대로 시:분:초만 쓰되, 밤을 넘기는 분석은 날짜를 앞에 붙임
function formatEta(value: string, startedAt?: string | null) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "-";
  const p = (n: number) => String(n).padStart(2, "0");
  const time = `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  const s = startedAt ? new Date(startedAt) : null;
  const sameDay = s && s.toDateString() === d.toDateString();
  return sameDay ? time : `${p(d.getMonth() + 1)}.${p(d.getDate())} ${time}`;
}

export const nameOf = (j: { request_id?: string | null }) => (j.request_id || "").replace(/^excel:/, "") || "분석명 없음";

export default function JobList({ jobs, reviewer = false, total }: { jobs: JobSummary[]; reviewer?: boolean; total?: number }) {
  const [filter, setFilter] = useState<JobStatus | "all">("all");
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const hit = jobs.filter((j) => !needle || nameOf(j).toLowerCase().includes(needle));
  const rows = hit.filter((j) => filter === "all" || j.status === filter);
  const { shown, pager, reset } = usePager(rows);

  return (
    <section className="mt-8">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h2 className="flex items-center gap-2.5 text-[20px] font-bold tracking-[-0.01em]">
          <span className="mark" />
          분석 작업
          <span className="text-[15px] font-semibold text-[var(--ink-muted)] tabular-nums">{rows.length}</span>
        </h2>
        <ListFilter
          filters={FILTERS.map(([id, label]) => ({ id, label, n: hit.filter((j) => id === "all" || j.status === id).length }))}
          value={filter}
          onPick={(f) => {
            setFilter(f);
            reset();
          }}
          q={q}
          onQ={(v) => {
            setQ(v);
            reset();
          }}
          placeholder="분석명 검색"
        />
      </div>

      <div className="bg-[var(--paper)] border border-[var(--line-strong)] rounded-xl overflow-hidden">
        <div className={`${ROW_GRID} px-4 py-3 bg-[var(--bg-2)] border-b border-[var(--line-strong)] text-[13.5px] font-semibold tracking-wide text-[var(--ink-muted)] text-center [overflow-wrap:normal]`}>
          <div className="text-left">분석명</div>
          <div>상태</div>
          <div>분석 인원</div>
          <div className={WIDE_ONLY}>생성일</div>
          <div className={WIDE_ONLY}>시작 시간</div>
          <div>종료 시간</div>
        </div>
        {rows.length === 0 && (
          <div className="py-10 px-4 text-center text-[14.5px] text-[var(--ink-muted)]">조건에 맞는 분석 작업이 없습니다.</div>
        )}
        {shown.map((j) => {
          const label = nameOf(j);
          const waiting = j.status === "running" || j.status === "pending";
          return (
            <Link
              key={j.job_id}
              href={`/jobs/${j.job_id}`}
              className={`${ROW_GRID} min-h-[72px] px-4 py-2.5 border-b border-[var(--line)] last:border-b-0 hover:bg-[var(--bg-2)] transition group`}
            >
              <div className="min-w-0">
                <div title={label} className="text-[16.5px] font-medium leading-[1.45] text-[var(--ink)] group-hover:underline underline-offset-4 decoration-[var(--secondary)] line-clamp-2 break-keep">
                  {label}
                </div>
              </div>
              <div className="flex justify-center">
                <JobStatusBadge status={j.status} sub={j.status === "running" ? `${j.progress.done} / ${j.progress.total}명` : undefined} />
              </div>
              <div className="text-right">
                {waiting ? (
                  <span className={CELL}>대상 {j.progress.total}명</span>
                ) : (
                  <span className="text-[16.5px] font-medium text-[var(--ink)] tabular-nums">
                    {j.progress.done}
                    <span className="text-[var(--ink-muted)] font-normal"> / {j.progress.total}명</span>
                  </span>
                )}
                {failedLabel(j.progress, false) && (
                  <div className="text-[12.5px] text-[var(--bad)] mt-0.5">{failedLabel(j.progress, false)}</div>
                )}
              </div>
              <div className={`${WIDE_ONLY} ${CELL}`}>
                {formatDate(new Date(j.created_at))}
              </div>
              <div className={`${WIDE_ONLY} ${CELL}`}>{formatTime(j.started_at)}</div>
              <div className={`flex items-center justify-end gap-2.5 ${CELL}`}>
                <div>
                  {j.status === "pending" ? (
                    "-"
                  ) : j.status !== "running" ? (
                    formatTime(j.finished_at)
                  ) : j.estimated_overdue ? (
                    "종료 예정"
                  ) : j.estimated_finished_at ? (
                    <>
                      <div className="text-[12px]">(예상 종료 시간)</div>
                      <div>{formatEta(j.estimated_finished_at, j.started_at)}</div>
                    </>
                  ) : (
                    "계산 중"
                  )}
                </div>
                {!reviewer && <JobRowDeleteButton jobId={j.job_id} label={label} />}
              </div>
            </Link>
          );
        })}
      </div>
      {pager}
      {total != null && total > jobs.length && (
        <p className="mt-3 text-[13.5px] text-[var(--ink-muted)]" role="status">
          최근 {jobs.length}건만 표시합니다(전체 {total}건). 이전 분석은 분석 보고 주소로 열 수 있습니다.
        </p>
      )}
    </section>
  );
}
