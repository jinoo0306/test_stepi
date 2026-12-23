import { ChevronRight } from "lucide-react";
import type { AiDetection } from "@/lib/api";
import { raisedShare, type AiDetectionCharExplanation, type AiDetectionStyleExplanation } from "@/lib/ai-detection";
import { aiAnalysisTime, aiDetectionStatus, aiUsageHeadline } from "@/lib/ai-usage";

function PatternExcerpt({ item }: { item: AiDetectionCharExplanation["items"][number] }) {
  const chars = Array.from(item.excerpt);
  return <blockquote className="mt-2 break-words rounded-md bg-[var(--bg-2)] p-3 leading-7">
    {chars.slice(0, item.match_start).join("")}
    <mark className="rounded-sm bg-amber-100 px-0.5 font-semibold text-slate-900">{chars.slice(item.match_start, item.match_end).join("")}</mark>
    {chars.slice(item.match_end).join("")}
  </blockquote>;
}

const inChars = (feature: string) => feature.startsWith("sent_mean") || feature.startsWith("sent_std");

/** 특징 종류에 맞춘 값 표시. 비율은 %, 문장 길이는 글자 수 */
function styleValue(feature: string, v: number | null): string {
  if (v === null) return "해당 자리 없음";
  if (inChars(feature)) return `${v.toFixed(1)}자`;
  if (feature.startsWith("sent_cv") || feature.startsWith("mattr50")) return v.toFixed(2);
  return `${(v * 100).toFixed(2)}%`;
}

function DirectionTag({ raises }: { raises: boolean }) {
  return <span className={`shrink-0 text-[15px] font-bold ${raises ? "text-[var(--bad)]" : "text-[var(--good)]"}`}>
    {raises ? "점수를 높인 항목" : "점수를 낮춘 항목"}
  </span>;
}

function StyleItems({ result, explanation }: { result: NonNullable<AiDetection["last_success"]>; explanation: AiDetectionStyleExplanation }) {
  if (!explanation.items.length) return <p>표시할 수 있는 항목이 없습니다.</p>;
  const columns = [true, false].map((raises) => ({ raises, items: explanation.items.filter((i) => (i.direction === "raises") === raises) }));
  const share = raisedShare(explanation, result.calibration_version);
  const compared = result.threshold_applied !== false;
  return <>
    {share !== null && <div>
      <div className="grid grid-cols-3 text-[15px]">
        <span className="font-bold text-[var(--bad)]">점수를 높인 쪽</span>
        <span className="text-center text-[var(--ink-muted)]">{compared && `기준 ${result.threshold_score.toFixed(1)}점`}</span>
        <span className="text-right font-bold text-[var(--good)]">점수를 낮춘 쪽</span>
      </div>
      <div role="img" aria-label={`점수를 높인 쪽 ${Math.round(share)}%, 점수를 낮춘 쪽 ${100 - Math.round(share)}%`} className="relative mt-1.5">
        <div className="flex h-3.5 overflow-hidden rounded-full bg-[var(--good)]">
          <div className="bg-[var(--bad)]" style={{ width: `${share}%` }} />
        </div>
        {compared && <div className="absolute -inset-y-1 left-1/2 w-0.5 -translate-x-1/2 bg-[var(--ink)]" />}
      </div>
    </div>}
    <p className="text-[15px] text-[var(--ink-muted)]">항목의 막대는 옆에 적힌 수치를 나타냅니다.</p>
    <div className="grid gap-x-10 gap-y-4 md:grid-cols-2">
      {columns.map(({ raises, items }) => <div key={String(raises)}>
        <DirectionTag raises={raises} />
        {items.length ? <ul className="mt-1 divide-y divide-[var(--line)] border-y border-[var(--line)]">
          {items.map((item) => {
            const [name, scope] = item.label.split(" · ");
            // 같은 항목의 평균과 가장 낮은 값이 같이 뽑히면 이름만으로 구별이 안 돼 구분 말을 남김
            const twin = items.some((o) => o !== item && o.label.split(" · ")[0] === name);
            // 막대 길이 = 옆에 적힌 수치 그대로. 0 이면 막대가 없고 100(%, 자)부터 가득 참
            const fill = item.value === null ? null : Math.min(100, inChars(item.feature) ? item.value : item.value * 100);
            return <li key={item.feature} className="break-inside-avoid py-3">
              <div className="flex items-baseline gap-2.5">
                <span className="font-semibold">{name}</span>
                {twin && scope && <span className="text-[15px] text-[var(--ink-muted)]">{scope}</span>}
                <span className="shrink-0 text-[15px] tabular-nums text-[var(--ink-muted)]">{styleValue(item.feature, item.value)}</span>
              </div>
              {fill !== null && <div className="relative mt-1.5 h-2 rounded-full bg-[var(--line)]" aria-hidden>
                <div className={`h-full rounded-full ${raises ? "bg-[var(--bad)]" : "bg-[var(--good)]"}`} style={{ width: `${fill}%` }} />
              </div>}
              {item.value !== null && <p className="mt-1 text-[15px] text-[var(--ink-muted)]">{`${item.value > item.reference ? "높아서" : "낮아서"} ${raises ? "AI 글" : "사람 글"}에 가까움`}</p>}
            </li>;
          })}
        </ul> : <p className="mt-1">없음</p>}
      </div>)}
    </div>
  </>;
}

function CharItems({ explanation }: { explanation: AiDetectionCharExplanation }) {
  if (!explanation.items.length) return <p>표시할 수 있는 대표 표현이 없습니다.</p>;
  return <ul className="divide-y divide-[var(--line)] border-y border-[var(--line)]">
    {explanation.items.map((item, index) => <li key={`${item.question_index}-${item.pattern}-${index}`} className="break-inside-avoid py-3.5">
      <div className="flex items-baseline justify-between gap-4">
        <p><span className="font-semibold">문항 {item.question_index + 1}</span><span className="ml-2 break-all">“{item.pattern}”</span></p>
        <DirectionTag raises={item.direction === "raises"} />
      </div>
      <PatternExcerpt item={item} />
    </li>)}
  </ul>;
}

/** Rendering and printing only read stored results. */
export default function AiUsageSection({ detection, purged }: { detection?: AiDetection; purged?: boolean }) {
  const result = detection?.last_success;
  const explanation = result?.explanation;
  const headline = aiUsageHeadline(detection);
  // 문자 패턴 모델(10/22)로 저장된 옛 결과는 옛 설명 그대로 보여 줌
  const isChar = !!result?.model_version.startsWith("common-char");
  // 검토 서버가 늘 붙이는 고정 경고 두 줄은 빼고 입력별 경고만 보여 줌
  const warnings = result?.warnings.filter((w) => !w.includes("연구용 POC") && !w.startsWith("이 점수는 AI 작성 확률")) ?? [];
  return (
    <div className="space-y-6 text-base leading-7">
      <p>높은 점수나 강조된 항목만으로 AI 사용을 확정하지 말고, 자기소개서 내용과 함께 검토해 주십시오.</p>
      <section aria-label="AI 검토 결과 요약">
        <p className="font-medium text-[var(--ink-muted)]">AI 사용 의심도</p>
        <p className="mt-1 tabular-nums">
          <span className="text-[44px] font-bold leading-none text-[var(--ink)]">{result ? headline.value : "-"}</span>
          {result && <span className="ml-1 font-medium text-[var(--ink-muted)]">/ 100점</span>}
        </p>
        <p className="mt-2 text-[15px] text-[var(--ink-muted)]">
          {aiDetectionStatus(detection)}
          {result && <> · 기준 {result.threshold_score.toFixed(1)}점 <strong className="text-[var(--ink)]">{result.threshold_applied === false ? "비교 안 함(80자 미만 답변 있음)" : result.threshold_exceeded ? "초과" : "이하"}</strong> · {aiAnalysisTime(result.analyzed_at)}</>}
        </p>
        {detection?.stale && <p role="status" className="mt-2 font-semibold">이전 자기소개서의 결과입니다. 다시 검토해 주십시오.</p>}
        {result && detection?.status !== "succeeded" && <p className="mt-2">마지막으로 성공한 검토 결과입니다.</p>}
      </section>

      <section hidden={purged && !result} aria-label={isChar ? "점수에 영향을 준 표현" : "점수에 영향을 준 문체 항목"} className="space-y-3">
        <h3 className="text-[17px] font-bold">{isChar ? "점수에 영향을 준 표현" : "점수에 영향을 준 문체 항목"}</h3>
        {explanation?.version === "style-contribution-v1" ? <StyleItems result={result!} explanation={explanation} />
          : explanation ? <CharItems explanation={explanation} />
          : <p>{result ? "이전 분석 결과에는 근거가 저장되어 있지 않습니다. ‘AI 재검토’를 누르면 함께 저장됩니다." : "AI 검토를 실행하면 점수와 문체 항목이 표시됩니다."}</p>}
      </section>

      <details className="group break-words border-t border-[var(--line-strong)] pt-4">
        <summary className="flex cursor-pointer list-none items-center gap-1.5 font-semibold [&::-webkit-details-marker]:hidden">
          <ChevronRight size={16} aria-hidden className="transition group-open:rotate-90" />
          분석 방법 및 세부정보
        </summary>
        <dl className="mt-3 grid grid-cols-[6rem_1fr] gap-x-4 gap-y-2 text-[15px]">
          <dt className="text-[var(--ink-muted)]">재는 것</dt>
          <dd>{isChar ? "자기소개서의 2~4글자 표현 패턴" : <>
            <p>문장 길이: 평균, 표준편차, 변동(표준편차/평균)</p>
            <p>문장부호: 쉼표, 마침표, 괄호, 따옴표, 연결어미 뒤 쉼표 비율</p>
            <p>글자 구성: 숫자, 영문 글자, 줄바꿈 비율</p>
            <p>어휘·띄어쓰기: 어휘 다양도(50어절 창), 띄어 써도 되는 자리의 띄어쓰기 비율</p>
            <p className="text-[var(--ink-muted)]">13가지를 네 답변마다 재서 평균과 가장 낮은 값을 씁니다.</p>
          </>}</dd>
          <dt className="text-[var(--ink-muted)]">비교 대상</dt>
          <dd>사람이 쓴 자기소개서와 AI 작성 예시</dd>
          <dt className="text-[var(--ink-muted)]">점수</dt>
          <dd>0~100, 높을수록 AI 작성 예시에 가까움</dd>
          {!!warnings.length && <><dt className="text-[var(--ink-muted)]">참고</dt><dd>{warnings.map((warning, index) => <p key={index}>{warning}</p>)}</dd></>}
          {detection?.last_attempt?.error_code && <><dt className="text-[var(--ink-muted)]">최근 실행 오류</dt><dd>{detection.last_attempt.error_code}</dd></>}
        </dl>
      </details>
    </div>
  );
}
