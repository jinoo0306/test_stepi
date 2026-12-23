import Link from "next/link";
import { LayoutDashboard } from "lucide-react";
import PageHeader from "@/components/page-header";
import { api, viewerIsReviewer } from "@/lib/api";
import JobAutoRefresh from "./[id]/auto-refresh";
import JobList from "./job-list";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const list = await api.listJobs({ limit: 200 }).catch(() => null);
  const reviewer = await viewerIsReviewer();
  const jobs = list?.items ?? [];
  const hasActive = jobs.some((j) => j.status === "running" || j.status === "pending");

  return (
    <div className="px-6 lg:px-10 py-9 max-w-[1480px] mx-auto fade-up">
      {(hasActive || list === null) && <JobAutoRefresh />}
      <PageHeader
        eyebrow="지원자 분석"
        icon={LayoutDashboard}
        title="분석 현황"
        aside={
          !reviewer && (
            <Link href="/jobs/new" className="btn-primary">
              + 신규 분석 생성
            </Link>
          )
        }
      />

      {list === null ? (
        <div className="panel mt-8 py-16 text-center">
          <p className="text-[19px] font-bold mb-2">서버에 연결할 수 없습니다.</p>
          <p className="text-[13.5px] text-[var(--ink-muted)]">
            잠시 후 다시 시도해 주십시오.
          </p>
        </div>
      ) : jobs.length === 0 ? (
        <div className="panel mt-8 py-16 text-center">
          <p className="text-[22px] font-bold mb-3">분석 이력이 없습니다.</p>
          {reviewer ? (
            <p className="text-[14px] text-[var(--ink-muted)]">관리자가 지정한 분석만 보입니다.</p>
          ) : (
            <>
              <p className="text-[14px] text-[var(--ink-muted)]">
                자기소개서 엑셀 파일을 업로드하여 분석을 시작할 수 있습니다.
              </p>
              <Link href="/jobs/new" className="btn-primary inline-block mt-6">
                자기소개서 업로드
              </Link>
            </>
          )}
        </div>
      ) : (
        <JobList jobs={jobs} reviewer={reviewer} total={list.total} />
      )}
    </div>
  );
}
