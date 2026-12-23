"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ListChecks, Pencil, Plus, X } from "lucide-react";
import PageHeader from "@/components/page-header";
import { Bar, Skeleton, SkeletonCells } from "@/components/page-skeleton";
import { formatStamp } from "@/lib/format-date";
import { useFocusTrap } from "@/lib/use-focus-trap";
import { nameOf } from "../jobs/job-list";
import { api, ApiError, type JobSummary, type TalentAxis, type TalentCriteria, type TalentCriterion, type TalentCriterionInput, type TalentPreviewRow } from "@/lib/api";

type Form = TalentCriterionInput & { item_id: string | null; updated_at: string; saved_name: string };
type AxisForm = { no: number | null; axis: string; updated_at: string; saved_name: string };
const AXIS_MAX = 20;

const FIELDS: { key: keyof TalentCriterionInput; label: string; max: number; required: boolean; rows: number }[] = [
  { key: "name", label: "문항 이름", max: 50, required: true, rows: 1 },
  { key: "question", label: "질문", max: 500, required: true, rows: 3 },
  { key: "rule", label: "판정 기준", max: 1000, required: true, rows: 5 },
  { key: "x_example", label: "X 예시", max: 500, required: false, rows: 3 },
];

const failText = (e: unknown, fallback: string) => (e instanceof ApiError ? e.reason : fallback);

/** 인재상 유형(TALENT-003)과 문항(기준 문장, TALENT-001) 추가·수정·삭제 */
export default function TalentCriteriaPage() {
  const [data, setData] = useState<TalentCriteria | null>(null);
  const [failed, setFailed] = useState(false);
  const [axisNo, setAxisNo] = useState(1);
  const [form, setForm] = useState<Form | null>(null);
  const [axisForm, setAxisForm] = useState<AxisForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await api.getTalentCriteria());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 첫 조회
    void load();
  }, [load]);

  useEffect(() => {
    if ((!form && !axisForm) || saving) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && (setForm(null), setAxisForm(null));
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [form, axisForm, saving]);

  // 고른 유형을 지우면 첫 유형으로
  const axis = data?.axes.find((a) => a.no === axisNo) ?? data?.axes[0];
  // 판정 수를 주는 백엔드(TALENT-002)면 "판정 방식" 칸 자리에 판정 수와 신고 수를 보임
  const counted = !!data?.axes.some((a) => a.items.some((i) => i.judged_count !== undefined));
  // 새로 더한 유형처럼 목록 밖에 있는 것을 고르면 보이게 맞춤
  const picked = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (axis?.no === axisNo) picked.current?.scrollIntoView({ block: "nearest" });
  }, [axis?.no, axisNo]);

  function open(item: TalentCriterion | null) {
    setError(null);
    setForm(
      item
        ? { item_id: item.item_id, name: item.name, question: item.question, rule: item.rule, x_example: item.x_example ?? "", updated_at: item.updated_at, saved_name: item.name }
        : { item_id: null, name: "", question: "", rule: "", x_example: "", updated_at: "", saved_name: "" },
    );
  }

  async function run(job: () => Promise<unknown>) {
    setSaving(true);
    setError(null);
    try {
      await job();
      setForm(null);
      setAxisForm(null);
      await load();
    } catch (e) {
      setError(failText(e, "저장하지 못하였습니다. 잠시 후 다시 시도해 주십시오."));
      // 다른 곳에서 먼저 바뀐 경우 목록을 새로 받아 둠
      if (e instanceof ApiError && (e.status === 409 || e.status === 404)) await load();
    } finally {
      setSaving(false);
    }
  }

  function save() {
    if (!form) return;
    const body = { name: form.name.trim(), question: form.question.trim(), rule: form.rule.trim(), x_example: form.x_example?.trim() || null };
    const empty = FIELDS.find((f) => f.required && !body[f.key]);
    if (empty) return setError(`${empty.label}을(를) 입력해 주십시오.`);
    void run(() =>
      form.item_id
        ? api.putTalentCriterion(form.item_id, { ...body, updated_at: form.updated_at })
        : api.addTalentCriterion(axis!.no, body),
    );
  }

  function openAxis(a: TalentAxis | null) {
    setError(null);
    setAxisForm(a ? { no: a.no, axis: a.axis, updated_at: a.updated_at, saved_name: a.axis } : { no: null, axis: "", updated_at: "", saved_name: "" });
  }

  function saveAxis() {
    if (!axisForm) return;
    const { no, updated_at } = axisForm;
    const name = axisForm.axis.trim();
    if (!name) return setError("유형 이름을(를) 입력해 주십시오.");
    void run(async () => {
      if (no === null) setAxisNo((await api.addTalentAxis(name)).no);
      else await api.putTalentAxis(no, name, updated_at);
    });
  }

  function removeAxis() {
    if (axisForm?.no == null) return;
    if (!window.confirm(`${axisForm.saved_name}을(를) 삭제하시겠습니까? 삭제한 후에는 복구할 수 없습니다.`)) return;
    const { no, updated_at } = axisForm;
    void run(() => api.deleteTalentAxis(no, updated_at));
  }

  function remove() {
    if (!form?.item_id) return;
    if (!window.confirm(`${form.saved_name}을(를) 삭제하시겠습니까? 삭제한 후에는 복구할 수 없습니다.`)) return;
    void run(() => api.deleteTalentCriterion(form.item_id!, form.updated_at));
  }

  return (
    <div className="px-6 lg:px-10 py-9 max-w-[1480px] mx-auto fade-up">
      <PageHeader
        eyebrow="지원자 분석"
        icon={ListChecks}
        title="인재상 기준"
        description={<>인재상 유형별 문항과 판정 기준입니다. 수정한 내용은 지원자 상세의 인재상에 바로 반영됩니다. 판정 기준을 고치거나 새로 추가한 문항은 판정 기준이 마련될 때까지 <abbr title="판정 불가">N</abbr> 으로 표시됩니다.</>}
        wideDescription
      />

      {failed ? (
        <div className="mt-8 panel text-[15px] text-[var(--ink-muted)]">인재상 기준을 불러오지 못하였습니다. 잠시 후 새로고침해 주십시오.</div>
      ) : !data ? (
        // 화면 머리 아래는 버튼·표 머리글까지 막대로 둠
        <Skeleton label="인재상 기준을 불러오는 중입니다" className="mt-8 flex gap-6 items-start">
          <div className="w-[168px] shrink-0 flex flex-col gap-3">
            <Bar className="h-10 w-full" />
            <div className="space-y-0.5 px-0.5 py-1.5 rounded-[10px] border border-[var(--line-strong)] bg-[var(--paper)]">
              {Array.from({ length: 12 }).map((_, i) => (
                <div key={i} className="flex items-center justify-between gap-2 px-3 py-2.5">
                  <Bar className="h-4 w-28" />
                  <Bar className="h-3.5 w-4" />
                </div>
              ))}
            </div>
          </div>
          <section className="panel flex-1 min-w-0">
            <div className="flex items-center justify-between gap-4 pb-3.5 mb-2 border-b border-[var(--line)]">
              <Bar className="h-5 w-40" />
              <Bar className="h-10 w-28" />
            </div>
            <table className="w-full text-[14.5px] border-collapse">
              <thead>
                <tr className="text-left text-[13.5px] text-[var(--ink-muted)] border-b border-[var(--line)]">
                  {["w-[44px]", "w-[112px]", "", "", "w-[84px]"].map((w, i) => (
                    <th key={i} className={`py-2.5 pr-3 ${w}`}><Bar className="h-4 w-10" /></th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <SkeletonCells rows={6} cols={5} td="py-4 pr-3 border-b border-[var(--line)]" />
              </tbody>
            </table>
          </section>
        </Skeleton>
      ) : (
        <div className="mt-8 flex gap-6 items-start">
          {/* 목록만 따로 스크롤(스크롤바는 올렸을 때만), 화면을 내려도 따라옴. 유형 추가는 목록 위 버튼 */}
          <div className="w-[168px] shrink-0 md:sticky md:top-6 flex flex-col gap-3 max-h-[calc(100vh-48px)]">
            <button type="button" className="btn-ghost shrink-0 flex items-center justify-center gap-1.5" onClick={() => openAxis(null)}>
              <Plus size={16} aria-hidden="true" /> 유형 추가
            </button>
            <nav aria-label="인재상 유형" className="min-h-0 overflow-y-auto space-y-0.5 px-0.5 py-1.5 rounded-[10px] border border-[var(--line-strong)] bg-[var(--paper)] [scrollbar-width:thin] [scrollbar-gutter:stable_both-edges] [scrollbar-color:transparent_transparent] hover:[scrollbar-color:var(--line-strong)_transparent] has-[:focus-visible]:[scrollbar-color:var(--line-strong)_transparent]">
              {data.axes.map((a) => (
                <button
                  key={a.no}
                  ref={a.no === axis?.no ? picked : undefined}
                  type="button"
                  aria-current={a.no === axis?.no}
                  onClick={() => setAxisNo(a.no)}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[6px] text-left text-[14.5px] focus-visible:outline-offset-[-2px] transition ${
                    a.no === axis?.no ? "bg-[var(--ink)] text-white font-semibold focus-visible:outline-white" : "text-[var(--ink)] hover:bg-[var(--bg-2)]"
                  }`}
                >
                  <span>
                    {a.no}. {a.axis}
                  </span>
                  <span className={`shrink-0 whitespace-nowrap text-[13px] tabular-nums ${a.no === axis?.no ? "text-white" : "text-[var(--ink-muted)]"}`}>{a.items.length}문항</span>
                </button>
              ))}
            </nav>
          </div>

          <section className="panel flex-1 min-w-0">
            <div className="flex items-center justify-between gap-4 pb-3.5 mb-2 border-b border-[var(--line)]">
              <div className="flex items-center gap-2.5">
                <span className="mark" />
                <h2 className="text-[20px] font-bold tracking-[-0.01em] text-[var(--ink)]">
                  {axis?.no}. {axis?.axis}
                </h2>
                {axis && (
                  <button type="button" className="inline-flex items-center gap-[5px] px-[9px] py-[3px] border border-[var(--line-strong)] rounded-[2px] text-[13.5px] text-[var(--ink)] hover:border-[var(--ink)]" onClick={() => openAxis(axis)}>
                    <Pencil size={13} aria-hidden="true" /> 수정
                  </button>
                )}
              </div>
              {axis && (
                <button type="button" className="btn-primary inline-flex items-center gap-1.5" onClick={() => open(null)}>
                  <Plus size={16} aria-hidden="true" /> 문항 추가
                </button>
              )}
            </div>

            {!axis?.items.length ? (
              <p className="py-8 text-center text-[15px] text-[var(--ink-muted)]">등록된 문항이 없습니다.</p>
            ) : (
              <table className="w-full text-[14.5px] border-collapse">
                <thead>
                  <tr className="text-left text-[13.5px] text-[var(--ink-muted)] border-b border-[var(--line)]">
                    <th className="py-2.5 pr-3 w-[44px] font-medium">번호</th>
                    <th className="py-2.5 pr-3 w-[112px] font-medium">문항 이름</th>
                    <th className="py-2.5 pr-3 font-medium">질문</th>
                    <th className="py-2.5 pr-3 font-medium">판정 기준</th>
                    <th className={`py-2.5 font-medium ${counted ? "w-[84px]" : "w-[200px]"}`}>{counted ? "판정 수 · 신고 수" : "판정 방식"}</th>
                  </tr>
                </thead>
                <tbody>
                  {axis.items.map((it, i) => (
                    <tr
                      key={it.item_id}
                      onClick={() => open(it)}
                      className="align-top border-b border-[var(--line)] last:border-b-0 cursor-pointer hover:bg-[var(--bg-2)]"
                    >
                      <td className="py-3 pr-3 tabular-nums text-[var(--ink-muted)]">{i + 1}</td>
                      <td className="py-3 pr-3 font-semibold text-[var(--ink)] whitespace-pre-line">
                        <button type="button" className="text-left hover:underline" onClick={(e) => (e.stopPropagation(), open(it))}>
                          {it.name}
                        </button>
                      </td>
                      <td className="py-3 pr-3 text-[var(--ink)] whitespace-pre-line">{it.question}</td>
                      <td className="py-3 pr-3 text-[var(--ink)] whitespace-pre-line">{it.rule}</td>
                      <td className="py-3 text-[13.5px]">
                        {counted ? (
                          <span className="tabular-nums text-[var(--ink)]">
                            판정 {it.judged_count ?? 0}
                            <br />
                            신고 {it.report_count ?? 0}
                          </span>
                        ) : it.judged_by === "code" ? (
                          <span className="text-[var(--ink)]">규칙 판정</span>
                        ) : (
                          <>
                            <span className="font-semibold text-[var(--ink)]">판정 대기</span>
                            {it.pending_reason && <span className="block mt-1 text-[var(--ink-muted)]">{it.pending_reason}</span>}
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>
      )}

      {form && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(27,26,64,0.32)] p-4">
          <DialogForm label={form.item_id ? "문항 수정" : "문항 추가"} onSubmit={save}>
            <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-4 border-b border-[var(--line)]">
              <h2 className="text-[17px] font-bold text-[var(--ink)]">
                {axis?.axis} 문항 {form.item_id ? "수정" : "추가"}
              </h2>
              <button
                type="button"
                onClick={() => setForm(null)}
                aria-label="닫기"
                className="shrink-0 p-1.5 text-[var(--ink-muted)] hover:bg-[var(--bg-2)] hover:text-[var(--ink)] transition"
              >
                <X size={20} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
              {FIELDS.map((f) => (
                <label key={f.key} className="block">
                  <span className="block mb-1.5 text-[14px] font-semibold text-[var(--ink)]">
                    {f.label}
                    {f.required && <em className="ml-1 not-italic text-[12.5px] font-normal text-[var(--ink-muted)]">필수</em>}
                  </span>
                  {f.rows === 1 ? (
                    <input
                      className="input"
                      maxLength={f.max}
                      value={form[f.key] ?? ""}
                      onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                    />
                  ) : (
                    <textarea
                      className="input"
                      rows={f.rows}
                      maxLength={f.max}
                      value={form[f.key] ?? ""}
                      onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                    />
                  )}
                </label>
              ))}
              {counted && axis && <Preview axisNo={axis.no} form={form} />}
            </div>
            <div className="flex items-center justify-between gap-4 px-6 py-4 border-t border-[var(--line)]">
              <div className="min-w-0">
                {error && (
                  <p role="alert" className="text-[14px] text-[var(--bad)]">
                    {error}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {form.item_id && (
                  <button type="button" className="px-3 py-2 text-[14px] text-[var(--bad)] hover:underline" onClick={remove} disabled={saving}>
                    삭제
                  </button>
                )}
                <button type="button" className="btn-ghost py-[calc(0.72rem-1px)]! px-[calc(1.35rem-1px)]! text-[0.95rem]!" onClick={() => setForm(null)} disabled={saving}>
                  취소
                </button>
                <button type="submit" className="btn-primary" disabled={saving}>
                  {saving ? "저장 중" : "저장"}
                </button>
              </div>
            </div>
          </DialogForm>
        </div>
      )}

      {axisForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(27,26,64,0.32)] p-4">
          <DialogForm label={axisForm.no === null ? "유형 추가" : "유형 수정"} onSubmit={saveAxis}>
            <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-4 border-b border-[var(--line)]">
              <h2 className="text-[17px] font-bold text-[var(--ink)]">{axisForm.no === null ? "유형 추가" : `${axisForm.saved_name} 수정`}</h2>
              <button
                type="button"
                onClick={() => setAxisForm(null)}
                aria-label="닫기"
                className="shrink-0 p-1.5 text-[var(--ink-muted)] hover:bg-[var(--bg-2)] hover:text-[var(--ink)] transition"
              >
                <X size={20} />
              </button>
            </div>
            <div className="px-6 py-5">
              <label className="block">
                <span className="block mb-1.5 text-[14px] font-semibold text-[var(--ink)]">
                  유형 이름
                  <em className="ml-1 not-italic text-[12.5px] font-normal text-[var(--ink-muted)]">필수</em>
                </span>
                <input className="input" maxLength={AXIS_MAX} value={axisForm.axis} onChange={(e) => setAxisForm({ ...axisForm, axis: e.target.value })} />
              </label>
              {axisForm.no === null && <p className="mt-2 text-[13.5px] text-[var(--ink-muted)]">새 유형은 문항 없이 만들어집니다. 만든 뒤 문항을 추가해 주십시오.</p>}
            </div>
            <div className="flex items-center justify-between gap-4 px-6 py-4 border-t border-[var(--line)]">
              <div className="min-w-0">
                {error && (
                  <p role="alert" className="text-[14px] text-[var(--bad)]">
                    {error}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {axisForm.no !== null && (
                  <button type="button" className="px-3 py-2 text-[14px] text-[var(--bad)] hover:underline" onClick={removeAxis} disabled={saving}>
                    삭제
                  </button>
                )}
                <button type="button" className="btn-ghost py-[calc(0.72rem-1px)]! px-[calc(1.35rem-1px)]! text-[0.95rem]!" onClick={() => setAxisForm(null)} disabled={saving}>
                  취소
                </button>
                <button type="submit" className="btn-primary" disabled={saving}>
                  {saving ? "저장 중" : "저장"}
                </button>
              </div>
            </div>
          </DialogForm>
        </div>
      )}
    </div>
  );
}

/** 저장하기 전에 지금 입력한 문장으로 지원자 3명까지 판정해 봄(TALENT-002 FR-014). 결과는 저장되지 않음 */
function Preview({ axisNo, form }: { axisNo: number; form: Form }) {
  const [jobs, setJobs] = useState<JobSummary[]>([]);
  const [jobId, setJobId] = useState("");
  const [ids, setIds] = useState("");
  const [busy, setBusy] = useState(false);
  const [rows, setRows] = useState<TalentPreviewRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const closed = useRef(false);
  useEffect(() => {
    api.listJobs({ limit: 50, status: "done" }).then((r) => setJobs(r.items), () => {});
    return () => void (closed.current = true);
  }, []);

  async function run() {
    const applicant_ids = ids.split(",").map((s) => s.trim()).filter(Boolean);
    if (!jobId || !applicant_ids.length || applicant_ids.length > 3) return setError("분석과 지원자 번호를 3명까지 입력해 주십시오.");
    setBusy(true);
    setError(null);
    setRows(null);
    try {
      const { preview_id } = await api.startTalentPreview({
        axis_no: axisNo, question: form.question.trim(), rule: form.rule.trim(), x_example: form.x_example?.trim() || null, job_id: jobId, applicant_ids,
      });
      // ponytail: 3초마다 5분까지 물음. 연구실 모델이 분석 중이면 더 걸릴 수 있음
      for (let i = 0; i < 100; i++) {
        await new Promise((r) => setTimeout(r, 3000));
        if (closed.current) return;
        const res = await api.getTalentPreview(preview_id);
        if (res.status === "done") return setRows(res.results);
        if (res.status === "failed") break;
      }
      setError("미리보기를 끝내지 못하였습니다. 잠시 후 다시 시도해 주십시오.");
    } catch (e) {
      setError(failText(e, "미리보기를 끝내지 못하였습니다. 잠시 후 다시 시도해 주십시오."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="border-t border-[var(--line)] pt-4">
      <span className="block mb-1.5 text-[14px] font-semibold text-[var(--ink)]">미리보기</span>
      <div className="flex flex-wrap items-center gap-2">
        <select className="input min-w-0 flex-1" aria-label="분석" value={jobId} onChange={(e) => setJobId(e.target.value)}>
          <option value="">분석 선택</option>
          {jobs.map((j) => (
            <option key={j.job_id} value={j.job_id}>
              {nameOf(j)}{!j.request_id && ` · ${formatStamp(j.created_at)}`}
            </option>
          ))}
        </select>
        <input className="input w-[200px]" aria-label="지원자 번호" placeholder="지원자 번호, 쉼표로 3명까지" value={ids} onChange={(e) => setIds(e.target.value)}
          // 편집 창 form 안이라 Enter 가 문항 저장으로 가지 않게 함
          onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), void run())} />
        <button type="button" className="btn-ghost" onClick={run} disabled={busy}>
          {busy ? "판정 중" : "미리보기"}
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-[14px] text-[var(--bad)]">
          {error}
        </p>
      )}
      {rows && (
        <ul className="mt-3 space-y-2 text-[14px]">
          {rows.map((r) => (
            <li key={r.applicant_id} className="text-[var(--ink)]">
              <span className="font-semibold">{r.applicant_id}</span> <span className="font-bold">{r.verdict}</span>
              {r.reason && <span className="ml-2 text-[var(--ink-muted)]">{r.reason}</span>}
              {r.evidence.map((e, i) => (
                <span key={i} className="block text-[13.5px] text-[var(--ink-muted)]">
                  “{e.quote}”
                </span>
              ))}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-[13px] text-[var(--ink-muted)]">미리보기 결과는 저장되지 않으며 점수에 들어가지 않습니다.</p>
    </div>
  );
}

/** 편집 창. 열릴 때마다 새로 붙어 초점을 가두고 닫히면 누른 자리로 돌려줌 */
function DialogForm({ label, onSubmit, children }: { label: string; onSubmit: () => void; children: ReactNode }) {
  const ref = useRef<HTMLFormElement>(null);
  useFocusTrap(ref);
  return (
    <form
      ref={ref}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      className="w-full max-w-[640px] max-h-[88vh] flex flex-col bg-[var(--paper)] shadow-[0_12px_40px_rgba(27,26,64,0.28)] outline-none"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      {children}
    </form>
  );
}
