"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { api, ApiError, type TalentAiJudge } from "@/lib/api";

/** 공고 화면의 인재상 AI 판정 진행·다시 돌리기(TALENT-002). 서버에서 꺼 두면 아무것도 그리지 않음 */
export default function TalentAiJudgePanel({ jobId }: { jobId: string }) {
  const [state, setState] = useState<TalentAiJudge | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => api.getTalentAiJudge(jobId).then(setState, () => {}), [jobId]);
  useEffect(() => {
    void load();
  }, [load]);
  // ponytail: 실패한 문항만 다시 넣으면 서버 수치로는 도는지 알 수 없어, 누른 뒤에는 새로고침 전까지 도는 것으로 봄
  const [queued, setQueued] = useState(false);
  // 재판정을 누른 뒤 도는 동안에도 작은 단추를 유지함
  const [rerun, setRerun] = useState(false);
  const running = !!state?.running || queued;
  // 판정이 도는 동안만 10초마다 다시 물음
  useEffect(() => {
    if (!running) return;
    const t = setInterval(load, 10_000);
    return () => clearInterval(t);
  }, [running, load]);

  if (!state?.enabled) return null;
  const done = !running && state.total > 0 && state.done >= state.total;

  async function start() {
    if (done) setRerun(true);
    setBusy(true);
    setError(null);
    try {
      if ((await api.startTalentAiJudge(jobId)).queued > 0) setQueued(true);
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.reason : "요청하지 못하였습니다. 잠시 후 다시 시도해 주십시오.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-8 rounded-lg border border-[var(--line)] bg-[var(--bg-2)] px-3.5 py-3 text-[15px]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-[var(--ink-muted)]">
          <span className="font-bold text-[var(--ink)]">인재상 AI 판정</span>
          <span className="ml-3 tabular-nums">
            진행 {state.done} / {state.total}건
            {state.failed > 0 && `, 실패 ${state.failed}건`}
          </span>
        </div>
        {done || rerun ? (
          <button type="button" onClick={start} disabled={busy || running} className={`inline-flex items-center gap-1.5 text-[12px] px-3 py-1.5 rounded-md border transition ${
            busy || running ? "border-[var(--line)] text-[var(--ink-soft)] cursor-not-allowed" : "border-[var(--line-strong)] text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--bg-2)]"
          }`}>
            <RefreshCw size={12} className={busy || running ? "animate-spin" : ""} />
            {running ? "판정 중" : "AI 재판정"}
          </button>
        ) : (
          <button type="button" className="btn-ghost" onClick={start} disabled={busy || running}>
            {running ? "판정 중" : "AI 판정"}
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-[14px] text-[var(--bad)]">
          {error}
        </p>
      )}
    </section>
  );
}
