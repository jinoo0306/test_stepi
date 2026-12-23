// 돌리기: node --test lib/ai-usage.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { aiUsageHeadline } from "./ai-usage.ts";

const done = (extra = {}) => ({ status: "succeeded", stale: false, last_success: { score: 99.5, threshold_applied: true, ...extra } });

test("기준과 비교하지 않은 점수는 위쪽 카드와 인쇄의 작은 글에 그렇다고 적음", () => {
  assert.deepEqual(aiUsageHeadline(done({ threshold_applied: false })), { value: "99.5", unit: " / 100점", sub: "비교 안 함(80자 미만 답변 있음)" });
  assert.equal(aiUsageHeadline({ ...done({ threshold_applied: false }), stale: true }).sub, "이전 입력 · 재분석 필요 · 비교 안 함(80자 미만 답변 있음)");
});

test("기준과 비교한 점수와 비교 여부가 없는 옛 결과는 그대로", () => {
  assert.equal(aiUsageHeadline(done()).sub, "");
  assert.equal(aiUsageHeadline(done({ threshold_applied: undefined })).sub, "");
});
