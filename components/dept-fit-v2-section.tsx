"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RefreshCw } from "lucide-react";
import { failText, api, type DeptFitResponse } from "@/lib/api";
import DeptFitList from "@/components/dept-fit-list";
import { Bar, Skeleton } from "@/components/page-skeleton";

// 재계산 뒤 다시 읽는 간격과 기다리는 한도. 한도는 임시값임
const POLL_MS = 5000;
const RECOMPUTE_WAIT_MS = 3 * 60_000;

export default function DeptFitV2Section({
  jobId,
  applicantId,
  scoreOnly = false,
  readOnly = false,
}: {
  jobId: string;
  applicantId: string;
  scoreOnly?: boolean;
  /** 리뷰어(ACCT-002). 재계산 단추 없음 */
  readOnly?: boolean;
}) {
  const [data, setData] = useState<DeptFitResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const key = `${jobId}/${applicantId}`;
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const enqueuing = busyKey === key;
  const router = useRouter();
  const polling = useRef<object | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const res = await api.getDeptFit(jobId, applicantId);
      setData(res);
      setError(null);
    } catch (e) {
      setError(failText(e, "직군 적합도를 불러오지 못하였습니다."));
    } finally {
      setLoading(false);
    }
  }, [jobId, applicantId]);

  useEffect(() => {
    refresh();
  }, [refresh]);
  // 다른 지원자로 옮기거나 화면을 떠나면 다시 읽기를 멈춤
  useEffect(() => () => { polling.current = null; setBusyKey(null); }, [jobId, applicantId]);

  // 재계산은 워커가 뒤에서 하므로 계산 시각이 바뀔 때까지 다시 읽고, 바뀌면 위쪽 상위 부서 칸도 다시 그림
  const onRecompute = async () => {
    const before = data?.computed_at ?? null;
    setBusyKey(key);
    try {
      await api.recomputeDeptFit(jobId, applicantId);
    } catch (e) {
      setError(failText(e, "재계산에 실패하였습니다."));
      setBusyKey(null);
      return;
    }
    const run = {};
    polling.current = run;
    const until = Date.now() + RECOMPUTE_WAIT_MS;
    const tick = async () => {
      if (polling.current !== run) return;
      const res = await api.getDeptFit(jobId, applicantId).catch(() => null);
      if (polling.current !== run) return;
      if (res && res.computed_at !== before) {
        setData(res);
        setError(null);
        router.refresh();
      } else if (Date.now() < until) {
        setTimeout(tick, POLL_MS);
        return;
      } else {
        setError("재계산이 끝나지 않았습니다. 잠시 후 새로고침해 주십시오.");
      }
      polling.current = null;
      setBusyKey(null);
    };
    setTimeout(tick, POLL_MS);
  };

  if (loading) {
    // 직군 목록(DeptFitList)과 같은 줄 모양
    return (
      <Skeleton label="직군 적합도를 불러오는 중입니다">
        <Bar className="h-4 w-[min(360px,70%)] mb-4" />
        <div className="border-t-2 border-[var(--line-strong)]">
          {[0, 1, 2].map((i) => (
            <div key={i} className="grid grid-cols-12 gap-x-4 items-center py-4 border-b border-[var(--line)]">
              <Bar className="col-span-1 h-4 w-5" />
              <Bar className="col-span-11 lg:col-span-4 h-5 w-40" />
              <Bar className="col-span-9 lg:col-span-5 h-2 w-full" />
              <Bar className="col-span-3 lg:col-span-2 h-6 w-10 justify-self-end" />
            </div>
          ))}
        </div>
      </Skeleton>
    );
  }

  // 받은 결과가 없는데 실패했으면 "채점 결과 없음"이 아니라 실패로 알림
  if (error && !data) {
    return (
      <div>
        <p className="text-[15px] text-[var(--ink-muted)]">{error}</p>
      </div>
    );
  }

  // 원문을 지운 분석은 재계산이 늘 409 라 단추를 끄고 까닭을 단추 옆에 둠(단추 없는 리뷰어 화면은 안 보임)
  const purged = !!data?.sources_purged && !readOnly;
  const note = purged ? "원문을 삭제하여 이 분석에서는 재계산할 수 없습니다." : error;
  const noteCls = `text-[13px] ${purged ? "text-[var(--ink-muted)]" : "text-red-600"} break-all`;
  const errorLine = note && <p className={`mt-2 ${noteCls}`}>{note}</p>;

  if (data?.skipped) {
    return (
      <p className="text-[15px] text-[var(--ink-muted)] italic">
        {data.skipped_reason ?? "행정직은 직군 적합도 산출 대상이 아닙니다."}
      </p>
    );
  }

  if (scoreOnly && (!data || data.items.length === 0)) {
    return <p className="text-[15px] text-[var(--ink-muted)]">채점만 분석은 직군 적합도 산출 대상이 아닙니다.</p>;
  }

  if (!data || data.items.length === 0) {
    return (
      <div>
        <div className="flex items-center gap-3">
          <p className="text-[15px] text-[var(--ink-muted)]">
            채점 결과가 없습니다. 자기소개서와 논문 분석이 모두 완료되면 자동으로 산출됩니다.
          </p>
          {!readOnly && <button
            onClick={onRecompute}
            disabled={enqueuing || purged}
            className="h-8 px-2.5 text-[13px] inline-flex items-center gap-1.5 whitespace-nowrap rounded-[2px] border border-[var(--line-strong)] text-[var(--ink-muted)] hover:bg-[var(--bg-2)] transition disabled:opacity-50"
          >
            {enqueuing ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} strokeWidth={1.8} />}
            수동 재계산
          </button>}
        </div>
        {errorLine}
      </div>
    );
  }

  return (
    <>
    <DeptFitList
      items={data.items}
      computedAt={data.computed_at}
      action={
        !readOnly && <span className="inline-flex items-center gap-3" data-print-hide>
          {note && <span role={purged ? undefined : "alert"} className={noteCls}>{note}</span>}
          <button
            onClick={onRecompute}
            disabled={enqueuing || purged}
            className="h-8 px-2.5 text-[13px] inline-flex items-center gap-1.5 whitespace-nowrap rounded-[2px] border border-[var(--line-strong)] text-[var(--ink-muted)] hover:bg-[var(--bg-2)] transition disabled:opacity-50"
            title="강제 재계산"
          >
            {enqueuing ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} strokeWidth={1.8} />}
            재계산
          </button>
        </span>
      }
    />
    {readOnly && errorLine}
    </>
  );
}
