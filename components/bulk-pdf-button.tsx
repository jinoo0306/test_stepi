"use client";

import { useEffect, useRef, useState } from "react";
import { FileArchive, Loader2, RefreshCw } from "lucide-react";
import { failText, apiFetch, downloadUrl } from "@/lib/api";
import { stopReason } from "@/lib/bulk-pdf";
import { formatShortDateTime } from "@/lib/format-date";

type Status = {
  status: "running" | "ready" | "error";
  done: number;
  total: number;
  failed: string[];
  error: string | null;
  /** 묶음을 만들기 시작한 시각(초) */
  created_at?: number;
};

const POLL_MS = 2000;
const STORAGE_PREFIX = "stepi:bulk-pdf:";

/** 비공개 모드 등에서 localStorage 접근 자체가 막힐 수 있음 */
function readTaskId(jobId: string): string | null {
  try {
    return localStorage.getItem(STORAGE_PREFIX + jobId);
  } catch {
    return null;
  }
}

function saveTaskId(jobId: string, taskId: string | null): void {
  try {
    if (taskId) localStorage.setItem(STORAGE_PREFIX + jobId, taskId);
    else localStorage.removeItem(STORAGE_PREFIX + jobId);
  } catch {
    /* 저장 못 해도 이번 화면에서는 그대로 진행됨 */
  }
}

/**
 * 전체 지원자 PDF 를 ZIP 으로 받음
 *
 * 한 번의 요청으로 끝내지 않는 이유는 Cloudflare 원본 타임아웃(100초) 때문임. 지원자가
 * 수백 명이면 동기 요청은 반드시 끊김. 그래서 시작, 진행률 폴링, 내려받기로 나눔.
 *
 * task_id 를 localStorage 에 남기는 이유는, 화면을 떠나도 렌더러는 계속 만들고 결과를
 * 6시간 보관하기 때문임. 열쇠를 안 들고 있으면 다 만들어진 ZIP 을 못 받고 처음부터
 * 다시 만들게 됨. 담당자가 다른 지원자를 보러 다녀오는 건 자연스러운 동작임
 */
export default function BulkPdfButton({ jobId, blocked }: { jobId: string; /** 새로 만들 수 없는 까닭. 만들어 둔 ZIP 은 그래도 받음 */ blocked?: string }) {
  const [taskId, setTaskId] = useState<string | null>(null);
  const [state, setState] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // 다시 생성이 실패하면 돌아갈, 다 만들어 둔 작업(화면을 떠나면 잊음)
  const readyRef = useRef<string | null>(null);

  // 서버 렌더에는 localStorage 가 없으므로 첫 그림 뒤에 읽음
  useEffect(() => {
    const saved = readTaskId(jobId);
    if (!saved) return;
    setTaskId(saved);
    setBusy(true);
  }, [jobId]);

  useEffect(() => {
    if (!taskId) return;
    let cancelled = false;

    const poll = async () => {
      try {
        const res = await apiFetch(
          `/analysis-jobs/${encodeURIComponent(jobId)}/applicants-report/${taskId}`,
          { cache: "no-store" },
        );
        // 렌더러가 재기동됐거나 보관 기한이 지났음. 없는 작업을 붙들지 말고 처음으로 돌림
        if (res.status === 404) {
          saveTaskId(jobId, null);
          if (cancelled) return;
          setTaskId(null);
          setState(null);
          setBusy(false);
          return;
        }
        // 요청 한도에 걸린 것은 실패가 아니라 서버는 계속 만드는 중임
        if (res.status === 429) {
          const wait = Number(res.headers.get("Retry-After")) || 10;
          if (!cancelled) timerRef.current = setTimeout(poll, wait * 1000);
          return;
        }
        if (!res.ok) throw new Error(await res.text());
        const next = (await res.json()) as Status;
        if (cancelled) return;
        setState(next);
        if (next.status === "running") {
          timerRef.current = setTimeout(poll, POLL_MS);
        } else if (next.status === "error") {
          saveTaskId(jobId, readyRef.current);
          setError(failText(new Error(stopReason(next)), "PDF 생성에 실패하였습니다."));
          if (readyRef.current) setTaskId(readyRef.current);
          else setBusy(false);
        } else {
          readyRef.current = taskId;
          // 완료분은 열쇠를 남겨 둠. 보관 기한 안에는 다시 들어와도 받을 수 있음
          setBusy(false);
        }
      } catch (e) {
        if (cancelled) return;
        setError(failText(e, "PDF 생성 상태 확인에 실패하였습니다."));
        setBusy(false);
      }
    };
    poll();

    return () => {
      cancelled = true;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [taskId, jobId]);

  const start = async () => {
    setBusy(true);
    setError(null);
    // 만들어 둔 ZIP 은 새 요청이 받아들여질 때까지 둠
    if (state?.status !== "ready") setState(null);
    try {
      const res = await fetch(`/api/bulk-pdf/${encodeURIComponent(jobId)}`, { method: "POST" });
      const body = await res.json();
      if (!res.ok) throw new Error(body?.error ?? "");
      setTaskId(body.task_id);
      saveTaskId(jobId, body.task_id);
      setState({ status: "running", done: 0, total: body.total ?? 0, failed: [], error: null });
    } catch (e) {
      setError(failText(e, "PDF 생성 요청에 실패하였습니다."));
      setBusy(false);
    }
  };

  const zipUrl =
    taskId && state?.status === "ready"
      ? downloadUrl(`/analysis-jobs/${encodeURIComponent(jobId)}/applicants-report/${taskId}.zip`)
      : null;

  const showProgress = busy && state?.status === "running" && state.total > 0;
  // "수험번호: 까닭"에서 번호만. 일부만 실패한 채 작업이 멈췄으면 그 사람 탓으로 읽히므로 보이지 않음
  const failedIds = state && (state.status === "ready" || state.failed.length >= state.total) ? state.failed.map((f) => f.split(": ")[0]) : [];

  return (
    <div className="relative flex flex-col items-end">
      {/* 상태 줄은 버튼 위에 띄움. 자리를 차지하면 옆 버튼들과 높이가 어긋남 */}
      {(showProgress || failedIds.length > 0 || error) && (
        <div className="absolute bottom-full right-0 mb-1 w-max flex flex-col items-end gap-0.5 leading-tight">
          {showProgress && (
            <span className="text-[12px] text-[var(--ink-muted)] tabular-nums whitespace-nowrap">
              {state.done} / {state.total}명
            </span>
          )}
          {error && (
            <span className="text-[12px] text-[var(--bad)] max-w-[480px] text-right">{error}</span>
          )}
          {failedIds.length > 0 && (
            <span className="text-[12px] text-[var(--bad)] whitespace-nowrap" title={failedIds.join(", ")}>
              {failedIds.length}명 실패: {failedIds.slice(0, 3).join(", ")}
              {failedIds.length > 3 && ` 외 ${failedIds.length - 3}명`}
              {zipUrl && "(나머지 지원자는 ZIP 파일에 포함)"}
            </span>
          )}
        </div>
      )}

      {zipUrl ? (
        <div className="flex items-center gap-3">
          <a href={zipUrl} className="btn-ghost inline-flex items-center gap-2" download>
            <FileArchive size={13} /> ZIP 내려받기 ({state!.total - failedIds.length}명
            {state!.created_at ? `, ${formatShortDateTime(new Date(state!.created_at * 1000), "Asia/Seoul")} 생성` : ""})
          </a>
          <button
            type="button"
            onClick={start}
            disabled={busy || !!blocked}
            className="btn-ghost inline-flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            title={blocked ?? "지금 자료로 PDF를 다시 생성합니다."}
          >
            <RefreshCw size={13} /> 다시 생성
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={start}
          disabled={busy || !!blocked}
          className="btn-ghost inline-flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
          title={blocked ?? "지원자별 PDF를 생성하여 ZIP 파일로 묶습니다."}
        >
          {busy ? <Loader2 size={13} className="animate-spin" /> : <FileArchive size={13} />}
          {busy ? "생성 중" : "전체 지원자 PDF"}
        </button>
      )}
    </div>
  );
}
