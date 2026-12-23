"use client";

import { useSearchParams } from "next/navigation";

/** 리뷰어가 볼 수 없는 주소를 열어 분석 현황으로 옮겨졌을 때 까닭을 한 줄로 알림(proxy.ts 가 ?denied=1 을 붙임) */
export default function DeniedNotice() {
  if (useSearchParams().get("denied") !== "1") return null;
  return (
    <p role="alert" className="px-6 lg:px-10 pt-6 max-w-[1480px] mx-auto text-[14px] text-[var(--bad)]">
      이 계정으로는 볼 수 없는 화면입니다.
    </p>
  );
}
