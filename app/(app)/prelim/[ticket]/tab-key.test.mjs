// UIUX점검 17 시험. 돌리기: 이 폴더에서 node --test tab-key.test.mjs (경로의 [ticket] 이 glob 으로 읽힘)
import assert from "node:assert/strict";
import { test } from "node:test";
import { tabOf } from "./tab-key.ts";

test("아는 탭 값은 그대로, 없거나 모르는 값은 요약", () => {
  assert.equal(tabOf("attach"), "attach");
  assert.equal(tabOf("person"), "person");
  assert.equal(tabOf(null), "summary");
  assert.equal(tabOf("NOPE"), "summary");
  assert.equal(tabOf("toString"), "summary");
});
