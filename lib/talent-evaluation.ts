import type { JudgedBy, SourceField, ItemFlag } from "./talent-criteria";
import { apiFetch, readApiError } from "./api";
export type { JudgedBy, SourceField, ItemFlag };

export type Verdict = "O" | "X" | "N";

export interface Evidence {
  /** AI 판정의 논문 줄은 papers 로, 그 밖의 지원정보 줄은 certificates 등 지원정보 묶음 이름으로 옴 */
  type: "paper" | "papers" | "education" | "career" | "essay" | "certificates" | "languages" | "projects" | "books" | "theses" | "skills";
  // paper
  title?: string;
  journal?: string;
  year?: string;
  /** "(본인순위/전체저자수)" 형식 */
  author_order?: string;
  match_status?: "matched" | "meta_only";
  // education / career
  school?: string;
  company?: string;
  title_text?: string;
  degree?: string;
  status?: string;
  /** "2019.03.02 ~ 2021.05.01 (26개월)" */
  period_text?: string;
  major?: string;
  major_field?: string;
  // essay
  essay_index?: number;
  question?: string;
  /** 원문 인용 (LLM 판정 시) */
  quote?: string;
}

export interface ItemResult {
  /** "전문성-4" */
  item_id: string;
  evidence: Evidence[];
  status: "pending" | "evaluated";
  no: number;
  name: string;
  question: string;
  verdict: Verdict;
  /** ai·pending 은 AI 판정(TALENT-002) */
  judged_by: JudgedBy | "ai" | "pending";
  /** AI 판정의 근거 없는 미충족(지원서에서 못 찾음). 화면은 확인되지 않음으로 묶음 */
  unfound?: boolean;
  /** 담당자가 판정을 바꿨으면 verdict 는 바꾼 값이고 AI 판정은 ai_verdict 에 남음. AI 판정 분석에만 옴 */
  ai_verdict?: Verdict;
  overridden?: boolean;
  /** AI 판정에서 본인이 "판정 틀림" 을 눌렀는지 */
  reported?: boolean;
  rule: string;
  x_example: string | null;
  source_fields: SourceField[];
  ladder: string | null;
  flags: ItemFlag[];
  /** N 인 경우 사유 */
  reason: string | null;
}

export interface AxisResult {
  axis: string;
  /** lib/talent-types.ts 의 번호 */
  no: number;
  /** 유효 문항 기준 점수. 전 문항이 N 이면 null (판정 불가) */
  score: number | null;
  o_count: number;
  x_count: number;
  n_count: number;
  /** 10 - n_count */
  effective_total: number;
  /** 유효 문항이 충분한가. 적으면 점수를 그대로 비교하면 안 됨 */
  enough: boolean;
  /** 아래 넷은 AI 판정 분석에만 옴. 근거 없는 미충족 수 */
  unfound_count?: number;
  /** 충족한 문항이 없어 점수를 내지 않음. 0점이 아님 */
  unconfirmed?: boolean;
  /** mix 는 충족 개수와 같은 분석 지원자 안의 순위를 섞음, count 는 지원자가 적어 충족 개수만 씀 */
  score_basis?: "mix" | "count" | null;
  peer_count?: number;
  /** 사양서에 문항표가 있는 인재상인지. false 면 문항 자체가 목업임 */
  defined: boolean;
  items: ItemResult[];
}

export interface ApplicantEvaluation {
  applicant_id: string;
  catalog_version: string;
  catalog_hash: string;
  reference_date: string | null;
  /** 사양서 계약 필드. 재현성 추적용이며 아직 화면에 쓰지 않음 */
  evaluated_at: string;
  prompt_version: string;
  axes: AxisResult[];
}


export const TALENT_SCORE_MAX = 10;
export const TALENT_SCORE_DISPLAY_MAX = 100;
export function formatScore100(score: number | null): string {
  return score === null ? "판정 불가" : (score * 10).toFixed(0);
}
export function formatAxisScore(axis: AxisResult): string {
  return axis.unconfirmed ? "확인되지 않음" : formatScore100(axis.score);
}
export function evidenceFor(_applicantId: string, item: ItemResult): Evidence[] {
  return item.evidence;
}
export async function getEvaluation(jobId: string, applicantId: string, signal?: AbortSignal): Promise<ApplicantEvaluation> {
  const res = await apiFetch(`/analysis-jobs/${encodeURIComponent(jobId)}/applicants/${encodeURIComponent(applicantId)}/talent-evaluation`, { cache: "no-store", signal });
  if (!res.ok) throw new Error("인재상 판정 결과를 불러오지 못하였습니다.");
  return res.json();
}
/** 담당자가 문항 판정을 바꿈. null 이면 AI 판정으로 되돌림. prev 는 화면이 보던 담당자 판정이고, 그사이 바뀌었으면 409 */
export async function overrideVerdict(jobId: string, applicantId: string, itemId: string, verdict: Verdict | null, prev: Verdict | null): Promise<void> {
  const res = await apiFetch(
    `/analysis-jobs/${encodeURIComponent(jobId)}/applicants/${encodeURIComponent(applicantId)}/talent-evaluation/items/${encodeURIComponent(itemId)}/verdict`,
    { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ verdict, prev }) },
  );
  if (res.status === 409) throw await readApiError(res);
  if (!res.ok) throw new Error("저장하지 못하였습니다. 잠시 후 다시 시도해 주십시오.");
}
/** 판정 틀림 신고와 취소. 판정은 바뀌지 않음 */
export async function reportItem(jobId: string, applicantId: string, itemId: string, reported: boolean): Promise<ItemResult> {
  const res = await apiFetch(
    `/analysis-jobs/${encodeURIComponent(jobId)}/applicants/${encodeURIComponent(applicantId)}/talent-evaluation/items/${encodeURIComponent(itemId)}/report`,
    { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reported }) },
  );
  if (!res.ok) throw new Error("저장하지 못하였습니다. 잠시 후 다시 시도해 주십시오.");
  return res.json();
}
