export const TAB_KEYS = ["summary", "essay", "attach", "pref", "inx", "exx", "final", "person"] as const;
export type TabKey = (typeof TAB_KEYS)[number];

// 주소의 모르는 탭 값은 요약 탭으로 봄
export const tabOf = (v: string | null): TabKey =>
  (TAB_KEYS as readonly string[]).includes(v ?? "") ? (v as TabKey) : "summary";
