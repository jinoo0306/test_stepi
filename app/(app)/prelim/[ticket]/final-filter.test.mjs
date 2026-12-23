// UIUX점검 8 시험. 돌리기: 이 폴더에서 node --test final-filter.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { FILTERS, filterOf, stOf } from "./final-filter.ts";

test("판정 필터와 주소 값이 서로 돌아옴, 모르는 값은 전체", () => {
  for (const [k] of FILTERS) assert.equal(filterOf(stOf(k)), k);
  assert.equal(stOf(""), "none");
  assert.equal(filterOf(null), "all");
  assert.equal(filterOf(""), "all");
  assert.equal(filterOf("NOPE"), "all");
});
