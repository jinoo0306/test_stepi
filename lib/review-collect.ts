import type { FeedbackEntry } from "./api";

/** 모아 보기 항목 하나: 피드백 자리(component, item_key), 화면 이름, 누르면 찾아갈 칸(data-ask) */
export type ReviewItem = { component: string; itemKey: string; name: string; sub?: string; ask: string };

/** 리뷰 모아 보기 표(ACCT-002 FR-018): 관리자(reviewerId null)는 역할이 리뷰어인 줄만, 리뷰어는 자기 줄만(응답의 역할 칸이 비어 옴) */
export function collectReviews(items: ReviewItem[], feedback: FeedbackEntry[], reviewerId: string | null) {
  const keep = feedback.filter((f) => (reviewerId ? f.account === reviewerId : f.account_role === "reviewer"));
  const groups = items
    // 면접 질문 번호는 모델이 낸 값이라 겹칠 수 있음
    .filter((item, i) => items.findIndex((x) => x.ask === item.ask) === i)
    .map((item) => ({
      item,
      rows: keep
        .filter((f) => f.component === item.component && f.item_key === item.itemKey)
        .sort((a, b) => a.account.localeCompare(b.account)),
    }))
    .filter((g) => g.rows.length > 0);
  const rows = groups.flatMap((g) => g.rows);
  return { groups, count: rows.length, reviewers: new Set(rows.map((f) => f.account)).size };
}
