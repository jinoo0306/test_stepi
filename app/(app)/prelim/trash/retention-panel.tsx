"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw, Trash2 } from "lucide-react";
import {
  failReason,
  failText,
  prelimRetention,
  type PrelimRetentionError,
  type PrelimRetentionPreview,
  type PrelimRetentionRun,
} from "@/lib/api";
import { useFocusTrap } from "@/lib/use-focus-trap";
import { formatStamp } from "@/lib/format-date";
import { Bar, Skeleton, SkeletonCells } from "@/components/page-skeleton";

type Msg = { ok: boolean; text: string } | null;

/** 영구 삭제 확인 창. 엑셀 업로드 미리보기 창과 같은 모양, 배경을 눌러도 닫지 않음 */
function ConfirmDelete({ count, onCancel, onConfirm }: { count: number; onCancel: () => void; onConfirm: () => void }) {
  const boxRef = useRef<HTMLDivElement>(null);
  useFocusTrap(boxRef);
  useEffect(() => {
    // 엑셀 업로드 미리보기 창처럼 뒤 화면 스크롤을 잠그고, 스크롤바 폭만큼 채워 화면이 밀리지 않게 함
    const body = document.body.style;
    const prev = { overflow: body.overflow, paddingRight: body.paddingRight };
    const width = document.body.getBoundingClientRect().width;
    body.overflow = "hidden";
    const gap = document.body.getBoundingClientRect().width - width;
    if (gap > 0) body.paddingRight = `${gap}px`;
    return () => {
      Object.assign(body, prev);
    };
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(27,26,64,0.32)] p-4">
      <div
        ref={boxRef}
        tabIndex={-1}
        className="imp-box"
        style={{ width: "min(480px, 100%)" }}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="rt-confirm-title"
        aria-describedby="rt-confirm-desc"
      >
        <header className="imp-head">
          <h2 id="rt-confirm-title">외부위원 회차 정리</h2>
        </header>
        <div className="imp-body">
          <p id="rt-confirm-desc" className="m-0">
            <b>{count}건</b>을 영구 삭제합니다. 삭제한 회차는 복구할 수 없습니다.
            <br />
            계속하시겠습니까?
          </p>
        </div>
        <footer className="imp-foot">
          <div className="flex justify-end gap-3">
            <button type="button" className="btn sm quiet" onClick={onCancel}>
              취소
            </button>
            <button type="button" className="btn sm primary" onClick={onConfirm}>
              영구 삭제
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}

export default function RetentionPanel() {
  const [preview, setPreview] = useState<PrelimRetentionPreview | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [history, setHistory] = useState<PrelimRetentionRun[] | null>(null);
  const [historyFailed, setHistoryFailed] = useState(false);
  const [asking, setAsking] = useState(false);
  const [running, setRunning] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const msgRef = useRef<HTMLParagraphElement>(null);

  const loadPreview = useCallback(async () => {
    setLoading(true);
    try {
      setPreview(await prelimRetention.preview());
      setPreviewFailed(false);
    } catch {
      setPreview(null);
      setPreviewFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadHistory = useCallback(async () => {
    try {
      setHistory((await prelimRetention.history()).items);
      setHistoryFailed(false);
    } catch {
      setHistoryFailed(true);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 첫 조회
    void loadPreview();
    void loadHistory();
  }, [loadPreview, loadHistory]);

  function refresh() {
    setMsg(null);
    void loadPreview();
    void loadHistory();
  }

  async function run() {
    setAsking(false);
    if (!preview || running) return;
    setRunning(true);
    setMsg(null);
    try {
      const r = await prelimRetention.run({ token: preview.token, base_date: preview.base_date, count: preview.count });
      setMsg({ ok: true, text: `${r.deleted_count}건을 삭제하였습니다.` });
    } catch (e) {
      const err = e as PrelimRetentionError;
      setMsg({
        ok: false,
        text:
          err.status === undefined
            ? "응답을 받지 못하였습니다. 삭제 여부를 아래 실행 이력과 대상 목록에서 확인해 주십시오."
            : err.status === 409
              ? `${failReason(err)} 대상을 다시 불러왔습니다.`
              : failText(err, "삭제에 실패하였습니다."),
      });
    } finally {
      setRunning(false);
      await Promise.all([loadPreview(), loadHistory()]);
      // 확인 창이 닫힐 때 삭제 버튼이 비활성이라 초점이 빠지므로 결과 문구로 옮김
      msgRef.current?.focus();
    }
  }

  const count = preview?.count ?? 0;
  const canDelete = !!preview && count > 0 && !loading && !running;

  return (
    <div className="prelim mt-6 grid gap-6">
      {previewFailed ? (
        <div className="empty" role="alert">
          대상을 불러오지 못하였습니다. 잠시 후 ‘미리보기 새로고침’을 눌러 주십시오.
        </div>
      ) : !preview ? (
        // 탭 아래는 칸 이름까지 막대로 둠
        <Skeleton label="대상을 불러오는 중입니다" className="grid grid-cols-2 lg:grid-cols-5 gap-px bg-[var(--line)] border border-[var(--line)]">
          {[0, 1, 2, 3, 4].map((k) => (
            <div key={k} className="bg-white px-4 py-3">
              <Bar className="mt-0.5 h-4 w-24" />
              <Bar className="mt-2 h-6 w-20" />
              <Bar className="mt-2 h-3.5 w-3/4" />
            </div>
          ))}
        </Skeleton>
      ) : (
        <dl className="grid grid-cols-2 lg:grid-cols-5 gap-px bg-[var(--line)] border border-[var(--line)]">
          {[
            ["기준일", formatStamp(preview.base_date), "시스템 기준 오늘"],
            ["경계일", formatStamp(preview.cutoff), "이 날짜보다 앞선 회차가 대상이며 당일 회차는 유지"],
            ["삭제 대상", `${preview.count}건`, "외부위원 회차"],
            ["유지하는 내부위원 회차", `${preview.excluded_internal}건`, "경계일 전이라도 유지"],
            [
              "확인 필요",
              `${preview.needs_check.unknown_origin + preview.needs_check.missing_date}건`,
              `내부/외부 미지정 ${preview.needs_check.unknown_origin}건, 일자 없음 ${preview.needs_check.missing_date}건. 자동으로 삭제하지 않습니다.`,
            ],
          ].map(([k, v, sub]) => (
            <div key={k} className="bg-white px-4 py-3">
              <dt className="text-[13.5px] text-[var(--muted)]">{k}</dt>
              <dd className="mt-1 text-[19px] font-semibold tabular-nums">{v}</dd>
              <dd className="mt-1 text-[13px] leading-[1.45] text-[var(--muted)]">{sub}</dd>
            </div>
          ))}
        </dl>
      )}

      {!preview && !previewFailed ? (
        <div className="flex gap-3">
          <Bar className="h-9 w-40" />
          <Bar className="h-9 w-28" />
        </div>
      ) : (
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn sm quiet" onClick={refresh} disabled={loading || running}>
          <RefreshCw size={16} aria-hidden="true" className={loading ? "animate-spin" : undefined} />
          미리보기 새로고침
        </button>
        <button
          type="button"
          className="btn sm primary"
          onClick={() => setAsking(true)}
          disabled={!canDelete}
        >
          <Trash2 size={16} aria-hidden="true" />
          {running ? "삭제 중" : preview ? `대상 ${count}건 삭제` : "대상 삭제"}
        </button>
        {loading && preview && (
          <span className="hint" role="status">
            대상을 다시 불러오는 중입니다.
          </span>
        )}
      </div>
      )}

      {asking && preview && <ConfirmDelete count={count} onCancel={() => setAsking(false)} onConfirm={() => void run()} />}

      {msg && (
        <p ref={msgRef} tabIndex={-1} role={msg.ok ? "status" : "alert"} className={msg.ok ? "upload-note" : "ref-error"}>
          {msg.text}
        </p>
      )}

      {!previewFailed && (
        <section className="grid gap-3">
          {preview ? <h2>삭제 대상 회차</h2> : <Bar className="h-6 w-32" />}
          {preview?.items.length === 0 ? (
            <div className="empty">경계일보다 앞선 외부위원 회차가 없어 정리할 대상이 없습니다.</div>
          ) : (
            <table className="dtable" aria-busy={!preview} aria-hidden={!preview || undefined}>
              <thead>
                <tr>
                  {["채용명", "전형", "일자", "성명"].map((h) => (
                    <th key={h}>{preview ? h : <Bar className="h-4 w-12" />}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {!preview ? <SkeletonCells rows={3} cols={4} /> : preview.items.map((r) => (
                  <tr key={r.id}>
                    <td>{r.recruitment ?? ""}</td>
                    <td>{r.stage ?? ""}</td>
                    <td className="mono">{formatStamp(r.held_on)}</td>
                    <td className="nm">{r.name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      <section className="grid gap-3">
        {history || historyFailed ? (
          <h2>
            실행 이력 <span className="hint">최근 20건, 실행 시각·기준일·삭제 건수만 기록합니다.</span>
          </h2>
        ) : (
          <Bar className="h-6 w-32" />
        )}
        {historyFailed ? (
          <div className="empty" role="alert">
            실행 이력을 불러오지 못하였습니다. 잠시 후 ‘미리보기 새로고침’을 눌러 주십시오.
          </div>
        ) : history?.length === 0 ? (
          <div className="empty">실행 이력이 없습니다.</div>
        ) : (
          <table className="dtable" aria-busy={!history} aria-hidden={!history || undefined}>
            <thead>
              <tr>
                {["실행 시각", "기준일", "경계일", "삭제 건수"].map((h) => (
                  <th key={h}>{history ? h : <Bar className="h-4 w-12" />}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {!history ? <SkeletonCells rows={3} cols={4} /> : history.map((h) => (
                <tr key={h.id}>
                  <td className="mono">{formatStamp(h.run_at)}</td>
                  <td className="mono">{formatStamp(h.base_date)}</td>
                  <td className="mono">{formatStamp(h.cutoff)}</td>
                  <td className="tabular-nums">{h.deleted_count}건</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
