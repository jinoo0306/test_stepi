import type { PrelimFinalRow } from "@/lib/api";

export type Filter = "all" | PrelimFinalRow["st"];

export const FILTERS: [Filter, string][] = [
  ["all", "전체"],
  ["confirm", "위배 확정"],
  ["hold", "보류"],
  ["", "미판정"],
  ["dismiss", "문제 없음"],
];

// 판정 필터는 주소 st 에 둠(전체는 없음, 미판정은 none). 모르는 값은 전체
export const stOf = (k: Filter) => (k === "all" ? null : k || "none");
export const filterOf = (st: string | null): Filter => FILTERS.find(([k]) => stOf(k) === st)?.[0] ?? "all";
