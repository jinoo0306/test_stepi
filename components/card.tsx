/** 카드: 흰 surface + 액센트 바 마커 헤더 (번호 없이 섹션 구분) */
export default function Card({
  title,
  badge,
  desc,
  action,
  className,
  ask,
  children,
}: {
  title: string;
  /** 제목 옆 표식 */
  badge?: React.ReactNode;
  desc?: string;
  action?: React.ReactNode;
  className?: string;
  /** 분석 결과 질문 근거와 리뷰 모아 보기가 찾아오는 칸 이름(lib/show-source.ts) */
  ask?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`panel ${className ?? ""}`} data-ask={ask}>
      <div className="pb-3.5 mb-4 border-b border-[var(--line)]">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex flex-wrap items-center gap-2.5">
            <span className="mark" />
            <h2 className="text-[20px] font-bold tracking-[-0.012em] text-[var(--ink)]">{title}</h2>
            {badge}
          </div>
          {action && <div className="flex items-center gap-3 shrink-0">{action}</div>}
        </div>
        {desc && (
          <p className="mt-1.5 text-[17px] text-[var(--ink-muted)] leading-[1.6] break-keep whitespace-pre-line">
            {desc}
          </p>
        )}
      </div>
      {children}
    </section>
  );
}
