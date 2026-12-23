// AI 사용 의심도의 두 쪽 막대 시험. 돌리기: node --test lib/ai-detection.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { raisedShare } from "./ai-detection.ts";

const NOW = "style-ratio-old95-70pt-20261130", OLD = "style-ratio-oof97-70pt";
const share = (total_positive, total_negative, calibration = NOW) => raisedShare({ total_positive, total_negative, intercept: -5.9082 }, calibration);

test("기준 점수를 넘을 때만 높인 쪽이 더 김", () => {
  assert.ok(share(10.271, -1.473) > 50); // 73.7점, 기준 70 초과
  assert.ok(share(17.34, -16.72) < 50); // 0.8점
  assert.ok(share(9.5, -1.66) < 50); // 58점쯤. 원점수는 0 보다 크지만 기준 이하
});

test("기준은 결과가 저장된 눈금의 것을 씀", () => {
  assert.ok(share(9.5, -1.66, OLD) > 50); // 같은 원점수가 옛 눈금에서는 기준 초과
  assert.equal(share(9.5, -1.66, "모르는 눈금"), null);
});
