// PRELIM-007 시험. 돌리기: node --test "app/(app)/prelim/new/extras.test.mjs"
import assert from "node:assert/strict";
import { test } from "node:test";
import { acceptsName, minus2y, uploadExtras } from "./extras.ts";

test("PRELIM-007/AC-006 연구 종료일 기준 날짜는 평가기준일 2년 전, 2월 29일은 28일", () => {
  assert.equal(minus2y("2026-12-07"), "2024-12-07");
  assert.equal(minus2y("2028-02-29"), "2026-02-28");
  assert.equal(minus2y("2026-03-01"), "2024-03-01");
});

const A = { name: "연구목록.xlsx" }, B = { name: "인사기록.xlsx" }, A2 = { name: "연구목록2.xlsx" };

test("PRELIM-007/AC-003 고른 두 파일을 그 검토에 올림", async () => {
  const calls = [];
  const r = await uploadExtras("t1", { inx: A, work: B }, {}, async (t, k, f) => void calls.push([t, k, f.name]));
  assert.deepEqual(calls, [["t1", "inx", "연구목록.xlsx"], ["t1", "work", "인사기록.xlsx"]]);
  assert.deepEqual(r.fails, []);
  assert.deepEqual(r.done, { inx: A, work: B });
});

test("PRELIM-007/AC-004 고르지 않으면 아무것도 올리지 않음", async () => {
  const r = await uploadExtras("t1", { inx: null, work: null }, {}, async () => assert.fail("부르면 안 됨"));
  assert.deepEqual(r, { done: {}, fails: [] });
});

test("PRELIM-007/AC-005 한 파일이 실패해도 나머지는 올리고, 다시 실행하면 실패한 파일만 올림", async () => {
  const put = async (t, k) => {
    if (k === "inx") throw new Error("머리글 없음");
  };
  const r = await uploadExtras("t1", { inx: A, work: B }, {}, put);
  assert.deepEqual(r.done, { work: B });
  assert.deepEqual(r.fails.map((f) => [f.label, f.reason.message]), [["연구 목록", "머리글 없음"]]);
  const calls = [];
  const r2 = await uploadExtras("t1", { inx: A2, work: B }, r.done, async (t, k, f) => void calls.push([k, f.name]));
  assert.deepEqual(calls, [["inx", "연구목록2.xlsx"]]);
  assert.deepEqual(r2.done, { work: B, inx: A2 });
});

test("UIUX점검 2 고른 칸의 확장자가 아닌 파일은 거름", () => {
  assert.equal(acceptsName(".xlsx", "자기소개서.XLSX"), true);
  assert.equal(acceptsName(".xlsx,.xlsm", "지원정보.xlsm"), true);
  assert.equal(acceptsName(".xlsx", "bad.txt"), false);
  assert.equal(acceptsName(".xlsx,.csv", "목록.xlsx.txt"), false);
  assert.equal(acceptsName(".zip", "첨부"), false);
});
