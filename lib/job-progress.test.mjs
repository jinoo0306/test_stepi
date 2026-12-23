// P1-03 실패 표시 시험. 돌리기: node --test lib/job-progress.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { failedLabel, failedPeople, showFailureNotice } from "./job-progress.ts";

const p = (total, done, failed, failed_applicants) => ({ total, done, failed, failed_applicants });

test("재시도로 모두 끝난 작업(failed=3, failed_applicants=0, done=total=3)은 실패를 그리지 않음", () => {
  const prog = p(3, 3, 3, 0);
  assert.equal(failedPeople(prog), 0);
  assert.equal(failedLabel(prog), null);
  assert.equal(failedLabel(prog, false), null);
  assert.equal(showFailureNotice({ status: "done", progress: prog, error: null }), false);
});

test("진짜 일부 실패는 그대로 보임", () => {
  const prog = p(5, 3, 4, 2);
  assert.equal(failedLabel(prog), "실패 2명, 오류 4회");
  assert.equal(failedLabel(prog, false), "실패 2명");
  assert.equal(showFailureNotice({ status: "done", progress: prog, error: null }), true);
});

test("작업 전체 오류는 실패 인원이 0 이어도 경고를 띄움", () => {
  const prog = p(3, 0, 0, 0);
  assert.equal(showFailureNotice({ status: "failed", progress: prog, error: null }), true);
  assert.equal(showFailureNotice({ status: "running", progress: prog, error: "등록 실패" }), true);
  assert.equal(failedLabel(prog), null);
});

test("failed_applicants 를 주지 않는 옛 서버는 오류 횟수로 셈", () => {
  const prog = { total: 3, done: 1, failed: 2 };
  assert.equal(failedPeople(prog), 2);
  assert.equal(failedLabel(prog), "실패 2명");
  assert.equal(showFailureNotice({ status: "done", progress: prog }), true);
});
