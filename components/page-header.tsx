import Link from "next/link";
import { ChevronLeft, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

interface Props {
  /** 상단 컨텍스트 라벨 (예: 지원자 분석) */
  eyebrow?: string;
  icon?: LucideIcon;
  title: ReactNode;
  description?: ReactNode;
  /** 설명 문구 폭 제한(64ch)을 풀어 가능한 한 한 줄로 */
  wideDescription?: boolean;
  /** 우측 액션/통계 클러스터 */
  aside?: ReactNode;
  /** 뒤로가기 링크 */
  back?: { href: string; label: string };
  /** 제목 바로 옆에 둘 링크·단추(h1 밖) */
  titleExtra?: ReactNode;
}

export default function PageHeader({ eyebrow, icon: Icon, title, description, wideDescription, aside, back, titleExtra }: Props) {
  const h1 = (
    <h1 className="text-[clamp(27px,3.1vw,34px)] font-bold tracking-[-0.02em] leading-[1.12] text-[var(--ink)]">{title}</h1>
  );
  return (
    <header className="relative">
      {back && (
        <Link
          href={back.href}
          className="inline-flex items-center gap-1 text-[13.5px] text-[var(--ink-muted)] hover:text-[var(--ink)] mb-5 transition"
        >
          <ChevronLeft size={15} /> {back.label}
        </Link>
      )}

      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5 pb-5">
        {/* 옆 상자가 넓으면 제목을 짓누르지 않고 상자가 아래 줄로 내려가게 함 */}
        <div className="min-w-[min(240px,100%)] flex-1">
          {eyebrow && (
            <div className="flex items-center gap-2.5 mb-3">
              {Icon && <Icon size={15} strokeWidth={2} className="text-[var(--s-600)]" />}
              <span className="text-[12.5px] font-bold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
                {eyebrow}
              </span>
            </div>
          )}
          {titleExtra ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              {h1}
              {titleExtra}
            </div>
          ) : (
            h1
          )}
          {/* whitespace-pre-line: 설명문의 줄바꿈을 요청서에 지정된 위치 그대로 보여줌 */}
          {description && (
            <p className={`mt-3 whitespace-pre-line text-[15px] leading-[1.7] text-[var(--ink-muted)] ${wideDescription ? "" : "max-w-[64ch]"}`}>
              {description}
            </p>
          )}
        </div>

        {aside && <div className="shrink-0 max-w-full flex flex-col items-end gap-3">{aside}</div>}
      </div>

      {/* 시그니처 베이스라인: 풀폭 골드 라인 */}
      <div className="h-[3px] w-full bg-[var(--secondary)]" />
    </header>
  );
}
