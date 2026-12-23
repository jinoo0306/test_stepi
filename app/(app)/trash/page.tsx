import { api } from "@/lib/api";
import JobStatusBadge from "@/components/job-status-badge";
import TrashRowActions from "@/components/trash-row-actions";
import { formatDate } from "@/lib/format-date";
import { TrashHeader } from "./trash-head";

export const dynamic = "force-dynamic";

export default async function TrashPage() {
  const list = await api.listJobs({ limit: 200, trashed: true }).catch(() => null);
  const jobs = list?.items ?? [];

  return (
    <div className="px-6 lg:px-10 py-9 max-w-[1480px] mx-auto fade-up">
      <TrashHeader />

      <section className="mt-8">
        {list === null ? (
          <div className="panel py-16 text-center">
            <p className="text-[16px] text-[var(--ink-muted)]">서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주십시오.</p>
          </div>
        ) : jobs.length === 0 ? (
          <div className="panel py-16 text-center">
            <p className="text-[19px] font-bold mb-2">삭제 항목이 없습니다.</p>
            <p className="text-[14.5px] text-[var(--ink-muted)]">삭제한 분석은 이곳에 보관됩니다.</p>
          </div>
        ) : (
          <div className="bg-[var(--paper)] border border-[var(--line-strong)] rounded-xl overflow-hidden">
            <div className="grid grid-cols-12 gap-4 px-4 py-3 bg-[var(--bg-2)] border-b border-[var(--line-strong)] text-[13.5px] font-semibold tracking-wide text-[var(--ink-muted)]">
              <div className="col-span-4">분석명</div>
              <div className="col-span-2">상태</div>
              <div className="col-span-2 text-right">진행률</div>
              <div className="col-span-4 text-right">삭제일 · 관리</div>
            </div>
            {jobs.map((j) => {
              const label = (j.request_id || "").replace(/^excel:/, "") || "분석명 없음";
              return (
                <div
                  key={j.job_id}
                  className="grid grid-cols-12 items-center gap-4 px-4 py-4 border-b border-[var(--line)] last:border-b-0"
                >
                  <div className="col-span-4 min-w-0">
                    <div title={label} className="text-[16px] font-medium leading-[1.45] text-[var(--ink-muted)] line-clamp-2 break-keep">{label}</div>
                  </div>
                  <div className="col-span-2">
                    <JobStatusBadge status={j.status} />
                  </div>
                  <div className="col-span-2 text-right text-[15px] tabular-nums text-[var(--ink-muted)]">
                    {j.progress.done} / {j.progress.total}명
                  </div>
                  <div className="col-span-4 flex flex-wrap items-center justify-end gap-x-3 gap-y-1.5">
                    <span className="text-[13px] text-[var(--ink-soft)] tabular-nums whitespace-nowrap">
                      {j.deleted_at ? formatDate(new Date(j.deleted_at)) : "-"}
                    </span>
                    <TrashRowActions jobId={j.job_id} name={label} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {list && list.total > jobs.length && (
          <p className="mt-3 text-[13.5px] text-[var(--ink-muted)]" role="status">
            최근 {jobs.length}건만 표시합니다(전체 {list.total}건).
          </p>
        )}
      </section>
    </div>
  );
}
