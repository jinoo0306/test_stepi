import { LayoutDashboard } from "lucide-react";
import PageHeader from "@/components/page-header";
import { Bar, SkeletonTable } from "@/components/page-skeleton";

// 화면 머리(제목·상태 칸 이름)만 글자로 두고 분석명·숫자·지원자 명부는 막대로
export default function Loading() {
  return (
    <div className="px-6 lg:px-10 py-9 max-w-[1480px] mx-auto">
      <PageHeader
        back={{ href: "/jobs", label: "분석 목록" }}
        eyebrow="지원자 분석"
        icon={LayoutDashboard}
        title="분석 보고"
        aside={
          <div aria-hidden="true" className="panel-soft !py-3.5 !px-5 max-w-full flex flex-wrap items-center gap-x-7 gap-y-3">
            <div className="grow basis-0 min-w-[14rem] flex items-center gap-3">
              <span className="text-[13px] text-[var(--ink-muted)]">분석명</span>
              <Bar className="h-5 w-40" />
            </div>
            {["상태", "진행", "생성 일시"].map((label) => (
              <div key={label} className="flex items-center gap-3">
                <span className="text-[13px] text-[var(--ink-muted)]">{label}</span>
                <Bar className="h-5 w-20" />
              </div>
            ))}
            <Bar className="h-9 w-16" />
          </div>
        }
      />
      <Bar className="mt-10 mb-4 h-6 w-32" />
      <SkeletonTable rows={8} />
    </div>
  );
}
