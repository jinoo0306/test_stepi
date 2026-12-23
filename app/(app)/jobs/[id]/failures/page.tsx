import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { api, ApiError, asError, isNotFound, type FailedApplicant, type FailureGroup } from "@/lib/api";
import { formatStamp } from "@/lib/format-date";
import PageHeader from "@/components/page-header";
import TabTitle from "@/components/tab-title";
import JobAutoRefresh from "../auto-refresh";

export const dynamic = "force-dynamic";

export default async function FailuresPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [failuresRes, status] = await Promise.all([api.getFailures(id).catch(asError), api.getStatus(id).catch(() => null)]);

  // 삭제 항목에 있는 분석은 분석 보고의 안내로 모음
  if (failuresRes instanceof ApiError && failuresRes.status === 410) redirect(`/jobs/${id}`);
  if (failuresRes instanceof Error) {
    return (
      <div className="px-6 lg:px-10 py-9 max-w-[1480px] mx-auto">
        <PageHeader back={{ href: `/jobs/${id}`, label: "분석 보고" }} eyebrow="지원자 분석" title="실패 원인" />
        <div className="mt-10 panel text-center py-16">
          <h2 className="text-[22px] font-bold mb-2">
            {isNotFound(failuresRes) ? "분석을 찾을 수 없습니다." : "실패 원인을 불러오지 못하였습니다."}
          </h2>
          <p className="text-[16px] text-[var(--ink-muted)] tabular-nums">
            {isNotFound(failuresRes) ? "주소가 변경되었거나 존재하지 않는 분석입니다." : `잠시 후 새로고침해 주십시오. 분석 번호: ${id}`}
          </p>
          {isNotFound(failuresRes) && (
            <Link href="/jobs" className="btn-primary inline-block mt-6">
              분석 목록으로 이동
            </Link>
          )}
        </div>
      </div>
    );
  }

  const { running, total, failed_applicants, failed_attempts, legacy, legacy_count, job_cause, groups } = failuresRes;
  const headline =
    failed_attempts > failed_applicants
      ? `실패 ${failed_applicants}명, 오류 ${failed_attempts}회(전체 ${total}명 중)`
      : `실패 ${failed_applicants}명 (전체 ${total}명 중)`;
  const isEmpty = failed_applicants === 0 && !job_cause;

  return (
    <div className="px-6 lg:px-10 py-9 max-w-[1480px] mx-auto fade-up">
      <TabTitle name={status?.request_id} />
      {running && <JobAutoRefresh />}

      <PageHeader
        back={{ href: `/jobs/${id}`, label: "분석 보고" }}
        eyebrow="지원자 분석"
        title="실패 원인"
        description={headline}
      />

      {running && (
        <div className="mt-8 text-[15px] text-[var(--secondary-2)]">
          분석이 진행 중입니다. 현재까지 기록된 실패 내역만 표시합니다.
        </div>
      )}

      {isEmpty ? (
        <div className="mt-10 panel text-center py-16">
          <p className="text-[15px] text-[var(--ink-muted)]">실패한 지원자가 없습니다.</p>
        </div>
      ) : (
        <div className="mt-8 flex flex-col gap-5">
          {job_cause && (
            <div className="panel">
              <div className="panel-head">
                <h2 className="flex items-center gap-2 text-[20px] font-bold">
                  <AlertTriangle size={15} className="text-[var(--bad)]" />
                  {job_cause.title}
                </h2>
              </div>
              <p className="text-[16px] text-[var(--ink-muted)] leading-[1.7]">{job_cause.description}</p>
              <p className="mt-2 text-[13.5px] text-[var(--ink)]">{job_cause.guidance}</p>
              {job_cause.unprocessed_count > 0 && (
                <p className="mt-2 text-[15px] text-[var(--ink-muted)]">
                  분석이 중단되어 {job_cause.unprocessed_count}명을 처리하지 못하였습니다.
                </p>
              )}
              {job_cause.code === "unknown" && job_cause.raw_summary && (
                <details className="mt-3">
                  <summary className="text-[15px] text-[var(--secondary-2)] cursor-pointer">오류 원문 보기</summary>
                  <div className="mt-2 text-[12.5px] tabular-nums text-[var(--ink-muted)] break-all">
                    {job_cause.raw_summary}
                  </div>
                </details>
              )}
            </div>
          )}

          {legacy && (
            <div className="panel">
              <h2 className="text-[20px] font-bold mb-1.5">상세 원인이 기록되지 않은 지원자 {legacy_count}명</h2>
              <p className="text-[16px] text-[var(--ink-muted)]">
                실패 원인 기록 기능 도입 이전에 실행된 분석이거나 기록 저장에 실패한 경우입니다.
              </p>
            </div>
          )}

          {groups.map((group) => (
            <FailureGroupPanel key={group.code} group={group} />
          ))}
        </div>
      )}
    </div>
  );
}

function FailureGroupPanel({ group }: { group: FailureGroup }) {
  return (
    <div className="panel">
      <div className="panel-head">
        <h2 className="text-[20px] font-bold">
          {group.title} <span className="text-[var(--ink-muted)] font-normal">{group.count}명</span>
        </h2>
      </div>
      <p className="text-[16px] text-[var(--ink-muted)] leading-[1.7]">{group.description}</p>
      <p className="mt-2 text-[13.5px] text-[var(--ink)]">{group.guidance}</p>

      <div className="mt-4 border-t border-[var(--line)] pt-3">
        <div className="grid grid-cols-12 gap-4 px-1 pb-2 text-[13.5px] font-semibold tracking-wide text-[var(--ink-muted)]">
          <div className="col-span-3">지원자 번호</div>
          <div className="col-span-3">지원분야</div>
          <div className="col-span-4">마지막 실패 시각</div>
          <div className="col-span-2 text-right">오류 횟수</div>
        </div>
        {group.applicants.map((a) => (
          <ApplicantRow key={a.applicant_id} applicant={a} />
        ))}
      </div>

      {(group.code === "unknown" || group.applicants.some((a) => a.raw_summary)) && (
        <details className="mt-4">
          <summary className="text-[15px] text-[var(--secondary-2)] cursor-pointer">오류 원문 보기</summary>
          <div className="mt-2 flex flex-col gap-1">
            {group.applicants.map((a) => (
              <div key={a.applicant_id} className="text-[12.5px] tabular-nums text-[var(--ink-muted)] break-all">
                {a.applicant_id}: {a.raw_summary ?? "없음"}
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

function ApplicantRow({ applicant }: { applicant: FailedApplicant }) {
  const repeated = applicant.attempt_count > 1;
  return (
    <div className="px-1 py-2 border-b border-[var(--line)] last:border-b-0 text-[13.5px]">
      <div className="grid grid-cols-12 gap-4">
        <div className="col-span-3 text-[var(--ink)]">{applicant.applicant_id}</div>
        <div className="col-span-3 text-[var(--ink-muted)]">{applicant.job_field ?? "없음"}</div>
        <div className="col-span-4 tabular-nums text-[var(--ink-muted)]">{formatStamp(applicant.failed_at)}</div>
        <div className={`col-span-2 text-right tabular-nums ${repeated ? "text-[var(--bad)]" : "text-[var(--ink-muted)]"}`}>
          {applicant.attempt_count}회
        </div>
      </div>
      {repeated && (
        <details className="mt-1.5">
          <summary className="text-[13px] text-[var(--secondary-2)] cursor-pointer">오류 이력 보기</summary>
          <div className="mt-1.5 flex flex-col gap-1">
            {applicant.attempts.map((a, i) => (
              <div key={`${a.failed_at}-${i}`} className="flex gap-3 text-[13px] text-[var(--ink-muted)]">
                <span className="tabular-nums">{formatStamp(a.failed_at)}</span>
                <span className="text-[var(--ink)]">{a.title}</span>
                {a.raw_summary && <span className="tabular-nums break-all">{a.raw_summary}</span>}
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
