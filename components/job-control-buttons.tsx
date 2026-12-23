"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { failText, api, type JobStatus } from "@/lib/api";

export default function JobControlButtons({
  jobId,
  status,
}: {
  jobId: string;
  status: JobStatus;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [err, setErr] = useState<string | null>(null);

  const canCancel = status === "running" || status === "pending";
  const canResume = status === "cancelled" || status === "failed";

  const cancel = () => {
    if (!confirm("진행 중인 분석을 중단합니다.\n처리 중인 지원자의 분석을 마친 후 중단되며, 최대 2분이 소요됩니다. 계속하시겠습니까?")) return;
    setErr(null);
    startTransition(async () => {
      try {
        await api.cancelJob(jobId);
        router.refresh();
      } catch (e) {
        setErr(failText(e, "중단에 실패하였습니다."));
      }
    });
  };

  const resume = () => {
    setErr(null);
    startTransition(async () => {
      try {
        await api.resumeJob(jobId);
        router.refresh();
      } catch (e) {
        setErr(failText(e, "재개에 실패하였습니다."));
      }
    });
  };

  const trash = () => {
    const msg = canCancel
      ? "진행 중인 분석을 중단하고 삭제 항목으로 이동합니다.\n삭제 항목에서 복구하거나 영구 삭제할 수 있습니다. 계속하시겠습니까?"
      : "이 분석을 삭제 항목으로 이동합니다.\n삭제 항목에서 복구하거나 영구 삭제할 수 있습니다. 계속하시겠습니까?";
    if (!confirm(msg)) return;
    setErr(null);
    startTransition(async () => {
      try {
        await api.softDeleteJob(jobId);
        router.replace("/jobs");
      } catch (e) {
        setErr(failText(e, "삭제에 실패하였습니다."));
      }
    });
  };

  return (
    <div className="flex items-center gap-3 flex-wrap">
      {canCancel && (
        <button
          type="button"
          onClick={cancel}
          disabled={pending}
          className="btn-ghost"
          style={{ borderColor: "var(--bad)", color: "var(--bad)" }}
        >
          {pending ? "처리 중" : "분석 중단"}
        </button>
      )}
      {canResume && (
        <button type="button" onClick={resume} disabled={pending} className="btn-primary">
          {pending ? "처리 중" : "분석 재개"}
        </button>
      )}
      <button
        type="button"
        onClick={trash}
        disabled={pending}
        title="삭제 항목으로 이동"
        aria-label="삭제 항목으로 이동"
        className="inline-flex items-center gap-1.5 rounded-[2px] border border-[var(--line-strong)] px-3 py-[7px] text-[13px] text-[var(--ink-muted)] hover:border-[var(--bad)] hover:text-[var(--bad)] hover:bg-[var(--bad)]/5 transition disabled:opacity-50"
      >
        <Trash2 size={14} strokeWidth={1.7} />
        삭제
      </button>
      {err && <span className="text-[12px] text-[var(--bad)]">{err}</span>}
    </div>
  );
}
