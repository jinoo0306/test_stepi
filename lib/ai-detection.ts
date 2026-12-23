/** Model contributions explain the classifier, not whether AI actually wrote a passage. */
interface Totals {
  total_positive: number;
  total_negative: number;
  intercept: number;
  linear_score: number;
  omitted_contribution: number;
}

/** 10/22 문자 패턴 모델로 저장된 옛 결과 */
export interface AiDetectionCharExplanation extends Totals {
  version: "char-contribution-v1";
  method: "character_pattern_logistic";
  items: Array<{
    question_index: number;
    pattern: string;
    excerpt: string;
    /** Unicode code point offsets within the normalized excerpt. */
    match_start: number;
    match_end: number;
    direction: "raises" | "lowers";
    contribution: number;
  }>;
}

/** 문체 비율 모델(AIDET-002). value 는 이 지원자 값, reference 는 학습 자료(사람·AI 섞음) 평균, 화면은 높고 낮음만 씀 */
export interface AiDetectionStyleExplanation extends Totals {
  version: "style-contribution-v1";
  method: "style_ratio_logistic";
  items: Array<{
    feature: string;
    label: string;
    value: number | null;
    reference: number;
    direction: "raises" | "lowers";
    contribution: number;
  }>;
}

export type AiDetectionExplanation = AiDetectionCharExplanation | AiDetectionStyleExplanation;

/** 검출기 눈금(calibration_version)마다 기준 점수가 되는 원점수. 검출기의 눈금을 바꾸면 여기에 더함 */
const RAW_THRESHOLD: Record<string, number> = {
  "style-ratio-old95-70pt-20261130": 2.636855752590016,
  "style-ratio-oof97-70pt": -0.2833386842510395,
};

/** 점수에 준 영향 가운데 높인 쪽의 몫(0~100). 기준 점수에서 50 이 되어 기준을 넘으면 50 보다 큼. 모르는 눈금이면 null */
export function raisedShare(e: AiDetectionStyleExplanation, calibration: string): number | null {
  const limit = RAW_THRESHOLD[calibration];
  if (limit === undefined) return null;
  // 모델의 기본값과 기준 원점수는 항목과 상관없이 늘 있는 몫이라 그 방향 쪽에 넣음
  const base = e.intercept - limit;
  const up = e.total_positive + Math.max(0, base);
  const down = Math.max(0, -base) - e.total_negative;
  return up / (up + down) * 100;
}
