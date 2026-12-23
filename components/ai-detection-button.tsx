"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import type { AiDetection } from "@/lib/api";
import { aiDetectionStatus } from "@/lib/ai-usage";
import { failText, hasHangul } from "@/lib/api";

export default function AiDetectionButton({ jobId, applicantId, running = false, done = false }: { jobId: string; applicantId: string; running?: boolean; done?: boolean }) {
  const router = useRouter();
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [refreshing, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  async function run() {
    if (lock.current) return;
    lock.current = true; setBusy(true); setMessage(""); setFailed(false);
    try {
      const response = await fetch(`/api/ai-detection?job=${encodeURIComponent(jobId)}&applicant=${encodeURIComponent(applicantId)}`, { method: "POST" });
      if (!response.ok || response.redirected) {
        const errors: Record<number, string> = {
          401: "로그인이 필요합니다.", 403: "이 주소에서는 검토를 실행할 수 없습니다. 접속 주소를 확인해 주십시오.",
          404: "분석 또는 지원자를 찾을 수 없습니다.", 409: "분석 완료 여부와 현재 실행 상태를 확인해 주십시오.",
          422: "저장된 문항과 답변을 확인해 주십시오.",
          503: "AI 검토 기능이 비활성화되어 있거나 계산 서비스에 연결할 수 없습니다.",
          504: "응답 대기 시간이 초과되었습니다. 새로고침하여 저장 상태를 확인해 주십시오.",
        };
        // 403 은 접속 주소 불일치와 web·api 토큰 불일치 두 가지라 응답으로 나눔
        if (response.status === 403 && (await response.json().catch(() => null))?.error !== "origin_not_allowed") errors[403] = "검토 실행 권한을 확인해 주십시오.";
        // 원문을 지운 분석처럼 서버가 한글로 까닭을 주는 409 는 그 글을 보임
        if (response.status === 409) {
          const detail = (await response.json().catch(() => null))?.detail;
          if (hasHangul(detail)) errors[409] = detail;
        }
        throw new Error(response.redirected ? "로그인이 필요합니다." : errors[response.status] ?? "검토 요청에 실패하였습니다. 이전 저장 결과는 유지됩니다.");
      }
      const result = await response.json() as AiDetection;
      setMessage(result.status === "succeeded" ? "" : aiDetectionStatus(result));
    } catch (error) {
      setMessage(failText(error, "검토 요청에 실패하였습니다.")); setFailed(true);
    } finally {
      setBusy(false); lock.current = false;
      startTransition(() => router.refresh());
    }
  }
  const off = busy || refreshing || running;
  const label = busy || running ? "AI 검토 중" : refreshing ? "결과 갱신 중" : done ? "AI 재검토" : "AI 검토 실행";
  return <div className="flex flex-col items-end gap-2 print:hidden">
    {done ? (
      <button type="button" onClick={run} disabled={off} className={`inline-flex items-center gap-1.5 text-[12px] px-3 py-1.5 rounded-md border transition ${
        off ? "border-[var(--line)] text-[var(--ink-soft)] cursor-not-allowed" : "border-[var(--line-strong)] text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--bg-2)]"
      }`}>
        <RefreshCw size={12} className={off ? "animate-spin" : ""} />
        {label}
      </button>
    ) : (
      <button type="button" onClick={run} disabled={off} className="rounded-md border border-[var(--line-strong)] px-4 py-2.5 text-base font-semibold disabled:opacity-50">
        {label}
      </button>
    )}
    {running && <button type="button" onClick={() => startTransition(() => router.refresh())} disabled={refreshing} className="underline">진행 상태 확인</button>}
    {message && <p role="status" className={`max-w-md text-balance text-right text-sm leading-relaxed ${failed ? "text-[var(--bad)]" : "text-[var(--ink-muted)]"}`}>{message}</p>}
  </div>;
}
