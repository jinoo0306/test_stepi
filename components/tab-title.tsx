"use client";

import { useLayoutEffect } from "react";

/** 브라우저 탭 제목 앞에 분석명을 둠(분석 두 개를 나란히 열어도 구분되게). 화면이 이미 받은 이름만 써서 조회가 늘지 않음 */
export default function TabTitle({ name }: { name?: string | null }) {
  // document.title 은 이어진 공백을 하나로 줄여 돌려주므로 미리 맞춤
  const label = (name || "").replace(/^excel:/, "").replace(/\s+/g, " ").trim();
  useLayoutEffect(() => {
    if (!label) return;
    const base = document.title;
    const mine = `${label} · ${base}`;
    // 화면이 저절로 새로고침되면 Next 가 제목을 새로 끼워 넣어 기본 제목으로 돌아가므로 그때만 다시 붙임(지원자 PDF 단추가 파일명으로 쓰려고 바꾼 제목은 둠)
    const put = () => {
      if (document.title === base) document.title = mine;
    };
    put();
    const watch = new MutationObserver(put);
    watch.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => {
      watch.disconnect();
      if (document.title === mine) document.title = base;
    };
  }, [label]);
  return null;
}
