import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight, Download, LayoutDashboard } from "lucide-react";
import { api, ApiError, asError, failedLabel, isNotFound, showFailureNotice, viewerIsReviewer, type JobFailuresResponse } from "@/lib/api";
import ApplicantDeleteButton from "@/components/applicant-delete-button";
import ApplicantPdfButton from "@/components/applicant-pdf-button";
import BulkPdfButton from "@/components/bulk-pdf-button";
import JobStatusBadge from "@/components/job-status-badge";
import PageHeader from "@/components/page-header";
import TabTitle from "@/components/tab-title";
import JobAutoRefresh from "./auto-refresh";
import AnalyzingIndicator from "@/components/analyzing-indicator";
import JobControlButtons from "@/components/job-control-buttons";
import TalentAiJudgePanel from "@/components/talent-ai-judge-panel";
import { formatStamp } from "@/lib/format-date";

export const dynamic = "force-dynamic";

// 중단한 뒤 처리 중이던 지원자가 끝나는 동안 다시 읽음. 확인 창의 "최대 2분"과 같음
const CANCEL_SETTLE_MS = 2 * 60_000;
// 시각은 시간대 없는 한국 시각으로 옴. 끝난 지원자가 저장될 때마다 updated_at 이 바뀜
const settlingAfterCancel = (s: { status: string; updated_at: string }) =>
  s.status === "cancelled" && Date.now() - Date.parse(`${s.updated_at}+09:00`) < CANCEL_SETTLE_MS;

export default async function JobDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ prelim?: string }>;
}) {
  const { id } = await params;
  // 신규 분석 생성에서 사전스크리닝 검토도 함께 만들었으면 그 검토 번호가 주소에 옴(PRELIM-003)
  const { prelim: prelimTicket } = await searchParams;
  // 리뷰어(ACCT-002)는 열람과 피드백만. 출력·바꾸기·실패 원인은 그리지 않음(서버도 거절)
  const reviewer = await viewerIsReviewer();
  const statusRes = await api.getStatus(id).catch(asError);
  const status = statusRes instanceof Error ? null : statusRes;
  // 리뷰어가 지정되지 않았거나 기한이 지난 분석을 열면 새로고침해도 열리지 않으니 분석 현황에서 까닭을 알림
  if (reviewer && statusRes instanceof ApiError && statusRes.status === 403) redirect("/jobs?denied=1");
  // 진행 중(running/pending)이어도 그때까지 끝난 지원자 부분 결과를 같이 가져옴
  const resultRes =
    status && (status.progress.done > 0 || status.status === "done" || status.status === "failed")
      ? await api.getResult(id).catch(asError)
      : null;
  const resultFailed = resultRes instanceof Error;
  const result = resultFailed ? null : resultRes;

  // 첫 지원자 전에 크래시하거나 등록에 실패하면 failed_count 는 0 이지만 error 는 있음
  const showFailure = !!status && showFailureNotice(status);
  const failures = showFailure && !reviewer ? await api.getFailures(id).catch(() => null) : null;

  // v2 dept-fit + 논문 분석 상태를 단일 배치 endpoint 로 한 번에 fetch (N+1 회피)
  const summaryRes = await api.applicantsSummary(id).catch(asError);
  const summaryFailed = summaryRes instanceof Error;
  const summary = summaryFailed ? [] : summaryRes;
  const perApplicantById = new Map(
    summary.map((s) => [
      s.applicant_id,
      {
        applicantId: s.applicant_id,
        analyzed: s.papers_analyzed,
        totalPapers: s.papers_total,
        pendingPapers: s.papers_pending ?? 0,
        failedPapers: s.papers_failed ?? 0,
        topDept: s.top_dept,
        deptSkipped: s.dept_skipped,
      },
    ]),
  );

  // 삭제 항목에 있는 분석은 410 과 한글 안내(detail)로 옴
  const gone = statusRes instanceof ApiError && statusRes.status === 410 ? statusRes.reason : null;
  if (gone) {
    return (
      <div className="px-6 lg:px-10 py-9 max-w-[1480px] mx-auto">
        <PageHeader back={{ href: "/jobs", label: "분석 목록" }} eyebrow="지원자 분석" title="분석 보고" />
        <div className="mt-10 panel text-center py-16">
          <p className="text-[14px] text-[var(--ink-muted)]">{gone}</p>
          {!reviewer && (
            <Link href="/trash" className="btn-primary inline-block mt-6">
              삭제 항목으로 이동
            </Link>
          )}
        </div>
      </div>
    );
  }

  if (!status) {
    return (
      <div className="px-6 lg:px-10 py-9 max-w-[1480px] mx-auto">
        <PageHeader back={{ href: "/jobs", label: "분석 목록" }} eyebrow="지원자 분석" title="분석 보고" />
        <div className="mt-10 panel text-center py-16">
          <h2 className="text-[22px] font-bold mb-2">
            {isNotFound(statusRes) ? "분석을 찾을 수 없습니다." : "분석 정보를 불러오지 못하였습니다."}
          </h2>
          <p className="text-[14px] text-[var(--ink-muted)] tabular-nums">
            {isNotFound(statusRes) ? "주소가 변경되었거나 존재하지 않는 분석입니다." : `잠시 후 새로고침해 주십시오. 분석 번호: ${id}`}
          </p>
          {isNotFound(statusRes) && (
            <Link href="/jobs" className="btn-primary inline-block mt-6">
              분석 목록으로 이동
            </Link>
          )}
        </div>
        {!isNotFound(statusRes) && <JobAutoRefresh />}
      </div>
    );
  }

  const jobName = (status.request_id || "").replace(/^excel:/, "");
  const isRunning = status.status === "running" || status.status === "pending";
  const settling = settlingAfterCancel(status);
  const pct = status.progress.total ? (status.progress.done / status.progress.total) * 100 : 5;
  // CSV·전체 PDF 는 끝난 분석에서만 서버가 내줌(그 밖에는 409)
  const exportBlocked =
    status.status !== "done" && status.status !== "failed"
      ? "분석이 끝난 뒤 받을 수 있습니다."
      : result?.results?.length
        ? undefined
        : "산출된 결과가 없습니다.";

  return (
    <div className="px-6 lg:px-10 py-9 max-w-[1480px] mx-auto fade-up">
      <TabTitle name={status.request_id} />
      {(isRunning || settling) && <JobAutoRefresh />}

      <PageHeader
        back={{ href: "/jobs", label: "분석 목록" }}
        eyebrow="지원자 분석"
        icon={LayoutDashboard}
        title="분석 보고"
        aside={
          <div className="panel-soft !py-3.5 !px-5 max-w-full flex flex-wrap items-center gap-x-7 gap-y-3">
            {jobName && (
              <Stat label="분석명" className="grow basis-0 min-w-[14rem]" valueNode={<span className="text-[15px] font-semibold text-[var(--ink)] break-keep [overflow-wrap:anywhere]">{jobName}</span>} />
            )}
            <Stat label="상태" valueNode={<JobStatusBadge status={status.status} />} />
            <Stat
              label="진행"
              valueNode={
                <span className="text-[20px] font-semibold text-[var(--ink)] tabular-nums">
                  {status.progress.done}
                  <span className="text-[var(--ink-muted)] font-normal"> / {status.progress.total}명</span>
                </span>
              }
              sub={failedLabel(status.progress) ?? undefined}
            />
            <Stat
              label="생성 일시"
              valueNode={
                <span className="text-[14px] tabular-nums text-[var(--ink)]">
                  {formatStamp(status.created_at)}
                </span>
              }
            />
            {!reviewer && <JobControlButtons jobId={id} status={status.status} />}
          </div>
        }
      />

      {prelimTicket && !reviewer && (
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 text-[15px] text-[var(--ink-muted)] bg-[var(--bg-2)] border border-[var(--line)] rounded-lg px-3.5 py-2.5">
          <span>사전스크리닝 검토도 만들었습니다.</span>
          <Link className="underline text-[var(--ink)]" href={`/prelim/${encodeURIComponent(prelimTicket)}`}>
            검토 결과 보기
          </Link>
        </div>
      )}

      {!reviewer && <TalentAiJudgePanel jobId={id} />}

      {!!status.warnings?.length && (
        <div role="note" className="mt-8 bg-[var(--bg-2)] border border-[var(--line)] rounded-lg px-3.5 py-2.5">
          <div className="text-[15px] text-[var(--ink)] font-bold mb-1">입력 안내</div>
          <ul className="text-[16px] text-[var(--ink-muted)] space-y-1 break-words">
            {status.warnings.map((w, i) => <li key={i}>{w}</li>)}
          </ul>
        </div>
      )}

      {showFailure && !reviewer && (
        <div className="mt-8 flex items-start justify-between gap-4 bg-[var(--bg-2)] border border-[var(--line)] rounded-lg px-3.5 py-2.5">
          <div>
            <div className="text-[15px] text-[var(--bad)] font-bold mb-1">
              {status.status === "failed" ? "분석 실패" : "일부 지원자 분석 실패"}
            </div>
            <div className="text-[16px] text-[var(--ink-muted)]">
              {failureSummaryLine(failures)}
            </div>
          </div>
          <Link
            href={`/jobs/${id}/failures`}
            className="shrink-0 text-[15px] font-medium text-[var(--secondary-2)] hover:underline underline-offset-4 whitespace-nowrap"
          >
            실패 원인 보기
          </Link>
        </div>
      )}

      {isRunning && (
        <section className="mt-10 grid grid-cols-12 gap-6 items-center">
          <div className="col-span-12 lg:col-span-3 text-[14px] text-[var(--ink)]">
            <AnalyzingIndicator text="분석 중" />
          </div>
          <div className="col-span-12 lg:col-span-9">
            <div className="flex items-baseline justify-between mb-2 text-[13px] text-[var(--ink-muted)]">
              <span>진행률</span>
              <span className="text-[var(--ink)] tabular-nums">{pct.toFixed(0)}%</span>
            </div>
            <div className="h-px w-full bg-[var(--line)]">
              <div
                className="h-px bg-[var(--ink)] transition-[width] duration-700"
                style={{ width: `${Math.max(pct, 2)}%` }}
              />
            </div>
          </div>
        </section>
      )}

      {resultFailed && (
        <div className="mt-10 panel text-center py-12">
          <p className="text-[17px] font-bold mb-2">지원자 명부를 불러오지 못하였습니다.</p>
          <p className="text-[13.5px] text-[var(--ink-muted)]">잠시 후 새로고침해 주십시오.</p>
        </div>
      )}

      {result?.results && (
        <>
          <div className="flex items-end justify-between mt-10 mb-4">
            <h2 className="flex items-center gap-2.5 text-[20px] font-bold tracking-[-0.01em]">
              <span className="mark" />
              지원자 명부
              <span className="text-[15px] font-semibold text-[var(--ink-muted)]">
                {result.results.length}명
                {isRunning && status.progress.total > result.results.length && (
                  <span className="ml-2 text-[var(--secondary-2)]">
                    · 분석 중 (전체 {status.progress.total}명, 잠시 후 자동 갱신)
                  </span>
                )}
              </span>
            </h2>
            {!reviewer && (
              <div className="flex items-center gap-3">
                {exportBlocked ? (
                  <button type="button" disabled title={exportBlocked} className="btn-ghost inline-flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed">
                    <Download size={13} /> CSV
                  </button>
                ) : (
                  <a href={api.resultCsvUrl(id)} className="btn-ghost inline-flex items-center gap-2" target="_blank" rel="noreferrer">
                    <Download size={13} /> CSV
                  </a>
                )}
                <BulkPdfButton jobId={id} blocked={exportBlocked} />
              </div>
            )}
          </div>

          <div className="bg-[var(--paper)] border border-[var(--line-strong)] rounded-xl overflow-hidden">
            <div className="grid grid-cols-12 gap-4 px-4 py-3 border-b border-[var(--line-strong)] text-[13.5px] font-semibold tracking-wide text-[var(--ink-muted)] bg-[var(--bg-2)]">
              <div className="col-span-1">No.</div>
              <div className="col-span-3">지원자</div>
              <div className="col-span-2 text-right">직무적합 평균</div>
              <div className="col-span-1 text-center">게재</div>
              <div className="col-span-4">종합 요약</div>
              <div className="col-span-1"></div>
            </div>
            {result.results.map((a, i) => {
              const fitVals = Object.values(a.scores?.job_fit ?? {});
              const fitAvg100 =
                fitVals.length > 0
                  ? (fitVals.reduce((s, v) => s + v.score, 0) / fitVals.length) * 10
                  : null;
              const meta = perApplicantById.get(a.applicant_id);
              return (
                <Link
                  key={a.applicant_id}
                  href={`/jobs/${id}/applicants/${encodeURIComponent(a.applicant_id)}`}
                  className="grid grid-cols-12 gap-4 items-center px-4 py-4 border-b border-[var(--line)] last:border-b-0 hover:bg-[var(--bg-2)] group transition"
                >
                  <div className="col-span-1 text-[13.5px] tabular-nums text-[var(--ink-muted)]">
                    {String(i + 1).padStart(3, "0")}
                  </div>
                  <div className="col-span-3">
                    <div className="text-[16.5px] font-medium text-[var(--ink)] group-hover:underline underline-offset-4 decoration-[var(--secondary)]">
                      {a.applicant_id}
                    </div>
                    {a.job_field && (
                      <div className="text-[16.5px] text-[var(--ink-soft)] mt-0.5">
                        {a.job_field}
                      </div>
                    )}
                  </div>
                  <div className="col-span-2 text-right">
                    {fitAvg100 == null ? (
                      <span className="text-[14px] text-[var(--ink-soft)]">미산출</span>
                    ) : (
                      <>
                        <span className="serif text-[22px] text-[var(--ink)] tabular-nums">
                          {fitAvg100.toFixed(0)}
                        </span>
                        <span className="text-[12.5px] text-[var(--ink-muted)] ml-1">/ 100점</span>
                      </>
                    )}
                  </div>
                  <div className="col-span-1 text-center text-[13.5px] tabular-nums">
                    {summaryFailed ? (
                      <span className="text-[var(--ink-soft)]" title="게재 현황을 불러오지 못하였습니다">확인 불가</span>
                    ) : meta && meta.totalPapers > 0 ? (
                      <>
                        <span className="text-[var(--ink)]">
                          {meta.analyzed} / {meta.totalPapers}건
                        </span>
                        {meta.pendingPapers + meta.failedPapers > 0 && (
                          <div className="mt-0.5 text-[12px] text-[var(--ink-muted)] whitespace-nowrap">
                            {meta.pendingPapers > 0 ? "분석 중" : `실패 ${meta.failedPapers}건`}
                          </div>
                        )}
                      </>
                    ) : (
                      <span className="text-[var(--ink-soft)]">없음</span>
                    )}
                  </div>
                  <div className="col-span-4 text-[16px] leading-[1.55] text-[var(--ink-muted)] line-clamp-2">
                    {a.summary?.overall || (
                      <span className="text-[var(--ink-soft)]">미산출</span>
                    )}
                  </div>
                  <div className="col-span-1 flex items-center justify-end gap-2">
                    {!reviewer && <ApplicantPdfButton jobId={id} applicantId={a.applicant_id} />}
                    {!reviewer && <ApplicantDeleteButton jobId={id} applicantId={a.applicant_id} />}
                    <ArrowUpRight
                      size={14}
                      strokeWidth={1.6}
                      className="text-[var(--ink-muted)] opacity-0 group-hover:opacity-100 transition"
                    />
                  </div>
                </Link>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

function failureSummaryLine(failures: JobFailuresResponse | null): string {
  if (!failures) return "분석 중 오류가 발생하였습니다.";
  if (failures.job_cause) {
    return `${failures.job_cause.title}. ${failures.job_cause.description}`;
  }
  if (failures.groups.length > 0) {
    const top = failures.groups.reduce((a, b) => (b.count > a.count ? b : a));
    return `실패 ${failures.failed_applicants}명, 가장 많은 원인은 ${top.title}입니다.`;
  }
  if (failures.legacy) {
    return `상세 원인이 기록되지 않은 지원자 ${failures.legacy_count}명`;
  }
  return "분석 중 오류가 발생하였습니다.";
}

function Stat({
  label,
  valueNode,
  sub,
  className = "",
}: {
  label: string;
  valueNode: React.ReactNode;
  sub?: string;
  className?: string;
}) {
  return (
    <div className={`flex items-baseline gap-3 ${className}`}>
      <div className="shrink-0 text-[13px] text-[var(--ink-muted)]">{label}</div>
      <div className="min-w-0">
        {valueNode}
        {sub && <div className="text-[12px] text-[var(--bad)] mt-1">{sub}</div>}
      </div>
    </div>
  );
}


