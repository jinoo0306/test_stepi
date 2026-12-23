"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

interface Props {
  essayContent: ReactNode;
  paperContent: ReactNode;
  talentContent: ReactNode;
  /** 리뷰 모아 보기(ACCT-002 FR-018). 계정 없는 로그인에는 없음 */
  reviewContent?: ReactNode;
}

type Tab = "essay" | "paper" | "talent" | "review";

// 고른 탭은 검토 결과 화면처럼 주소(?tab=)에 둬서 새로고침·뒤로 가기 뒤에도 남김
function show(next: Tab) {
  const q = new URLSearchParams(window.location.search);
  if ((q.get("tab") ?? "essay") === next) return;
  if (next === "essay") q.delete("tab");
  else q.set("tab", next);
  const qs = q.toString();
  window.history.pushState(null, "", qs ? `?${qs}` : window.location.pathname);
}

export default function DetailTabs({
  essayContent,
  paperContent,
  talentContent,
  reviewContent,
}: Props) {
  const raw = useSearchParams().get("tab");
  const tab: Tab = raw === "paper" || raw === "talent" || (raw === "review" && reviewContent) ? raw : "essay";
  // 한 번이라도 연 탭만 그림
  //
  // 전에는 세 탭을 다 그려 놓고 CSS 로 숨겼음. 그러면 인재상 탭을 열지 않는 사람도
  // 34유형 채점과 오각형 계산을 매 지원자 페이지마다 지불함
  // 한 번 연 뒤에는 숨기기만 해서, 다시 돌아왔을 때 펼침 상태가 남아 있게 함
  const [visited, setVisited] = useState<Tab[]>([tab]);
  if (!visited.includes(tab)) setVisited([...visited, tab]);

  // 분석 결과 질문의 근거나 리뷰 모아 보기의 항목을 누르면 그 칸이 있는 탭으로 옮김(lib/show-source.ts)
  useEffect(() => {
    const go = (e: Event) => show((e as CustomEvent<Tab>).detail);
    window.addEventListener("detail-tab", go);
    return () => window.removeEventListener("detail-tab", go);
  }, []);

  return (
    <div>
      <div className="flex gap-1 border-b border-[var(--line-strong)] mb-8 -mx-1">
        <TabButton active={tab === "essay"} onClick={() => show("essay")}>
          자기소개서 분석
        </TabButton>
        <TabButton active={tab === "paper"} onClick={() => show("paper")}>
          학술지 게재
        </TabButton>
        <TabButton active={tab === "talent"} onClick={() => show("talent")}>
          인재상 유형
        </TabButton>
        {reviewContent && (
          <TabButton active={tab === "review"} onClick={() => show("review")}>
            리뷰 모아 보기
          </TabButton>
        )}
      </div>
      <div className={tab === "essay" ? "block" : "hidden"}>
        {/* 모아 보기의 항목이 옮겨 갈 탭이라 같이 그려 둠. 누를 때 그리면 높이가 늦게 잡혀 자리가 어긋남 */}
        {(visited.includes("essay") || visited.includes("review")) && essayContent}
      </div>
      <div className={tab === "paper" ? "block" : "hidden"}>
        {visited.includes("paper") && paperContent}
      </div>
      <div className={tab === "talent" ? "block" : "hidden"}>
        {visited.includes("talent") && talentContent}
      </div>
      <div className={tab === "review" ? "block" : "hidden"}>
        {visited.includes("review") && reviewContent}
      </div>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`px-5 py-3 text-[14px] transition border-b-[3px] -mb-[1px] ${
        active
          ? "border-[var(--p-700)] text-[var(--ink)] font-semibold"
          : "border-transparent text-[var(--ink-muted)] hover:text-[var(--ink)]"
      }`}
    >
      {children}
    </button>
  );
}
