"use client";

import Link from "next/link";
import { useState } from "react";
import { Search } from "lucide-react";
import type { TuringMetricsResponse } from "@/lib/api";
import { Bar, Skeleton } from "@/components/page-skeleton";
import { formatStamp } from "@/lib/format-date";
import { nameOf } from "../jobs/job-list";
import { fmtValue, JOB_CARD_IDS } from "./overview";

const COLS = "grid-cols-[minmax(120px,1.4fr)_40px_72px_50px_repeat(10,minmax(46px,1fr))]";

export default function JobHistory({ data, state }: { data: TuringMetricsResponse | null; state: string | null }) {
  const [q, setQ] = useState("");
  const jobs = data?.jobs ?? [];
  const loading = !data && !state;
  const names = new Map((data?.cards ?? []).map((c) => [c.id, c.name]));
  const needle = q.trim().toLowerCase();
  const rows = [...jobs]
    .reverse()
    .filter((j) => !needle || `${nameOf(j)} ${j.job_id}`.toLowerCase().includes(needle));

  return (
    <section className="mt-8">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        {loading ? (
          <Bar className="h-6 w-44" />
        ) : (
          <h2 className="flex items-center gap-2.5 text-[20px] font-bold tracking-[-0.01em]"><span className="mark" />분석 건별 평가 내역</h2>
        )}
        {loading ? (
          <div className="h-10 w-[260px] px-3 flex items-center border border-[var(--line-strong)] rounded-lg bg-[var(--paper)]"><Bar className="h-3.5 w-40" /></div>
        ) : (
          <label className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="분석명 검색"
              className="h-10 w-[260px] pl-9 pr-3 text-[14px] border border-[var(--line-strong)] rounded-lg bg-[var(--paper)]"
            />
          </label>
        )}
      </div>
      <div className="bg-[var(--paper)] border border-[var(--line-strong)] rounded-xl overflow-x-auto">
        <div>
          {data ? (
            <div data-history-head className={`grid ${COLS} gap-1.5 px-4 py-3 bg-[var(--bg-2)] border-b border-[var(--line-strong)] text-[13px] font-semibold text-[var(--ink-muted)]`}>
              <div>분석명 · 요청 시각</div>
              <div className="text-center">상태</div>
              <div className="text-right">처리 인원</div>
              <div className="text-right">처리 시간</div>
              {JOB_CARD_IDS.map((id) => (
                <div key={id} className="text-right text-[12px] leading-snug">{names.get(id)}</div>
              ))}
            </div>
          ) : loading && (
            <div aria-hidden="true" className={`grid ${COLS} gap-1.5 items-center px-4 py-3.5 bg-[var(--bg-2)] border-b border-[var(--line-strong)]`}>
              <Bar className="h-3.5 w-16" />
              {Array.from({ length: 13 }).map((_, j) => <Bar key={j} className="h-3.5 w-10 justify-self-end" />)}
            </div>
          )}
          {state ? (
            <div className="py-16 text-center text-[15px] text-[var(--ink-muted)]">{state}</div>
          ) : !data ? (
            <Skeleton label="평가 내역을 불러오는 중입니다">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div key={i} className={`grid ${COLS} gap-1.5 items-center px-4 py-4 border-b border-[var(--line)] last:border-b-0`}>
                  <Bar className="h-4 w-3/4" />
                  {Array.from({ length: 13 }).map((_, j) => (
                    <Bar key={j} className="h-4 w-10 justify-self-end" />
                  ))}
                </div>
              ))}
            </Skeleton>
          ) : rows.length === 0 ? (
            <div className="py-16 text-center text-[15px] text-[var(--ink-muted)]">{needle ? "찾는 분석이 없습니다." : "고른 기간에 분석이 없습니다."}</div>
          ) : rows.map((row) => {
            const cards = new Map(row.job_cards.map((c) => [c.id, c]));
            return (
              <Link
                key={row.job_id}
                data-job-row
                href={`/jobs/${row.job_id}`}
                className={`grid ${COLS} gap-1.5 items-center px-4 py-3.5 border-b border-[var(--line)] last:border-b-0 hover:bg-[var(--bg-2)] transition text-[14px] tabular-nums`}
              >
                <div className="min-w-0">
                  <div className="line-clamp-2 break-keep [overflow-wrap:anywhere] text-[var(--ink)]" title={nameOf(row)}>{nameOf(row)}</div>
                  <div className="truncate text-[12.5px] text-[var(--ink-muted)]">{formatStamp(row.created_at)}</div>
                </div>
                <div className="text-center text-[13px] text-[var(--ink-muted)]">{statusLabel(row.status)}</div>
                <div className="text-right whitespace-nowrap text-[12.5px]">{row.applicants_done} / {row.applicants_total}명</div>
                <div className="text-right whitespace-nowrap text-[12.5px]">{row.duration_seconds == null ? "미측정" : `${(row.duration_seconds / 60).toFixed(1)}분`}</div>
                {JOB_CARD_IDS.map((id) => {
                  const c = cards.get(id);
                  return (
                    <div key={id} className={`text-right whitespace-nowrap text-[12.5px] ${c?.value == null ? "text-[var(--ink-muted)]" : ""}`} title={c?.unmeasured_reason ?? undefined}>
                      {c ? fmtValue(c) : "미측정"}
                    </div>
                  );
                })}
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function statusLabel(status: string) {
  switch (status) {
    case "done":
    case "completed": return "완료";
    case "running": return "분석 중";
    case "pending": return "대기";
    case "failed": return "실패";
    case "canceled":
    case "cancelled": return "중단";
    default: return status;
  }
}
