// 리뷰 모아 보기 묶음 시험(ACCT-002 CHG-004). 돌리기: node --test lib/review-collect.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { collectReviews } from "./review-collect.ts";

// 화면 자리 순서
const items = [
  { component: "summary_overall", itemKey: "", name: "종합 요약", ask: "summary" },
  { component: "overall_comment", itemKey: "", name: "종합 의견", ask: "overall_comment" },
  { component: "job_fit", itemKey: "전문성", name: "직무적합 역량별 근거", sub: "전문성", ask: "job_fit:전문성" },
  { component: "job_fit", itemKey: "상호협력", name: "직무적합 역량별 근거", sub: "상호협력", ask: "job_fit:상호협력" },
  { component: "research_summary", itemKey: "", name: "학술지 게재 이력", ask: "research_summary" },
];

const row = (component, item_key, account, role, extra = {}) => ({
  job_id: "1", applicant_id: "a", component, item_key, account, rating: true, comment: null,
  account_role: role, account_status: role ? "active" : null, created_at: "", updated_at: "", ...extra,
});

// 관리자가 받는 응답: 순서를 섞어 둠
const adminFeed = [
  row("research_summary", "", "qareview1", "reviewer"),
  row("job_fit", "상호협력", "qareview2", "reviewer", { rating: false, comment: "긴 의견" }),
  row("job_fit", "상호협력", "qareview1", "reviewer", { rating: false }),
  row("summary_overall", "", "qaadmin", "admin"), // 관리자 평가
  row("job_fit", "전문성", "qaadmin", "admin", { rating: null, comment: "관리자 옛 의견" }),
  row("summary_overall", "", "", null), // 계정 없는 옛 줄
  row("job_fit", "전문성", "gone", null), // 삭제된 계정
  row("overall_comment", "", "qareview9", "reviewer", { rating: null, comment: "사용 중지 리뷰어", account_status: "disabled" }),
  row("summary_overall", "", "qareview1", "reviewer"),
  row("interview_question", "77", "qareview2", "reviewer"), // 지금 결과에 없는 항목
];

const shape = (r) => r.groups.map((g) => [g.item.ask, g.rows.map((f) => f.account)]);

test("ACCT-002/AC-035 관리자: 리뷰어 줄만 화면 자리 순서로 묶고 항목 안은 아이디순", () => {
  const r = collectReviews(items, adminFeed, null);
  assert.deepEqual(shape(r), [
    ["summary", ["qareview1"]],
    ["overall_comment", ["qareview9"]],
    ["job_fit:상호협력", ["qareview1", "qareview2"]],
    ["research_summary", ["qareview1"]],
  ]);
});

test("ACCT-002/AC-035 관리자: 사용 중지 리뷰어는 들어가고 관리자·계정 없음·삭제된 계정·없는 항목은 빠지고 세지 않음", () => {
  const r = collectReviews(items, adminFeed, null);
  assert.equal(r.count, 5);
  assert.equal(r.reviewers, 3);
  const all = r.groups.flatMap((g) => g.rows.map((f) => f.account));
  for (const gone of ["qaadmin", "", "gone"]) assert.ok(!all.includes(gone), gone);
});

test("ACCT-002/AC-037 리뷰어: 자기 것만(응답의 역할 칸은 비어 옴)", () => {
  const feed = [
    row("job_fit", "전문성", "qareview1", null),
    row("summary_overall", "", "qareview1", null),
    row("summary_overall", "", "qareview2", null),
    row("interview_question", "77", "qareview1", null),
  ];
  const r = collectReviews(items, feed, "qareview1");
  assert.deepEqual(shape(r), [
    ["summary", ["qareview1"]],
    ["job_fit:전문성", ["qareview1"]],
  ]);
  assert.equal(r.count, 2);
});

test("ACCT-002/AC-037 리뷰어: 남긴 것이 없으면 묶음 0", () => {
  const r = collectReviews(items, [row("summary_overall", "", "qareview2", null)], "qareview1");
  assert.deepEqual(r, { groups: [], count: 0, reviewers: 0 });
});

test("ACCT-002/AC-035 번호가 겹친 면접 질문은 한 번만 묶고 한 번만 셈", () => {
  const q = { component: "interview_question", itemKey: "3", name: "추천 면접 질문", ask: "interview_question:3" };
  const r = collectReviews([{ ...q, sub: "01 앞" }, { ...q, sub: "02 뒤" }], [row("interview_question", "3", "qareview1", "reviewer")], null);
  assert.deepEqual(r.groups.map((g) => g.item.sub), ["01 앞"]);
  assert.equal(r.count, 1);
});
