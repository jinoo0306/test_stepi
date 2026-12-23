"use client";

import Link from "next/link";
import { Fragment, useState } from "react";
import { Activity, AlertTriangle, ChevronDown, ChevronLeft, ChevronRight, ExternalLink } from "lucide-react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { TuringCard, TuringMetricsResponse, TuringRiskItem } from "@/lib/api";
import { Bar, Skeleton } from "@/components/page-skeleton";
import { formatStamp } from "@/lib/format-date";
import { nameOf } from "../jobs/job-list";

const SECTION_HEAD = "flex items-center gap-2.5 text-[20px] font-bold tracking-[-0.01em]";
// 분석 건 단위로 잴 수 있어 추이 그래프·평가 내역에 쓰는 지표(FR-008, FR-010)
export const JOB_CARD_IDS = ["O01", "O03", "O04", "O12", "G01", "G02", "S01", "G03", "G08", "F03"];
// 개요 지표 카드 6장(CHG-006)
const KPI_IDS = ["O01", "O03", "G01", "G08", "S01", "F03"];
// 검수 권장 목록을 이만큼 받아 건수로도 씀. 넘으면 "이상" 으로 표시
export const RISK_LIMIT = 100;
const QUOTE_PLACE = { summary: "요약", axis_reason: "5축 사유", dept_reason: "직군 적합도 사유" };
const DENOMINATOR: Record<string, string> = {
  O01: "요청 {n}명", O03: "분석 {n}건", O04: "분석 {n}건", O12: "문항 {n}개", G01: "숫자 {n}개", G02: "기관 이름 {n}개",
  S01: "지원자 {n}명", G03: "인용 {n}개", G08: "항목 {n}개", F03: "지원자 {n}명", A01: "확정·기각 {n}건", A06: "확정·기각 {n}건", U02: "판정 {n}건",
};
const CHART = "#4F4A9D";

export function fmtValue(card: Pick<TuringCard, "value" | "unit">) {
  const v = card.value;
  if (v == null) return "미측정";
  switch (card.unit) {
    case "%": return `${v.toFixed(1)}%`;
    case "초": return `${v.toFixed(1)}초`;
    case "건": return `${v.toLocaleString()}건`;
    case "상관": return v.toFixed(2);
    default: return v.toFixed(2);
  }
}

function denominator(card: TuringCard, n: number | null) {
  if (n == null) return null;
  return (DENOMINATOR[card.id] ?? "{n}").replace("{n}", n.toLocaleString());
}

function detailLine(card: TuringCard) {
  const d = card.detail;
  if (!d) return null;
  if (card.id === "O01") {
    const failed = Object.values(d.failed_by_cause ?? {}).reduce((a, b) => a + b, 0);
    return `원인 기록 실패 ${failed}명 · 원인 미기록 ${d.unknown ?? 0}명`;
  }
  if ((card.id === "O03" || card.id === "O04") && d.excluded_jobs) return `시간 기록이 없거나 믿을 수 없어 뺀 분석 ${d.excluded_jobs}건`;
  if (card.id === "S01" && d.not_in_source != null) return `제출 자료에 없는 것 ${d.not_in_source}건`;
  if (card.id === "G03" && card.value != null) return `원문에 없음 ${d.invalid ?? 0}개`;
  if ((card.id === "A01" || card.id === "A06") && d.candidates != null) {
    const rate = d.candidates ? ` (${((100 * (d.judged ?? 0)) / d.candidates).toFixed(1)}%)` : "";
    return `판정률 ${d.judged ?? 0} / ${d.candidates}건${rate}`;
  }
  return null;
}

const riskCount = (risks: TuringRiskItem[]) => `${risks.length}건${risks.length >= RISK_LIMIT ? " 이상" : ""}`;
// 분석 건별 값(요청 시각 순). 작은 추이와 큰 추이가 같이 씀
const series = (data: TuringMetricsResponse, id: string) => data.jobs.map((j) => j.job_cards?.find((c) => c.id === id)?.value ?? null);

export default function Overview({ data, state, risks, risksError, onMore, metric, setMetric }: {
  data: TuringMetricsResponse | null;
  state: string | null;
  risks: TuringRiskItem[] | null;
  risksError: string | null;
  onMore: () => void;
  metric: string;
  setMetric: (id: string) => void;
}) {
  const cards = data?.cards ?? [];
  const kpis = KPI_IDS.map((id) => cards.find((c) => c.id === id)).filter((c): c is TuringCard => !!c);
  const charted = cards.filter((c) => c.value != null && JOB_CARD_IDS.includes(c.id));
  // 고른 지표가 이 기간에 미측정이면 값이 있는 첫 지표로 그림
  const selected = charted.find((c) => c.id === metric) ?? charted[0];
  const last = data?.jobs.at(-1);

  if (state) return <div className="py-16 text-center text-[15px] text-[var(--ink-muted)]">{state}</div>;
  if (!data) {
    return (
      <Skeleton label="turing. 지표를 불러오는 중입니다" className="mt-5">
        <div className="panel !p-0 h-[58px]" />
        <div className="mt-4 grid grid-cols-2 lg:grid-cols-6 gap-3">
          {[0, 1, 2, 3, 4, 5].map((j) => (
            <div key={j} className="panel !p-4">
              <Bar className="h-4 w-3/4" />
              <Bar className="mt-3 h-[30px] w-24" />
              <Bar className="mt-3 h-7 w-full" />
            </div>
          ))}
        </div>
        <div className="mt-4 grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="panel lg:col-span-2 h-[300px]"><Bar className="h-5 w-48" /></div>
          <div className="panel h-[300px]"><Bar className="h-5 w-32" /></div>
        </div>
      </Skeleton>
    );
  }

  return (
    <>
      <section data-status-line className="mt-5 panel !p-0 flex flex-wrap items-stretch divide-x divide-[var(--line)]">
        <button type="button" data-status="risks" onClick={onMore} className="px-5 py-2.5 inline-flex items-center gap-3 hover:bg-[var(--bg-2)] transition rounded-l-xl">
          <span className="text-[13px] text-[var(--ink-muted)]">검수 권장</span>
          <span className={`inline-flex items-center gap-1 text-[15px] font-semibold tabular-nums ${risks?.length ? "text-[var(--bad)]" : "text-[var(--ink)]"}`}>
            {risks ? riskCount(risks) : risksError ? "-" : <Bar className="h-4 w-12" />}
            <ChevronRight size={14} className="text-[var(--ink-muted)]" aria-hidden="true" />
          </span>
        </button>
        <div className="px-5 py-2.5 min-w-0 flex items-center gap-3">
          <span className="shrink-0 text-[13px] text-[var(--ink-muted)]">마지막 분석</span>
          <span className="text-[15px] font-semibold text-[var(--ink)] tabular-nums truncate">
            {last ? `${formatStamp(last.created_at)} · ${nameOf(last)} · ${last.applicants_done} / ${last.applicants_total}명` : "고른 기간에 분석이 없습니다"}
          </span>
        </div>
      </section>

      <section data-cards className="mt-4 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {kpis.map((card) => (
          <MetricCard
            key={card.id}
            card={card}
            values={series(data, card.id)}
            active={card.id === selected?.id}
            onPick={card.value != null ? () => setMetric(card.id) : undefined}
          />
        ))}
      </section>

      <div className="mt-4 grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
        <section data-trend data-metric={selected?.id} className="panel lg:col-span-2 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <h2 className={SECTION_HEAD}><span className="mark" />분석 건별 추이</h2>
            {charted.length > 0 && (
              <select
                aria-label="추이 지표"
                value={selected?.id}
                onChange={(e) => setMetric(e.target.value)}
                className="h-9 px-3 text-[14px] border border-[var(--line-strong)] rounded-lg bg-[var(--paper)]"
              >
                {charted.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            )}
          </div>
          {selected ? <Trend data={data} card={selected} height={210} note="위 카드나 지표 목록으로 바꿉니다" /> : (
            <div className="py-10 text-center text-[14px] text-[var(--ink-muted)]">고른 기간에 분석이 없습니다.</div>
          )}
        </section>

        <section data-risk-top className="panel min-w-0 flex flex-col">
          <h2 className={`${SECTION_HEAD} mb-3`}><span className="mark" />검수 권장 분석</h2>
          {risks === null ? (
            risksError ? (
              <div className="py-6 text-[14px] text-[var(--ink-muted)]">검수 권장 목록을 불러오지 못하였습니다.</div>
            ) : (
              <Skeleton label="검수 권장 목록을 불러오는 중입니다" className="space-y-4">
                {[0, 1, 2, 3, 4].map((i) => <Bar key={i} className="h-9 w-full" />)}
              </Skeleton>
            )
          ) : risks.length === 0 ? (
            <div className="py-6 text-[14px] text-[var(--ink-muted)]">검수가 필요한 항목이 없습니다.</div>
          ) : (
            <ul className="flex-1">
              {risks.slice(0, 5).map((item, idx) => (
                <li key={`${item.job_id}-${item.applicant_id}-${item.risk_type ?? "x"}-${idx}`} className="border-b border-[var(--line)] last:border-b-0">
                  <Link href={`/jobs/${item.job_id}`} className="flex items-center justify-between gap-3 py-2 hover:bg-[var(--bg-2)] transition">
                    <div className="min-w-0 truncate tabular-nums" title={`수험번호 ${item.applicant_id} · ${nameOf(item)}`}>
                      <span className="text-[14px] font-semibold text-[var(--ink)]">{item.applicant_id}</span>
                      <span className="ml-2 text-[12.5px] text-[var(--ink-soft)]">{nameOf(item)}</span>
                    </div>
                    <span className="shrink-0 text-[13px] text-[var(--bad)] tabular-nums">{shortLabel(item)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {risks && risks.length > 0 && (
            <button type="button" onClick={onMore} className="mt-2 self-end inline-flex items-center gap-1 text-[13px] text-[var(--ink-muted)] hover:text-[var(--ink)]">
              전체 보기 {riskCount(risks)} <ChevronRight size={14} />
            </button>
          )}
        </section>
      </div>
    </>
  );
}

// 지표마다 무엇을 재는지 한 줄. docs/6-평가지표_체계.md 정의를 풀어 씀
const ABOUT: Record<string, string> = {
  O01: "분석을 요청한 지원자 중 결과까지 만들어진 비율",
  O03: "지원자 한 명을 분석하는 데 걸린 시간",
  O04: "분석을 요청한 뒤 처리가 시작되기까지 기다린 시간",
  O12: "자기소개서 문항 중 답이 비어 있는 비율",
  G01: "결과에 나온 숫자 중 제출 자료에서 찾은 비율",
  G02: "결과에 나온 기관·학교·학술지 이름 중 제출 자료에서 찾은 비율",
  S01: "요약·질문·사유에 블라인드 키워드가 다시 나온 건수",
  G03: "결과의 인용문이 제출 자료 문장과 일치하는 비율",
  G08: "숫자·기관 이름·인용·문항 요약을 모두 합쳐 제출 자료로 확인된 비율",
  F03: "자기소개서 길이와 점수의 상관. 길이만으로 점수가 오르내리는지",
  A01: "블라인드 위배 후보 중 담당자가 위배로 확정한 비율",
  A06: "첨부에서 찾은 성명 중 담당자가 확정한 비율",
  U02: "담당자가 판단을 보류한 비율",
  A07: "학력·경력·학술지 추출 결과를 정답 자료와 맞대 본 점수",
  F01: "이름·학교·성별·지역 표현만 바꿨을 때 점수가 그대로인지",
  C03: "모델이나 프롬프트를 바꾼 뒤 같은 입력의 결과가 바뀐 비율",
};
const AREA_ABOUT: Record<string, string> = {
  "운영": "분석이 빠지지 않고 제때 돌았는지",
  "근거성·안전": "결과가 제출 자료에 근거하고 식별정보를 드러내지 않는지",
  "공정성": "점수가 내용 밖의 요인에 흔들리지 않는지",
  "사전스크리닝": "AI 검토 결과를 담당자가 얼마나 받아들였는지",
  "정기 성능평가": "정답 자료를 갖춰 따로 재는 지표",
};
// 좋은 방향은 TURING-001 FR-013 목록을 따름
const LOWER_BETTER = ["O03", "O04", "O12", "S01", "U02", "C03"];
const goodWay = (id: string) => (id === "F03" ? "0에 가까울수록 좋음" : LOWER_BETTER.includes(id) ? "낮을수록 좋음" : "높을수록 좋음");
const ROW = "grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_170px_220px_120px_16px] gap-x-6 gap-y-1.5 md:items-center px-5 py-4 border-b border-[var(--line)] last:border-b-0";

// 분석 건마다 값이 있는 지표 줄은 누르면 그 자리에서 추이를 펼침(CHG-006)
export function AllMetrics({ data, state }: { data: TuringMetricsResponse | null; state: string | null }) {
  const [open, setOpen] = useState<string | null>(null);
  const cards = data?.cards ?? [];
  // 영역 순서는 백엔드 카드 순서를 따르고, 영역 안에서는 값이 있는 지표를 먼저 둠
  const areas = [...new Set(cards.map((c) => c.area))];

  if (state) return <div className="py-16 text-center text-[15px] text-[var(--ink-muted)]">{state}</div>;
  if (!data) {
    return (
      <Skeleton label="turing. 지표를 불러오는 중입니다" className="mt-8 space-y-8">
        {[0, 1, 2].map((i) => (
          <div key={i}>
            <Bar className="mb-3 h-5 w-40" />
            <div className="bg-[var(--paper)] border border-[var(--line-strong)] rounded-xl overflow-hidden">
              {[0, 1, 2].map((j) => (
                <div key={j} className={ROW}>
                  <div><Bar className="h-4 w-40" /><Bar className="mt-2 h-3.5 w-72" /></div>
                  <Bar className="h-7 w-24 md:justify-self-end" />
                  <Bar className="h-3.5 w-24" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </Skeleton>
    );
  }

  return (
    <div data-all-cards className="mt-8 space-y-8">
      {areas.map((area) => {
        const rows = cards.filter((c) => c.area === area).sort((a, b) => Number(a.value == null) - Number(b.value == null));
        return (
          <section key={area} data-area={area}>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 mb-3">
              <h3 className="flex items-center gap-2.5 text-[17px] font-bold tracking-[-0.01em]"><span className="mark" />{area}</h3>
              {AREA_ABOUT[area] && <span className="text-[13px] text-[var(--ink-muted)]">{AREA_ABOUT[area]}</span>}
            </div>
            <div className="bg-[var(--paper)] border border-[var(--line-strong)] rounded-xl overflow-hidden">
              {rows.map((card) => {
                const den = denominator(card, card.denominator);
                const extra = detailLine(card);
                const off = card.value == null;
                const pickable = !off && JOB_CARD_IDS.includes(card.id);
                const isOpen = pickable && open === card.id;
                const Row = pickable ? "button" : "div";
                return (
                  <Fragment key={card.id}>
                    <Row
                      data-card={card.id}
                      {...(pickable && { type: "button" as const, "aria-expanded": isOpen, onClick: () => setOpen(isOpen ? null : card.id), title: "추이 펼치기" })}
                      className={`${ROW} w-full text-left ${pickable ? "hover:bg-[var(--bg-2)] transition" : ""} ${isOpen ? "!border-b-[var(--line)]" : ""}`}
                    >
                      <div className="min-w-0">
                        <div className={`text-[15px] font-semibold ${off ? "text-[var(--ink-muted)]" : "text-[var(--ink)]"}`}>{card.name}</div>
                        {ABOUT[card.id] && <div className="mt-0.5 text-[13px] text-[var(--ink-muted)] leading-relaxed">{ABOUT[card.id]}</div>}
                      </div>
                      <div className="md:text-right">
                        {off
                          ? <span className="text-[15px] text-[var(--ink-muted)]">미측정</span>
                          : <span className="numeral text-[26px] leading-none text-[var(--ink)]">{fmtValue(card)}</span>}
                        <div className="mt-1 text-[12.5px] text-[var(--ink-soft)]">{goodWay(card.id)}</div>
                      </div>
                      <div className="text-[13px] text-[var(--ink-muted)] tabular-nums min-w-0">
                        {off ? card.unmeasured_reason : den}
                        {extra && <div className="mt-0.5 text-[12.5px] text-[var(--ink-soft)]">{extra}</div>}
                      </div>
                      <div className="hidden md:block">{pickable && <Spark values={series(data, card.id)} />}</div>
                      <div className="hidden md:block text-[var(--ink-muted)]">
                        {pickable && (isOpen ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />)}
                      </div>
                    </Row>
                    {isOpen && (
                      <div data-row-trend={card.id} className="grid grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)] gap-6 px-5 py-5 border-b border-[var(--line)] last:border-b-0">
                        <dl className="grid grid-cols-[72px_minmax(0,1fr)] gap-x-3 gap-y-2 text-[13.5px] content-start">
                          <dt className="text-[var(--ink-muted)]">뜻</dt><dd className="text-[var(--ink)]">{ABOUT[card.id]}</dd>
                          <dt className="text-[var(--ink-muted)]">좋은 방향</dt><dd className="text-[var(--ink)]">{goodWay(card.id)}</dd>
                          <dt className="text-[var(--ink-muted)]">기준 수</dt><dd className="text-[var(--ink)] tabular-nums">{den ?? "-"}</dd>
                          {extra && <><dt className="text-[var(--ink-muted)]">덧붙임</dt><dd className="text-[var(--ink)]">{extra}</dd></>}
                        </dl>
                        <div className="min-w-0 rounded-xl border border-[var(--line)] bg-[var(--paper)] p-4">
                          <Trend data={data} card={card} height={220} />
                        </div>
                      </div>
                    )}
                  </Fragment>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}

// 검수 권장 유형. 지금 화면의 이름을 그대로 씀
const kindOf = (item: TuringRiskItem) => {
  switch (item.risk_type) {
    case "llm_contradiction": return "내용 모순";
    case "llm_unsupported": return "근거 없음";
    case "nli_contradiction": return "자료와 불일치";
    default: return "정합률";
  }
};
const shortLabel = (item: TuringRiskItem) => (isFlag(item) ? kindOf(item) : `정합률 ${item.score != null ? `${item.score.toFixed(1)}%` : "-"}`);
const missCount = (item: TuringRiskItem) => item.numeric_misses.length + item.entity_misses.length + (item.invalid_quotes?.length ?? 0);

export function RiskList({ risks, risksError, onLog }: {
  risks: TuringRiskItem[] | null;
  risksError: string | null;
  onLog: (job: string, applicant: string) => void;
}) {
  const [pickedKind, setPickedKind] = useState<string | null>(null);
  const [at, setAt] = useState(0);
  const kinds = [...new Set((risks ?? []).map(kindOf))];
  // 새로고침·기간 변경으로 고른 유형이 사라지거나 목록이 줄면 있는 범위로 맞춤
  const kind = pickedKind && (kinds as string[]).includes(pickedKind) ? pickedKind : null;
  const shown = (risks ?? []).filter((r) => !kind || kindOf(r) === kind);
  const i = Math.max(0, Math.min(at, shown.length - 1));
  const cur = shown[i];
  const pickKind = (k: string | null) => { setPickedKind(k); setAt(0); };
  // 목록이 RISK_LIMIT 에서 잘렸으면 유형별 건수도 그 이상일 수 있음
  const more = risks && risks.length >= RISK_LIMIT ? " 이상" : "";

  if (risks === null) {
    return risksError ? (
      <div className="mt-8 py-10 px-4 text-[14px] text-[var(--ink-muted)]">검수 권장 목록을 불러오지 못하였습니다.</div>
    ) : (
      <Skeleton label="검수 권장 목록을 불러오는 중입니다" className="mt-8 grid grid-cols-1 lg:grid-cols-[340px_minmax(0,1fr)] gap-4">
        <div className="space-y-2">{[0, 1, 2, 3, 4].map((i) => <Bar key={i} className="h-14 w-full" />)}</div>
        <div className="panel h-[360px]"><Bar className="h-5 w-48" /></div>
      </Skeleton>
    );
  }

  return (
    <section data-risk-list className="mt-8">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="inline-flex rounded-lg border border-[var(--line-strong)] overflow-hidden" role="group" aria-label="유형">
          {[null, ...(kinds.length > 1 ? kinds : [])].map((k) => (
            <button
              key={k ?? "all"}
              type="button"
              aria-pressed={kind === k}
              onClick={() => pickKind(k)}
              className={`px-3.5 h-9 text-[14px] border-l border-[var(--line)] first:border-l-0 transition ${kind === k ? "bg-[var(--ink)] text-white font-semibold" : "bg-[var(--paper)] text-[var(--ink-2)] hover:bg-[var(--bg-2)]"}`}
            >
              {k ?? "전체"} <span className="tabular-nums">{k ? `${risks.filter((r) => kindOf(r) === k).length}건${more}` : riskCount(risks)}</span>
            </button>
          ))}
        </div>
        <span className="inline-flex items-center gap-2 text-[13px] text-[var(--ink-muted)]"><AlertTriangle size={14} /> 제출 자료와 일치하지 않을 가능성이 있는 항목</span>
      </div>

      {risks.length === 0 ? (
        <div className="panel py-10 text-[14px] text-[var(--ink-muted)]">검수가 필요한 항목이 없습니다.</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[340px_minmax(0,1fr)] gap-4 items-start">
          <ul className="bg-[var(--paper)] border border-[var(--line-strong)] rounded-xl overflow-hidden max-h-[720px] overflow-y-auto">
            {shown.map((item, idx) => (
              <li key={`${item.job_id}-${item.applicant_id}-${item.risk_type ?? "x"}-${idx}`} className="border-b border-[var(--line)] last:border-b-0">
                <button
                  type="button"
                  data-risk-item
                  aria-current={item === cur}
                  onClick={() => setAt(idx)}
                  className={`w-full text-left flex items-center justify-between gap-3 px-4 py-3 text-[var(--ink)] focus-visible:outline-offset-[-2px] transition ${item === cur ? "bg-[var(--bg-2)]" : "hover:bg-[var(--bg-2)]/60"}`}
                >
                  <div className="min-w-0">
                    <div className="tabular-nums text-[14.5px] font-semibold truncate" title={`수험번호 ${item.applicant_id}`}>{item.applicant_id}</div>
                    <div className="tabular-nums text-[12px] text-[var(--ink-soft)] truncate" title={nameOf(item)}>{nameOf(item)}</div>
                  </div>
                  <span className="shrink-0 text-[13px] font-semibold text-[var(--bad)] tabular-nums">{shortLabel(item)}</span>
                </button>
              </li>
            ))}
          </ul>
          {cur && (
            <RiskDetail
              item={cur}
              prev={i > 0 ? () => setAt(i - 1) : undefined}
              next={i < shown.length - 1 ? () => setAt(i + 1) : undefined}
              onLog={() => onLog(cur.job_id, cur.applicant_id)}
            />
          )}
        </div>
      )}
    </section>
  );
}

function RiskDetail({ item, prev, next, onLog }: { item: TuringRiskItem; prev?: () => void; next?: () => void; onLog: () => void }) {
  const flag = isFlag(item);
  const nli = item.nli_contradictions?.[0];
  const nav = "h-9 w-10 inline-flex items-center justify-center rounded-lg border border-[var(--line-strong)] text-[var(--ink-2)] hover:bg-[var(--bg-2)] disabled:opacity-40 disabled:hover:bg-transparent";
  return (
    <section data-risk-detail className="panel min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-[20px] font-bold tabular-nums text-[var(--ink)]" title={`수험번호 ${item.applicant_id}`}>{item.applicant_id}</span>
          <span className="text-[14px] text-[var(--ink-muted)] truncate" title={nameOf(item)}>{nameOf(item)}</span>
          <span className="text-[13.5px] font-semibold text-[var(--bad)]">{flag ? flagLabel(item.risk_type) : shortLabel(item)}</span>
        </div>
        <div className="flex gap-2">
          <button type="button" aria-label="이전" onClick={prev} disabled={!prev} className={nav}><ChevronLeft size={16} /></button>
          <button type="button" aria-label="다음" onClick={next} disabled={!next} className={nav}><ChevronRight size={16} /></button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.7fr)] rounded-xl border border-[var(--line)] divide-x divide-[var(--line)]">
        {[
          ["정합률", item.score != null ? `${item.score.toFixed(1)}%` : "-"],
          ["원문에 없음", `${missCount(item)}개`],
          ["검사 · 확인", item.checked != null ? `검사\u00a0${item.checked} ·\u00a0확인\u00a0${item.confirmed ?? 0}` : "-"],
        ].map(([label, value]) => (
          <div key={label} className="px-4 py-3">
            <div className="text-[12.5px] text-[var(--ink-muted)]">{label}</div>
            <div className="numeral text-[24px] leading-tight text-[var(--ink)]">{value}</div>
          </div>
        ))}
      </div>

      <div className="mt-5 grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="min-w-0">
          <div className="mb-2 text-[13.5px] font-semibold text-[var(--ink-2)]">AI 분석</div>
          <p className="text-[14.5px] leading-[1.9] text-[var(--ink)] break-keep">
            {flag && nli ? nli.generated : <Marked text={item.generated_excerpt} misses={[...item.numeric_misses, ...item.entity_misses]} />}
          </p>
        </div>
        <div className="min-w-0 rounded-xl border border-[var(--line)] p-4 text-[13.5px] leading-relaxed text-[var(--ink)] space-y-2">
          {flag ? (
            <>
              <div><span className="font-semibold text-[var(--ink-2)]">실제 자료</span> {nli?.source || "-"}</div>
              {item.reason && <div><span className="font-semibold text-[var(--ink-2)]">확인 사유</span> {item.reason}</div>}
            </>
          ) : (
            <>
              <div>{misses(item.numeric_misses, "숫자")}</div>
              <div>{misses(item.entity_misses, "이름·기관")}</div>
              {item.invalid_quotes?.map((q, i) => <div key={i}>원문에 없음 · {QUOTE_PLACE[q.where]}: {q.text}</div>)}
              {!!item.empty_summaries?.length && <div>요약이 빈 문항 {item.empty_summaries.map((e) => e.question || e.question_id).join(", ")}</div>}
            </>
          )}
        </div>
      </div>

      <div className="mt-5 pt-4 border-t border-[var(--line)] flex flex-wrap items-center justify-between gap-3">
        <span className="text-[12.5px] text-[var(--ink-muted)]">숫자·기관 이름·따옴표 글을 제출 자료와 글자로 대조합니다.</span>
        <div className="flex gap-2">
          <button type="button" onClick={onLog} className="btn-ghost inline-flex items-center gap-2"><Activity size={14} /> 이 건 로그</button>
          <Link href={`/jobs/${item.job_id}/applicants/${encodeURIComponent(item.applicant_id)}`} className="btn-ghost inline-flex items-center gap-2">
            <ExternalLink size={14} /> 분석 결과 열기
          </Link>
        </div>
      </div>
    </section>
  );
}

// 제출 자료에 없는 숫자·이름에 점선 밑줄과 '원문에 없음' 을 붙임
function Marked({ text, misses }: { text: string; misses: string[] }) {
  const words = [...new Set(misses.filter(Boolean))].sort((a, b) => b.length - a.length);
  if (!words.length) return <>{text}</>;
  // 숫자로 시작·끝나는 말은 다른 숫자 속(2023 의 3 등)에서 잡히지 않게 앞뒤에 숫자가 없을 때만
  const pat = (w: string) => {
    const e = w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return `${/^\d/.test(w) ? "(?<![\\d.])" : ""}${e}${/\d$/.test(w) ? "(?![\\d])" : ""}`;
  };
  const re = new RegExp(`(${words.map(pat).join("|")})`, "g");
  return (
    <>
      {text.split(re).map((part, i) =>
        i % 2 === 1 ? (
          <span key={i} data-miss className="whitespace-nowrap font-semibold text-[var(--bad)] underline decoration-dashed decoration-[var(--bad)] underline-offset-4">
            {part}<sup className="ml-0.5 text-[10.5px] font-semibold no-underline">원문에 없음</sup>
          </span>
        ) : part,
      )}
    </>
  );
}

function MetricCard({ card, values, active, onPick }: { card: TuringCard; values: (number | null)[]; active?: boolean; onPick?: () => void }) {
  const den = denominator(card, card.denominator);
  // 원인·제외 건수 같은 덧붙임은 카드에 마우스를 올리면 보임(읽기 프로그램에는 글자로)
  const title = detailLine(card) ?? undefined;
  const body = (
    <>
      <div className="text-[13.5px] font-semibold text-[var(--ink-2)] leading-snug min-h-[36px]">
        {card.name}
        <span className="block mt-0.5 break-keep text-[11px] font-normal text-[var(--ink-soft)]">{goodWay(card.id)}</span>
      </div>
      {/* 앞 기간과의 변화 표시는 당장 빼 둠(CHG-004). API 의 delta 는 그대로 */}
      <div className="mt-1 numeral text-[24px] leading-none whitespace-nowrap text-[var(--ink)]">{fmtValue(card)}</div>
      <div className="mt-1.5 text-[12.5px] text-[var(--ink-muted)] tabular-nums truncate">{den ?? " "}</div>
      {values.filter((v) => v != null).length > 1 && <div className="mt-2"><Spark values={values} /></div>}
      {title && <span className="sr-only">{title}</span>}
    </>
  );
  const cls = `panel !p-4 text-left h-full min-w-0 ${active ? "!border-[var(--ink)] ring-1 ring-[var(--ink)]" : ""}`;
  return onPick ? (
    <button type="button" data-card={card.id} title={title} aria-pressed={active} onClick={onPick} className={`${cls} hover:bg-[var(--bg-2)] transition w-full`}>
      {body}
    </button>
  ) : (
    <div data-card={card.id} title={title} className={cls}>{body}</div>
  );
}

// 분석 건별 값을 요청 시각 순으로 잇는 작은 선. 값이 없는 건에서 끊김
function Spark({ values }: { values: (number | null)[] }) {
  const nums = values.filter((v): v is number => v != null);
  // 값이 하나면 이을 선이 없어 자리를 비움
  if (nums.length < 2) return null;
  const W = 120, H = 28;
  const lo = Math.min(...nums), hi = Math.max(...nums);
  const x = (i: number) => (values.length < 2 ? W / 2 : (i * W) / (values.length - 1));
  const y = (v: number) => (hi === lo ? H / 2 : H - 3 - ((v - lo) * (H - 6)) / (hi - lo));
  const runs: string[] = [];
  let run: string[] = [];
  values.forEach((v, i) => {
    if (v == null) { if (run.length) runs.push(run.join(" ")); run = []; }
    else run.push(`${x(i).toFixed(1)},${y(v).toFixed(1)}`);
  });
  if (run.length) runs.push(run.join(" "));
  return (
    <span data-spark className="block" aria-hidden="true">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full h-7 overflow-visible">
        {/* 점 하나뿐인 구간은 길이 0 선에 둥근 끝으로 찍음(늘린 그림에서 원이 찌그러지지 않게) */}
        {runs.map((pts) => (
          <polyline
            key={pts}
            points={pts.includes(" ") ? pts : `${pts} ${pts}`}
            fill="none"
            stroke={CHART}
            strokeWidth={pts.includes(" ") ? 1.6 : 4}
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
    </span>
  );
}

const day = (t: number) => {
  const d = new Date(t);
  return `${d.getMonth() + 1}/${d.getDate()}`;
};

// 가로축은 분석 순서(한 건 한 칸, 눈금은 요청 날짜). 같은 날 여러 건도 나란히 찍힘
function Trend({ data, card, height, note }: { data: TuringMetricsResponse; card: TuringCard; height: number; note?: string }) {
  const values = series(data, card.id);
  const points = data.jobs.map((j, i) => ({ i, t: Date.parse(j.created_at), name: nameOf(j), value: values[i] }));
  const missing = points.filter((p) => p.value == null).length;
  // 퍼센트 지표는 5 단위 눈금으로 100 을 넘지 않게 함
  const nums = values.filter((v): v is number => v != null);
  const pct = card.unit === "%" && nums.length > 0;
  const lo = pct ? Math.max(0, Math.floor((Math.min(...nums) - 1) / 5) * 5) : 0;
  const hi = pct ? Math.min(100, Math.ceil((Math.max(...nums) + 1) / 5) * 5) : 0;
  const step = hi - lo > 40 ? 10 : 5;
  // 점이 하나뿐이면 이을 선도 견줄 점도 없어 안내를 뺌
  const caption = nums.length > 1 && [
    ["점 하나가 분석 한 건입니다", note].filter(Boolean).join(". "),
    missing > 0 && `값이 없는 분석 ${missing}건은 선이 끊깁니다`,
  ].filter(Boolean).join(" · ");
  return (
    <>
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={points} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
            <CartesianGrid stroke="#E5E5EA" vertical={false} />
            <XAxis dataKey="i" tickFormatter={(i: number) => day(points[i]?.t)} interval="preserveStartEnd" minTickGap={16} tick={{ fontSize: 12, fill: "#5A5A66" }} tickLine={false} />
            <YAxis
              domain={pct ? [lo, hi] : ["auto", "auto"]}
              ticks={pct ? Array.from({ length: Math.floor((hi - lo) / step) + 1 }, (_, k) => lo + k * step) : undefined}
              tick={{ fontSize: 12, fill: "#5A5A66" }}
              width={48}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              labelFormatter={(_, p) => (p?.[0] ? `${p[0].payload.name} · ${day(p[0].payload.t)}` : "")}
              formatter={(v) => [fmtValue({ value: typeof v === "number" ? v : null, unit: card.unit }), card.name]}
            />
            <Line type="linear" dataKey="value" stroke={CHART} strokeWidth={2} dot={{ r: 4, fill: CHART }} connectNulls={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      {caption && <div className="mt-2 text-[12.5px] text-[var(--ink-muted)]">{caption}</div>}
    </>
  );
}

function misses(items: string[], label: string) {
  if (items.length === 0) return `${label} 모두 일치`;
  return `자료에 없는 ${label} ${items.join(", ")}`;
}

function flagLabel(rt?: TuringRiskItem["risk_type"]) {
  switch (rt) {
    case "llm_contradiction": return "분석 내용 간 상호 모순";
    case "llm_unsupported": return "제출 자료에 근거 없음";
    default: return "제출 자료와 불일치 가능성";
  }
}

function isFlag(item: TuringRiskItem) {
  return item.risk_type === "nli_contradiction" || item.risk_type === "llm_contradiction" || item.risk_type === "llm_unsupported";
}
