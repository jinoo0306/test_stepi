"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { CircleAlert, Pin, ShieldAlert, Trash2, Undo2 } from "lucide-react";
import JobStatusBadge from "@/components/job-status-badge";
import ListFilter from "@/components/list-filter";
import { usePager } from "@/components/list-pager";
import PageHeader from "@/components/page-header";
import { Bar, SkeletonTable } from "@/components/page-skeleton";
import { failText, prelim, type JobStatus, type PrelimSummary } from "@/lib/api";
import { formatDate, formatShortDateTime, formatStamp } from "@/lib/format-date";

// 지원자 분석의 분석 현황·삭제 항목과 같은 틀을 씀
// 칸 폭과 줄 높이는 분석 현황과 같음. 좁은 화면(xl 미만)에서는 평가기준일, 지원자 수 칸을 숨김
const ROW_GRID =
  "grid grid-cols-[minmax(0,1fr)_88px_96px_134px] xl:grid-cols-[minmax(0,1fr)_88px_96px_96px_96px_134px] items-center gap-4";
const TRASH_GRID = "grid grid-cols-12 items-center gap-4";
const WIDE_ONLY = "hidden xl:block";
const CELL = "text-right text-[13.5px] text-[var(--ink-muted)] tabular-nums";
const ACTIVE = ["uploading", "queued", "scanning"];
type Filter = "all" | "running" | "pending" | "done" | "failed" | "judge";
const FILTERS: [Filter, string][] = [
  ["all", "전체"],
  ["running", "검토 중"],
  ["pending", "대기"],
  ["done", "완료"],
  ["failed", "실패"],
];

// 엑셀 검토가 끝나기 전·실패는 첨부 상태보다 먼저 보임(PRELIM-002)
function statusOf(r: PrelimSummary): Exclude<JobStatus, "cancelled"> {
  if (r.run_status === "running") return "running";
  if (r.run_status === "failed") return "failed";
  if (r.attach_status === "uploading" || r.attach_status === "queued") return "pending";
  if (r.attach_status === "scanning") return "running";
  return r.attach_status === "failed" ? "failed" : "done";
}

// 남은 판정 수. 판정 대상이 없는 옛 검토는 0
function judgeLeft(r: PrelimSummary) {
  const vc = r.view_counts;
  return vc ? Math.max(0, (r.judged_total ?? vc.essay + vc.attach) - (r.judged ?? 0)) : 0;
}

const formatTime = (value?: string | null) => (value ? formatShortDateTime(new Date(value)) : "-");

export default function PrelimList({ trashed, tabs }: { trashed: boolean; tabs?: ReactNode }) {
  const [items, setItems] = useState<PrelimSummary[] | null>(null);
  const [total, setTotal] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const sp = useSearchParams();
  // 검토 현황 검색어는 주소(?q=)에 둬서 검토에 들어갔다 뒤로 와도 남김
  const [q, setQ] = useState(() => (trashed ? "" : (sp.get("q") ?? "")));

  const load = useCallback(async () => {
    try {
      const r = await prelim.list({ trashed, limit: 200 });
      setItems(r.items);
      setTotal(r.total ?? null);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [trashed]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 첫 조회
    void load();
  }, [load]);

  // 엑셀 검토·첨부 검사 중인 검토가 있으면 5초마다 다시 읽음
  const active =
    !trashed && !!items?.some((r) => r.run_status === "running" || ACTIVE.includes(r.attach_status ?? ""));
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => void load(), 5000);
    return () => clearInterval(t);
  }, [active, load]);

  async function act(ticket: string, fn: () => Promise<unknown>) {
    setBusy(ticket);
    try {
      await fn();
      await load();
    } catch (e) {
      alert(failText(e, "처리에 실패하였습니다."));
    } finally {
      setBusy(null);
    }
  }

  const name = (r: PrelimSummary) => r.notice || r.label || "이름 없는 검토";
  // 확인 글용. 같은 공고명의 검토를 저장명으로 가림
  const who = (r: PrelimSummary) => `"${name(r)}"${r.notice && r.label ? ` (저장명 ${r.label})` : ""}`;
  // computed_at 은 검토가 끝나야 끝난 시각이 됨. 진행 중이거나 실패한 검토에는 시작한 시각이 들어 있음
  const unfinished = (r: PrelimSummary) => r.run_status === "running" || r.run_status === "failed";
  const when = (r: PrelimSummary) => `${unfinished(r) ? "시작" : "종료"} 시간 ${formatTime(r.computed_at)}`;
  // 첨부만 올린 검토는 지원자 목록이 없어 0명
  const people = (r: PrelimSummary) => (r.applicant_count ? `${r.applicant_count}명` : "-");

  const all = items ?? [];
  const needle = q.trim().toLowerCase();
  const hit = all.filter((r) => !needle || `${name(r)} ${r.label ?? ""}`.toLowerCase().includes(needle));
  const waiting = all.filter((r) => judgeLeft(r) > 0);
  // 판정 대기만 보던 중 대기 건이 없어지면 전체로 돌아감
  const shown = filter === "judge" && !waiting.length ? "all" : filter;
  const rows = hit.filter((r) => shown === "all" || (shown === "judge" ? judgeLeft(r) > 0 : statusOf(r) === shown));
  const failedN = all.filter((r) => statusOf(r) === "failed").length;
  const { shown: pageRows, pager, reset } = usePager(rows);

  return (
    <div className="px-6 lg:px-10 py-9 max-w-[1480px] mx-auto fade-up">
      {trashed ? (
        <PageHeader
          eyebrow="사전스크리닝 검토"
          icon={Trash2}
          title="삭제 항목"
          description={"삭제한 검토 결과를 보관합니다. 복구하거나 영구 삭제할 수 있습니다.\n영구 삭제 시 검토 결과, 판정, 업로드한 확인 자료와 첨부 파일이 모두 삭제되며 복구할 수 없습니다."}
        />
      ) : (
        <PageHeader
          eyebrow="사전스크리닝 검토"
          icon={ShieldAlert}
          title="검토 현황"
          aside={
            <Link href="/prelim/new" className="btn-primary">
              + 신규 검토 생성
            </Link>
          }
        />
      )}
      {tabs}

      {!trashed && (waiting.length > 0 || failedN > 0) && (
        <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-[3px] bg-[var(--bg-2)] px-4 py-3 text-[14.5px]">
          <CircleAlert size={16} className="text-[var(--s-700)]" aria-hidden />
          {waiting.length > 0 && (
            <span>
              판정이 남은 항목 <b className="text-[var(--s-700)] tabular-nums">{waiting.reduce((a, r) => a + judgeLeft(r), 0)}건</b>{" "}
              <span className="text-[var(--ink-muted)]">(공고 {waiting.length}개)</span>
            </span>
          )}
          {waiting.length > 0 && failedN > 0 && <span className="text-[var(--ink-muted)]">·</span>}
          {failedN > 0 && (
            <span>
              다시 업로드할 검토 <b className="text-[var(--bad)] tabular-nums">{failedN}건</b>
            </span>
          )}
          {waiting.length > 0 && (
            <button
              type="button"
              aria-pressed={shown === "judge"}
              onClick={() => {
                setFilter(shown === "judge" ? "all" : "judge");
                reset();
              }}
              className="ml-auto py-1.5 text-[14px] font-semibold text-[var(--ink)] underline underline-offset-[3px]"
            >
              {shown === "judge" ? "전체 보기" : "판정 대기만 보기"}
            </button>
          )}
        </div>
      )}

      <section className="mt-8">
        {!trashed && (
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4 min-h-10">
            {items === null && !failed ? (
              <Bar className="h-6 w-32" />
            ) : (
              <h2 className="flex items-center gap-2.5 text-[20px] font-bold tracking-[-0.01em]">
                <span className="mark" />
                검토 작업
                {items && !failed && <span className="text-[15px] font-semibold text-[var(--ink-muted)] tabular-nums">{rows.length}</span>}
              </h2>
            )}
            {!!items?.length && <ListFilter
              filters={FILTERS.map(([id, label]) => ({ id, label, n: hit.filter((r) => id === "all" || statusOf(r) === id).length }))}
              value={shown}
              onPick={(f) => {
                setFilter(f);
                reset();
              }}
              q={q}
              onQ={(v) => {
                setQ(v);
                reset();
                if (!trashed) {
                  const u = new URLSearchParams(window.location.search);
                  if (v) u.set("q", v);
                  else u.delete("q");
                  const qs = u.toString();
                  window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
                }
              }}
              placeholder="공고명 검색"
            />}
          </div>
        )}

        {failed ? (
          <div className="panel py-16 text-center">
            <p className="text-[19px] font-bold mb-2">서버에 연결할 수 없습니다.</p>
            <p className="text-[13.5px] text-[var(--ink-muted)]">잠시 후 다시 시도해 주십시오.</p>
          </div>
        ) : items === null ? (
          <SkeletonTable />
        ) : items.length === 0 ? (
          trashed ? (
            <div className="panel py-16 text-center">
              <p className="text-[19px] font-bold mb-2">삭제 항목이 없습니다.</p>
              <p className="text-[14.5px] text-[var(--ink-muted)]">삭제한 검토는 이곳에 보관됩니다.</p>
            </div>
          ) : (
            <div className="panel py-16 text-center">
              <p className="text-[22px] font-bold mb-3">검토 이력이 없습니다.</p>
              <p className="text-[14px] text-[var(--ink-muted)]">자기소개서 엑셀 파일을 업로드하여 검토를 시작할 수 있습니다.</p>
              <Link href="/prelim/new" className="btn-primary inline-block mt-6">
                자기소개서 업로드
              </Link>
              <Link href="/prelim/guide" className="block mt-4 text-[14px] font-semibold text-[var(--ink)] underline underline-offset-[3px]">
                점검 기준 안내
              </Link>
            </div>
          )
        ) : trashed ? (
          <div className="bg-[var(--paper)] border border-[var(--line-strong)] rounded-xl overflow-hidden">
            <div className={`${TRASH_GRID} px-4 py-3 bg-[var(--bg-2)] border-b border-[var(--line-strong)] text-[13.5px] font-semibold tracking-wide text-[var(--ink-muted)]`}>
              <div className="col-span-4">검토</div>
              <div className="col-span-2">평가기준일</div>
              <div className="col-span-2 text-right">지원자 수</div>
              <div className="col-span-4 text-right">삭제일 · 관리</div>
            </div>
            {items.map((r) => (
              <div key={r.ticket} className={`${TRASH_GRID} px-4 py-4 border-b border-[var(--line)] last:border-b-0`}>
                <div className="col-span-4 min-w-0">
                  <div title={name(r)} className="text-[16px] font-medium leading-[1.45] text-[var(--ink-muted)] line-clamp-2 break-keep">{name(r)}</div>
                  {r.notice && r.label && r.label !== r.notice && (
                    <div title={r.label} className="mt-0.5 text-[13px] text-[var(--ink-soft)] truncate">{r.label}</div>
                  )}
                  <div className="mt-0.5 tabular-nums text-[13px] text-[var(--ink-soft)]">{when(r)}</div>
                </div>
                <div className="col-span-2 text-[15px] tabular-nums text-[var(--ink-muted)]">{r.eval_date ? formatStamp(r.eval_date) : "-"}</div>
                <div className="col-span-2 text-right text-[15px] tabular-nums text-[var(--ink-muted)]">{people(r)}</div>
                <div className="col-span-4 flex flex-wrap items-center justify-end gap-x-3 gap-y-1.5">
                  <span className="text-[13px] text-[var(--ink-soft)] tabular-nums whitespace-nowrap">
                    {r.deleted_at ? formatDate(new Date(r.deleted_at)) : "-"}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busy === r.ticket}
                      title="복구"
                      aria-label="복구"
                      onClick={() => act(r.ticket, () => prelim.restore(r.ticket))}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[2px] border border-[var(--line-strong)] px-2.5 py-1.5 text-[13.5px] text-[var(--ink)] hover:border-[var(--primary)] hover:bg-[var(--primary)] hover:text-white transition disabled:opacity-50"
                    >
                      <Undo2 size={13} strokeWidth={1.7} />
                      복구
                    </button>
                    <button
                      type="button"
                      disabled={busy === r.ticket}
                      title="영구 삭제"
                      aria-label="영구 삭제"
                      onClick={() => {
                        if (confirm(`${who(r)} 검토를 영구 삭제합니다.\n${when(r)}\n검토 결과·판정·업로드한 파일이 모두 삭제되며 복구할 수 없습니다. 계속하시겠습니까?`))
                          void act(r.ticket, () => prelim.remove(r.ticket, true));
                      }}
                      className="ml-2.5 inline-flex items-center gap-1.5 whitespace-nowrap rounded-[2px] border border-[var(--bad)] px-2.5 py-1.5 text-[13.5px] text-[var(--bad)] hover:bg-[var(--bad)] hover:text-white transition disabled:opacity-50"
                    >
                      <Trash2 size={13} strokeWidth={1.7} />
                      영구 삭제
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="bg-[var(--paper)] border border-[var(--line-strong)] rounded-xl overflow-hidden">
            <div className={`${ROW_GRID} px-4 py-3 bg-[var(--bg-2)] border-b border-[var(--line-strong)] text-[13.5px] font-semibold tracking-wide text-[var(--ink-muted)] text-center [overflow-wrap:normal]`}>
              <div className="text-left">검토 공고명</div>
              <div>상태</div>
              <div className={WIDE_ONLY}>평가기준일</div>
              <div className={WIDE_ONLY}>지원자 수</div>
              <div>판정 진행</div>
              <div>종료 시간</div>
            </div>
            {/* 12/2 회의 1-4: 탭별 점검 기준을 모아 둔 고정 예시 항목. 필터·검색·쪽과 상관없이 맨 위, 건수에 안 셈 */}
            <Link
              href="/prelim/guide"
              className={`${ROW_GRID} min-h-[72px] px-4 py-2.5 border-b border-[var(--line)] bg-[var(--bg-2)] hover:bg-[var(--line)] transition group`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[16.5px] font-medium leading-[1.45] text-[var(--ink)] group-hover:underline underline-offset-4 decoration-[var(--secondary)]">
                  <Pin size={15} className="shrink-0 text-[var(--secondary)]" aria-hidden />
                  점검 기준 안내
                </div>
                <div className="mt-0.5 text-[13px] text-[var(--ink-muted)] break-keep">탭별 점검 기준을 모아 둔 예시 항목입니다. 검토 결과는 없습니다.</div>
              </div>
              <div className="flex justify-center">
                <JobStatusBadge status="pending" label="예시" />
              </div>
              <div className={`${WIDE_ONLY} ${CELL}`}>-</div>
              <div className={`${WIDE_ONLY} ${CELL}`}>-</div>
              <div className={CELL}>-</div>
              <div className={CELL}>-</div>
            </Link>
            {rows.length === 0 && (
              <div className="py-10 px-4 text-center text-[14.5px] text-[var(--ink-muted)]">조건에 맞는 검토 작업이 없습니다.</div>
            )}
            {pageRows.map((r) => {
              const vc = r.view_counts;
              return (
                <Link
                  key={r.ticket}
                  href={`/prelim/${encodeURIComponent(r.ticket)}`}
                  className={`${ROW_GRID} min-h-[72px] px-4 py-2.5 border-b border-[var(--line)] last:border-b-0 hover:bg-[var(--bg-2)] transition group`}
                >
                  <div className="min-w-0">
                    <div title={name(r)} className="text-[16.5px] font-medium leading-[1.45] text-[var(--ink)] group-hover:underline underline-offset-4 decoration-[var(--secondary)] line-clamp-2 break-keep">
                      {name(r)}
                    </div>
                    {r.notice && r.label && r.label !== r.notice && (
                      <div title={r.label} className="mt-0.5 text-[13px] text-[var(--ink-soft)] truncate">{r.label}</div>
                    )}
                  </div>
                  <div className="flex justify-center">
                    <JobStatusBadge
                      status={statusOf(r)}
                      label={statusOf(r) === "running" ? "검토 중" : undefined}
                      sub={statusOf(r) === "running" && r.attach_status === "scanning" && r.attach_total ? `${r.attach_done ?? 0} / ${r.attach_total}개` : undefined}
                    />
                  </div>
                  <div className={`${WIDE_ONLY} ${CELL}`}>{r.eval_date ? formatStamp(r.eval_date) : "-"}</div>
                  <div className={`${WIDE_ONLY} ${CELL}`}>{people(r)}</div>
                  <div className="text-right">
                    {vc ? (
                      <span className="text-[16.5px] font-medium text-[var(--ink)] tabular-nums">
                        {r.judged ?? 0}
                        <span className="text-[var(--ink-muted)] font-normal"> / {r.judged_total ?? vc.essay + vc.attach}건</span>
                      </span>
                    ) : (
                      <span className={CELL}>-</span>
                    )}
                  </div>
                  <div className={`flex items-center justify-end gap-2.5 ${CELL}`}>
                    <span>{unfinished(r) ? "-" : formatTime(r.computed_at)}</span>
                    <button
                      type="button"
                      disabled={busy === r.ticket}
                      title="삭제 항목으로 이동"
                      aria-label="삭제 항목으로 이동"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        if (confirm(`${who(r)} 검토를 삭제 항목으로 이동합니다.\n삭제 항목에서 복구할 수 있습니다. 계속하시겠습니까?`))
                          void act(r.ticket, () => prelim.remove(r.ticket));
                      }}
                      className="shrink-0 grid place-items-center h-9 w-9 rounded-[2px] border border-transparent text-[var(--ink-muted)] hover:border-[var(--bad)] hover:bg-[var(--bad)] hover:text-white transition disabled:opacity-50"
                    >
                      <Trash2 size={17} strokeWidth={2} />
                    </button>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
        {!trashed && !failed && pager}
        {items && !failed && total != null && total > items.length && (
          <p className="mt-3 text-[13.5px] text-[var(--ink-muted)]" role="status">
            최근 {items.length}건만 표시합니다(전체 {total}건).{!trashed && " 이전 검토는 검토 결과 주소로 열 수 있습니다."}
          </p>
        )}
      </section>
    </div>
  );
}
