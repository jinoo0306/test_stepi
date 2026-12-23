"use client";

import { useCallback, useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { apiFetch } from "@/lib/api";
import PageHeader from "@/components/page-header";
import { SkeletonTable } from "@/components/page-skeleton";
import { formatShortDateTime } from "@/lib/format-date";

type Alert = {
  id: number;
  kind: string;
  target: string;
  rule: string;
  count: number;
  first_at: string;
  last_at: string;
  ack_account: string | null;
  ack_at: string | null;
};

const KIND: Record<string, string> = { login_fail: "로그인 반복 실패", access_denied: "권한 거절 반복", bulk_export: "대량 출력" };
const WHO: Record<string, string> = { account: "계정", login_id: "입력 아이디", addr: "접속 주소" };

const time = (iso: string) => <span className="whitespace-nowrap">{formatShortDateTime(new Date(iso))}</span>;

const target = (t: string) => {
  const i = t.indexOf(":");
  return `${WHO[t.slice(0, i)] ?? t.slice(0, i)} ${t.slice(i + 1)}`;
};

const rule = (r: string) => {
  const [n, sec] = r.split("/").map(Number);
  return `${sec % 60 ? `${sec}초` : `${sec / 60}분`} ${n}번`;
};

/** 이상 행위 경보 목록과 확인(ALERT-001). 확인은 활동 로그에 남음 */
export default function AlertsPage() {
  const [list, setList] = useState<Alert[] | null>(null);
  const [unackedOnly, setUnackedOnly] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await apiFetch(`/alerts?unacked=${unackedOnly}`).catch(() => null);
    setErr(null);
    if (r?.ok) return setList(((await r.json()) as { items: Alert[] }).items);
    const d = r && (await r.json().catch(() => ({}))).detail;
    setErr(typeof d === "string" ? d : r ? "목록을 불러오지 못하였습니다." : "서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주십시오.");
  }, [unackedOnly]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 첫 조회와 거르기 바꿈
    load();
  }, [load]);

  const ack = async (id: number) => {
    setBusy(true);
    setErr(null);
    try {
      const r = await apiFetch(`/alerts/${id}/ack`, { method: "POST" });
      if (!r.ok) {
        const d = (await r.json().catch(() => ({}))).detail;
        setErr(typeof d === "string" ? d : "요청을 처리하지 못하였습니다.");
        return;
      }
      await load();
      // 메뉴의 건수를 바로 고침
      window.dispatchEvent(new Event("stepi-alerts"));
    } catch {
      setErr("서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주십시오.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="px-6 lg:px-10 py-9 max-w-[1100px] mx-auto">
      <PageHeader
        eyebrow="환경 설정"
        icon={BellRing}
        title="이상 행위 경보"
        description="로그인 반복 실패, 권한 거절 반복, 대량 출력이 기준 횟수를 넘으면 경보가 만들어집니다. 확인하면 확인한 계정과 시각이 남습니다."
      />

      <label className="mt-8 inline-flex items-center gap-2 text-[14px] text-[var(--ink-muted)]">
        <input type="checkbox" className="accent-[var(--primary)]" checked={unackedOnly} onChange={(e) => setUnackedOnly(e.target.checked)} />
        확인 안 된 것만
      </label>

      {err && <p className="mt-6 text-[14px] text-[var(--bad)]">{err}</p>}

      <section className="mt-4">
        {list === null ? (
          !err && <SkeletonTable rows={3} />
        ) : list.length === 0 ? (
          <p className="panel text-[14px] text-[var(--ink-muted)]">경보가 없습니다.</p>
        ) : (
          <div className="bg-[var(--paper)] border border-[var(--line-strong)] rounded-xl overflow-hidden">
            <div className="grid grid-cols-12 gap-4 px-4 py-3 bg-[var(--bg-2)] border-b border-[var(--line-strong)] text-[13.5px] font-semibold tracking-wide text-[var(--ink-muted)]">
              <div className="col-span-2">종류</div>
              <div className="col-span-3">대상</div>
              <div className="col-span-1">기준</div>
              <div className="col-span-1 text-right">건수</div>
              <div className="col-span-3">처음 · 마지막</div>
              <div className="col-span-2 text-right">확인</div>
            </div>
            {list.map((a) => (
              <div key={a.id} className="grid grid-cols-12 items-center gap-4 px-4 py-3.5 border-b border-[var(--line)] last:border-b-0">
                <div className="col-span-2 text-[15px] font-medium text-[var(--ink)]">{KIND[a.kind] ?? a.kind}</div>
                <div className="col-span-3 text-[14px] text-[var(--ink)] truncate" title={a.target}>{target(a.target)}</div>
                <div className="col-span-1 text-[13.5px] text-[var(--ink-muted)] whitespace-nowrap">{rule(a.rule)}</div>
                <div className="col-span-1 text-[15px] tabular-nums text-right text-[var(--ink)]">{a.count}</div>
                <div className="col-span-3 text-[13.5px] tabular-nums text-[var(--ink-muted)]">
                  {time(a.first_at)} ·&nbsp;{time(a.last_at)}
                </div>
                <div className="col-span-2 flex justify-end">
                  {a.ack_at ? (
                    <span className="text-[13px] text-[var(--ink-muted)] text-right">
                      확인함 {a.ack_account} {time(a.ack_at)}
                    </span>
                  ) : (
                    <button className="btn-ghost" disabled={busy} onClick={() => ack(a.id)}>
                      확인
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
