"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import type { ReactNode } from "react";
import { ChevronLeft } from "lucide-react";
import { Bar, Skeleton } from "@/components/page-skeleton";

const STATS = ["직무적합 평균", "AI 사용 의심도", "직군 적합도", "학술지 게재"];
const TABS = ["자기소개서 분석", "학술지 게재", "인재상 유형", "리뷰 모아 보기"];

// 지원자 상세와 같은 배치. 맨 위(돌아가기·지표 이름·탭)만 글자로 두고 지원자 번호·값·카드는 제목까지 막대로
// loading 은 params 를 받지 못해 주소에서 분석 번호를 읽음
export default function Loading() {
  const { id } = useParams<{ id: string }>();
  return (
    <div className="px-6 lg:px-10 py-8 max-w-[1480px] mx-auto">
      <div className="flex items-center justify-between gap-4 mb-5">
        <Link
          href={`/jobs/${id}`}
          className="inline-flex items-center gap-1 text-[13.5px] text-[var(--ink-muted)] hover:text-[var(--ink)] transition"
        >
          <ChevronLeft size={15} /> 분석 보고로 돌아가기
        </Link>
        <Bar className="h-11 w-28" />
      </div>

      <Skeleton label="지원자 정보를 불러오는 중입니다">
        <header className="panel">
          <div className="flex flex-wrap items-center justify-between gap-x-10 gap-y-5">
            <div className="min-w-0">
              <Bar className="h-4 w-40 mb-3" />
              <Bar className="h-[42px] w-64" />
              <Bar className="mt-2.5 h-5 w-48" />
            </div>
            <div className="flex items-stretch">
              {STATS.map((label) => (
                <div key={label} className="px-5 first:pl-0 last:pr-0 border-l border-[var(--line)] first:border-l-0">
                  <div className="text-[11.5px] font-bold uppercase tracking-[0.05em] text-[var(--ink-muted)] mb-1.5">{label}</div>
                  <Bar className="h-[31px] w-20" />
                  <Bar className="mt-1.5 h-[18px] w-16" />
                </div>
              ))}
            </div>
          </div>
        </header>

        <div className="mt-6">
          <div className="flex gap-1 border-b border-[var(--line-strong)] mb-8 -mx-1">
            {TABS.map((t, i) => (
              <span
                key={t}
                className={`px-5 py-3 text-[14px] border-b-[3px] -mb-[1px] ${i === 0 ? "border-[var(--p-700)] text-[var(--ink)] font-semibold" : "border-transparent text-[var(--ink-muted)]"}`}
              >
                {t}
              </span>
            ))}
          </div>
          <div className="mt-6 flex flex-col gap-5">
            <Card>
              <Bar className="h-6 w-[min(720px,95%)]" />
              <Bar className="mt-3 h-6 w-[min(560px,80%)]" />
              {[0, 1, 2].map((i) => (
                <Bar key={i} className="mt-5 h-4 w-[min(640px,90%)]" />
              ))}
            </Card>
            <Card>
              <Bar className="h-10 w-full" />
              <Bar className="mt-5 h-4 w-[min(480px,70%)]" />
              <Bar className="mt-3 h-4 w-[min(400px,60%)]" />
            </Card>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <Card>
                <Bar className="h-[300px] w-full" />
              </Card>
              <Card>
                <Bar className="h-[300px] w-full" />
              </Card>
            </div>
          </div>
        </div>
      </Skeleton>
    </div>
  );
}

function Card({ children }: { children: ReactNode }) {
  return (
    <section className="panel">
      <div className="flex items-center gap-2.5 pb-3.5 mb-4 border-b border-[var(--line)]">
        <Bar className="h-6 w-28" />
      </div>
      {children}
    </section>
  );
}
