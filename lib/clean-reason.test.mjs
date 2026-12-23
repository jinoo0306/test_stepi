// 돌리기: node --test lib/clean-reason.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { noEvidenceReason } from "./clean-reason.ts";

test("근거가 없다고만 적은 사유", () => {
  for (const r of [
    "자기소개서에 혁신성 관련 구체적 경험 또는 제안이 없음",
    "자신이 언급한 내용에서 혁신성에 해당하는 구체적 사례나 제안이 없음",
    "자기소개서에 혁신성 관련 구체적 경험 또는 제안이 없음.",
    "  협업 경험이 없습니다. ",
  ]) assert.equal(noEvidenceReason(r), true, r);
});

test("없음이 섞여도 근거가 있는 사유와 빈 사유", () => {
  for (const r of [
    "7년간 담당한 과제의 결과 보고를 한 번도 기한을 넘긴 적이 없으며, 일정이 어려워질 경우 미리 알림",
    "통계 부록을 맡았으나 변수 정의 차이로 일관성 없었고, 혼자 표를 재작성함",
    "실증 과제가 늦었지만 중단 없이 마칠 수 있도록 협의를 이끌어냄",
    "팀 과제 경험은 있으나 여러 사람을 이끈 경험이 없음",
    "학회 발표 경험이 많고, 공동 연구 경험이 없음",
    "학회 발표 경험이 많음. 공동 연구 경험이 없음",
    "팀 활동 중 갈등이 없음",
    "이후 프로젝트에서 수치 오차 없음",
    "",
    null,
  ]) assert.equal(noEvidenceReason(r), false, String(r));
});
