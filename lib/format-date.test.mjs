// 날짜 표기 시험. 돌리기: node --test lib/format-date.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { formatDate, formatDateTime, formatShortDateTime, formatStamp } from "./format-date.ts";

const KST = "Asia/Seoul";
const at = new Date("2026-11-26T07:57:03Z"); // KST 16:57

test("날짜는 온점 꼴, 시각은 24시간", () => {
  assert.equal(formatDate(at, KST), "2026. 11. 26.");
  assert.equal(formatDateTime(at, KST), "2026. 11. 26. 16:57");
  assert.equal(formatDateTime(new Date("2026-12-17T15:00:00Z"), KST), "2026. 12. 18. 00:00");
});

test("목록의 짧은 꼴은 올해가 아니면 연도까지", () => {
  assert.equal(formatShortDateTime(at, KST, new Date("2026-12-21T00:00:00Z")), "11. 26. 16:57");
  assert.equal(formatShortDateTime(at, KST, new Date("2027-01-02T00:00:00Z")), "2026. 11. 26. 16:57");
});

test("시간대를 안 주면 실행 환경 시각 그대로", () => {
  assert.equal(formatDateTime(new Date(2026, 11, 7, 10, 57)), "2026. 12. 07. 10:57");
});

test("서버가 준 글은 시간대 계산 없이 옮김", () => {
  assert.equal(formatStamp("2026-12-18T09:27:11"), "2026. 12. 18. 09:27");
  assert.equal(formatStamp("2026-12-18 09:27"), "2026. 12. 18. 09:27");
  assert.equal(formatStamp("2026-12-01"), "2026. 12. 01.");
  assert.equal(formatStamp("없음"), "없음");
});

test("읽을 수 없는 날짜는 -", () => {
  assert.equal(formatDate(new Date("x")), "-");
  assert.equal(formatShortDateTime(new Date("x")), "-");
});
