// UIUX점검 15 시험. 돌리기: node --test lib/josa.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { withTopic } from "./josa.ts";

test("받침이 있으면 은, 없으면 는", () => {
  assert.equal(withTopic("성명"), "성명은");
  assert.equal(withTopic("채용명"), "채용명은");
  assert.equal(withTopic("전형"), "전형은");
  assert.equal(withTopic("계열"), "계열은");
  assert.equal(withTopic("기관명"), "기관명은");
  assert.equal(withTopic("비고"), "비고는");
  assert.equal(withTopic("ID"), "ID는");
});
