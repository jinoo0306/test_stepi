import Link from "next/link";
import { LayoutDashboard } from "lucide-react";
import PageHeader from "@/components/page-header";
import { Bar, SkeletonTable } from "@/components/page-skeleton";

export default function Loading() {
  return (
    <div className="px-6 lg:px-10 py-9 max-w-[1480px] mx-auto">
      <PageHeader
        eyebrow="지원자 분석"
        icon={LayoutDashboard}
        title="분석 현황"
        aside={
          <Link href="/jobs/new" className="btn-primary">
            + 신규 분석 생성
          </Link>
        }
      />
      <section className="mt-8">
        <div className="flex items-center mb-4 min-h-10">
          <Bar className="h-6 w-32" />
        </div>
        <SkeletonTable rows={8} />
      </section>
    </div>
  );
}
