// 전체 지원자 PDF 의 실패 까닭 시험. 돌리기: node --test lib/bulk-pdf.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { stopReason } from "./bulk-pdf.ts";

const LOG = 'Locator.wait_for: Timeout 90000ms exceeded.\nCall log:\n  - waiting for get_by_text("불러오는 중")';
const LOGIN = "세션이 만료되었습니다. 다시 로그인한 뒤 시도해 주십시오.";
const why = (failed, total = failed.length, error = "PDF 를 한 장도 만들지 못하였습니다: ...") => stopReason({ failed, total, error });

test("모두 실패: 영어 기록은 건너뛰고 한글 까닭을 찾음", () => {
  assert.equal(why([`R-01: ${LOG}`, `R-02: ${LOG}`]), "");
  assert.equal(why([`R-01: ${LOG}`, `R-02: ${LOGIN}`]), LOGIN);
  assert.equal(why(["R-01: 내용을 불러오지 못하였습니다 (talent)"]), "내용을 불러오지 못하였습니다");
});

test("일부만 실패한 뒤 작업이 멈추면 그 사람의 까닭을 쓰지 않음", () => {
  assert.equal(why([`R-01: ${LOGIN}`], 100, "[Errno 28] No space left on device"), "");
  assert.equal(why([], 5, null), "");
});
