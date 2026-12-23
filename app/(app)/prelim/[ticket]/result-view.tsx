"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Loader2, ShieldAlert } from "lucide-react";
import PageHeader from "@/components/page-header";
import { Bar } from "@/components/page-skeleton";
import {
  ApiError,
  failText,
  isNotFound,
  prelim,
  type PrelimDerived,
  type PrelimResult,
  type PrelimStage,
  type PrelimUploadKind,
  type PrelimVerdicts,
} from "@/lib/api";
import "../prelim.css";
import { isPaused, useAttachUpload } from "../attach-upload";
import { formatStamp } from "@/lib/format-date";
import { DOT, STAGES, ScrollJump } from "./parts";
import SummaryTab from "./tab-summary";
import EssayTab from "./tab-essay";
import AttachTab, { AttachResume } from "./tab-attach";
import PrefTab from "./tab-preference";
import InternalTab from "./tab-internal";
import ExternalTab from "./tab-external";
import FinalTab from "./tab-final";
import NotUploaded, { notUploadedKind } from "./not-uploaded";
import PersonView from "./person-view";
import { CRITERIA_TABS, CriteriaLink } from "../guide/criteria";
import { tabOf, type TabKey } from "./tab-key";

export type { TabKey };

const LOAD_FAIL = "검토 결과를 불러오지 못하였습니다. 잠시 후 새로고침해 주십시오.";

const TABS: [Exclude<TabKey, "person">, string][] = [
  ["summary", "요약"],
  ["essay", "자기소개서 위배"],
  ["attach", "첨부 실적 내 위배"],
  ["pref", "가산점 증빙 검토"],
  ["inx", "제척(내부)"],
  ["exx", "제척(외부)"],
  ["final", "블라인드 최종 결과"],
];
const BADGE_CLS: Record<string, string> = {
  essay: "navy",
  attach: "navy",
  pref: "navy",
  inx: "red",
  exx: "red",
  final: "red",
};
// 탭 숫자의 단위(derive.py tab_counts): 가산점은 대상자, 블라인드 최종은 감점 대상자 수
const BADGE_UNIT: Record<string, string> = { pref: "명", final: "명" };
const FILE_LABELS: [string, string][] = [
  ["apply_xlsx", "자기소개서"],
  ["attach", "첨부 실적"],
  ["raw_xlsm", "지원정보"],
  ["reference", "제척 기준 정보"],
];

export interface Ctx {
  ticket: string;
  data: PrelimResult;
  derived: PrelimDerived;
  verdicts: PrelimVerdicts;
  uploads: PrelimResult["uploads"];
  stage: PrelimStage;
  focusNo: string | null;
  busy: string | null;
  go: (tab: TabKey, opts?: { focus?: string; person?: string }) => void;
  setStage: (s: PrelimStage) => void;
  judge: (
    kind: keyof PrelimVerdicts,
    itemId: string,
    value: string | null,
    reason?: string | null,
  ) => Promise<boolean>;
  upload: (kind: PrelimUploadKind, file: File) => void;
  exportUrl: (key: string) => string;
}

export default function ResultView({ ticket }: { ticket: string }) {
  const sp = useSearchParams();
  const tab = tabOf(sp.get("tab"));
  const person = sp.get("person");
  const focusNo = sp.get("focus");
  const stage = (STAGES as readonly string[]).includes(sp.get("stage") ?? "")
    ? (sp.get("stage") as PrelimStage)
    : "서류";

  const [data, setData] = useState<PrelimResult | null>(null);
  const [derived, setDerived] = useState<PrelimDerived | null>(null);
  const [verdicts, setVerdicts] = useState<PrelimVerdicts | null>(null);
  // 판정 저장 때 화면이 보고 있던 값(prev)을 같이 보냄. 저장이 차례로 가므로 응답 받은 값을 바로 담아 둠
  const seenVerdicts = useRef<PrelimVerdicts | null>(null);
  const [uploads, setUploads] = useState<PrelimResult["uploads"]>({});
  const [error, setError] = useState<unknown>(null);
  const up = useAttachUpload(ticket);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const paneRef = useRef<HTMLDivElement>(null);
  // 판정·업로드 저장은 한 줄로 차례대로 보내고, 그사이 끝난 조회 결과는 버림
  const writeChain = useRef<Promise<void>>(Promise.resolve());
  const writeSeq = useRef(0);
  const writesPending = useRef(0);
  const shown = useRef(false);

  const load = useCallback(async () => {
    const seq = writeSeq.current;
    try {
      const r = await prelim.result(ticket);
      if (writesPending.current > 0 || writeSeq.current !== seq) return;
      setData(r);
      setDerived(r.derived);
      seenVerdicts.current = r.verdicts;
      setVerdicts(r.verdicts);
      setUploads(r.uploads ?? {});
      setError(null);
      shown.current = true;
      setNotice((n) => (n === LOAD_FAIL ? null : n));
    } catch (e) {
      if (writesPending.current > 0 || writeSeq.current !== seq) return;
      // 이미 보이는 결과는 두고 일시 오류만 위 띠로 알림(저장 실패 안내는 덮지 않음). 없어진 검토(404·410) 등은 안내 화면으로
      if (shown.current && (!(e instanceof ApiError) || e.status >= 500 || e.status === 429)) setNotice((n) => n ?? LOAD_FAIL);
      else setError(e);
    }
  }, [ticket]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 첫 조회
    void load();
  }, [load]);

  // 엑셀 검토·업데이트 중에는 3초, 첨부 검사 중에는 5초마다 다시 읽음
  const reviewing = data?.run_status === "running";
  const updating = data?.files_used?.update_status === "running";
  const scanning =
    data && ["uploading", "queued", "scanning"].includes(data.attach_status);
  useEffect(() => {
    if (!reviewing && !updating && !scanning) return;
    const t = setInterval(() => void load(), reviewing || updating ? 3000 : 5000);
    return () => clearInterval(t);
  }, [reviewing, updating, scanning, load]);

  const setQuery = useCallback(
    (next: Record<string, string | null>, scrollTop: boolean) => {
      const q = new URLSearchParams(window.location.search);
      for (const [k, v] of Object.entries(next)) {
        if (v === null || v === "") q.delete(k);
        else q.set(k, v);
      }
      const qs = q.toString();
      window.history.pushState(
        null,
        "",
        qs ? `?${qs}` : window.location.pathname,
      );
      if (scrollTop) window.scrollTo(0, 0);
    },
    [],
  );

  const go = useCallback<Ctx["go"]>(
    (t, opts) => {
      setQuery(
        {
          tab: t === "summary" ? null : t,
          person: opts?.person ?? null,
          focus: opts?.focus ?? null,
        },
        !opts?.focus,
      );
    },
    [setQuery],
  );

  // 이동해 온 지원자 줄로 한 번만 스크롤. 판정 저장으로 derived 가 바뀔 때마다 다시 끌어오지 않게 함
  const scrolledTo = useRef<string | null>(null);
  useEffect(() => {
    if (!focusNo) {
      scrolledTo.current = null;
      return;
    }
    const key = `${tab}:${focusNo}`;
    if (!derived || scrolledTo.current === key) return;
    const el = paneRef.current?.querySelector(
      `[data-no="${CSS.escape(focusNo)}"]`,
    );
    if (!el) return;
    scrolledTo.current = key;
    setTimeout(() => el.scrollIntoView({ block: "center" }), 0);
  }, [focusNo, tab, derived]);

  const enqueueWrite = useCallback((busyKey: string, run: () => Promise<void>) => {
    writeSeq.current += 1;
    writesPending.current += 1;
    const job = writeChain.current.then(async () => {
      setBusy(busyKey);
      try {
        await run();
        setNotice(null);
        return true;
      } catch (e) {
        const failed = `${busyKey === "update" ? "제척 기준 정보 반영" : "저장"}에 실패하였습니다.`;
        setNotice(
          e instanceof Error && e.name === "TimeoutError"
            ? `응답이 지연되어 ${failed} 새로고침한 후 다시 시도해 주십시오.`
            : failText(e, failed),
        );
        return false;
      } finally {
        // 저장 중에 출발한 조회도 옛 판정을 읽었을 수 있으니 끝날 때 한 번 더 올림
        writeSeq.current += 1;
        writesPending.current -= 1;
        setBusy(null);
      }
    });
    writeChain.current = job.then(() => undefined);
    // 다른 담당자가 먼저 바꿨거나 삭제 항목으로 보낸 검토면 지금 상태를 다시 읽어 보여 줌
    void job.then((ok) => {
      if (!ok) void load();
    });
    return job;
  }, [load]);

  const judge = useCallback<Ctx["judge"]>(
    (kind, itemId, value, reason) =>
      enqueueWrite(`${kind}:${itemId}`, async () => {
        const key = kind === "out" && itemId.startsWith("o:") ? itemId.slice(2) : itemId;
        const r = await prelim.verdict.put(ticket, {
          kind,
          item_id: itemId,
          value,
          reason,
          prev: seenVerdicts.current?.[kind]?.[key]?.value ?? null,
        });
        seenVerdicts.current = r.verdicts;
        setVerdicts(r.verdicts);
        setDerived(r.derived);
      }),
    [ticket, enqueueWrite],
  );

  const upload = useCallback<Ctx["upload"]>(
    (kind, file) =>
      enqueueWrite(`up:${kind}`, async () => {
        const r = await prelim.upload.put(ticket, kind, file);
        setUploads(r.uploads);
        setDerived(r.derived);
      }),
    [ticket, enqueueWrite],
  );

  // 지금 제척 기준 정보로 다시 반영함. 서버가 뒤에서 돌리고 끝날 때까지 위에서 다시 읽음. 판정은 그대로 둠
  const update = useCallback(
    () =>
      enqueueWrite("update", async () => {
        const r = await prelim.update(ticket);
        setData(r);
        setDerived(r.derived);
        seenVerdicts.current = r.verdicts;
        setVerdicts(r.verdicts);
        setUploads(r.uploads ?? {});
      }),
    [ticket, enqueueWrite],
  );

  const exportUrl = useCallback(
    (key: string) =>
      prelim.exportKeyUrl(
        ticket,
        key,
        key.startsWith("exx-com") ? stage : undefined,
      ),
    [ticket, stage],
  );

  // 신규 검토 생성에서 지원자 분석도 함께 만들었으면 그 분석 번호가 주소에 옴(PRELIM-003)
  const job = sp.get("job");
  const criteriaLink = <CriteriaLink tab={CRITERIA_TABS.find((k) => k === tab)} ticket={ticket} />;
  const head = (description?: ReactNode, aside?: ReactNode, criteria?: ReactNode) => (
    <>
      <PageHeader
        back={{ href: "/prelim", label: "검토 현황" }}
        eyebrow="사전스크리닝 검토"
        icon={ShieldAlert}
        title="사전스크리닝 검토 결과"
        titleExtra={criteria}
        description={description}
        wideDescription
        aside={aside}
      />
      {job && (
        <div className="prelim mt-6">
          <div className="refbox">
            <span>지원자 분석도 만들었습니다.</span>
            <Link className="btn link" href={`/jobs/${encodeURIComponent(job)}`}>
              분석 결과 보기
            </Link>
          </div>
        </div>
      )}
    </>
  );

  if (error) {
    // 삭제 항목에 있는 검토는 410 과 한글 안내(detail)로 옴. 원문 대신 안내와 삭제 항목 링크를 보여 줌
    const gone = error instanceof ApiError && error.status === 410 ? error.reason : null;
    if (!gone && isNotFound(error)) {
      return (
        <div className="px-6 lg:px-10 py-9 max-w-[1480px] mx-auto fade-up">
          {head()}
          <div className="mt-10 panel text-center py-16">
            <h2 className="text-[22px] font-bold mb-2">검토를 찾을 수 없습니다.</h2>
            <p className="text-[14px] text-[var(--ink-muted)] mb-6">주소가 변경되었거나 존재하지 않는 검토입니다.</p>
            <Link href="/prelim" className="btn-primary inline-block">
              검토 현황으로 이동
            </Link>
          </div>
        </div>
      );
    }
    return (
      <div className="px-6 lg:px-10 py-9 max-w-[1480px] mx-auto fade-up">
        {head()}
        <div className="prelim result">
          <div className="empty" role="alert">
            {gone ? (
              <>
                {gone}{" "}
                <Link href="/prelim/trash" className="underline underline-offset-4">
                  삭제 항목으로 이동
                </Link>
              </>
            ) : LOAD_FAIL}
          </div>
        </div>
      </div>
    );
  }
  const paused = isPaused(data?.attach_status, up);
  const upLine =
    paused && data ? (
      <>
        {up?.error && <div style={{ color: "var(--red-text)" }}>{up.error}</div>}
        <AttachResume ticket={ticket} data={data} />
      </>
    ) : up ? (
      `첨부 실적 zip 파일을 업로드하고 있습니다(${Math.round(up.ratio * 100)}%). 업로드가 끝날 때까지 이 창을 닫거나 새로고침하지 마십시오.`
    ) : null;
  if (data && (data.run_status === "running" || data.run_status === "failed")) {
    const failedRun = data.run_status === "failed";
    const line = data.attach_status === "uploading" ? upLine : null;
    return (
      <div className="px-6 lg:px-10 py-9 max-w-[1480px] mx-auto fade-up">
        {head(
          <>
            저장명 <b className="font-semibold text-[var(--ink)]">{data.label || "-"}</b>
          </>,
        )}
        <div className="prelim result mt-8 grid gap-4">
          {failedRun ? (
            <div className="empty" role="alert">
              사전스크리닝 실행에 실패하였습니다.{data.run_error ? ` ${data.run_error}` : ""}
            </div>
          ) : (
            <div className="empty flex items-center justify-center gap-2" role="status" aria-live="polite">
              <Loader2 size={16} className="animate-spin" aria-hidden="true" />
              검토 중입니다. 이 창을 닫거나 새로고침해도 검토는 계속됩니다.
            </div>
          )}
          {!failedRun && line && (
            <div className="rulebox" role="status" aria-live="polite">
              {line}
            </div>
          )}
        </div>
      </div>
    );
  }
  if (!data || !derived || !verdicts) {
    return (
      <div className="px-6 lg:px-10 py-9 max-w-[1480px] mx-auto fade-up">
        {head(
          <>
            <Bar className="h-5 w-[min(520px,80%)] mt-1.5" />
            <Bar className="h-5 w-[min(320px,60%)] mt-1.5" />
          </>,
          undefined,
          criteriaLink,
        )}
        <div className="prelim result mt-8" role="status" aria-live="polite">
          <span className="sr-only">검토 결과를 불러오는 중입니다</span>
          <div className="tabs" aria-hidden="true">
            {TABS.map(([k, label], i) => (
              <button key={k} type="button" role="tab" disabled tabIndex={-1} aria-selected={i === 0}>
                {label}
              </button>
            ))}
          </div>
          <div className="grid gap-4" aria-hidden="true">
            <Bar className="h-5 w-40" />
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="flex items-center gap-6 py-3 border-b border-[var(--line)]">
                <Bar className="h-4 w-32" />
                <Bar className="h-4 flex-1 max-w-[460px]" />
                <Bar className="h-4 w-16 ml-auto" />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const counts = derived.summary_fixed.tab_counts as Record<string, number>;
  const tabs = derived.final ? TABS : TABS.filter(([k]) => k !== "final");
  const missing = notUploadedKind(data, tab);
  const files = FILE_LABELS.filter(([k]) =>
    k === "attach" ? data.attach_status !== "none" : !!data.files_used?.[k],
  ).map(([, label]) => label);
  const ctx: Ctx = {
    ticket,
    data,
    derived,
    verdicts,
    uploads,
    stage,
    focusNo,
    busy,
    go,
    judge,
    upload,
    exportUrl,
    setStage: (s) =>
      setQuery({ stage: s === "서류" ? null : s, focus: null }, false),
  };

  const meta = (
    <>
      {/* 칸마다 왼쪽 구분선, 줄이 바뀐 칸의 구분선은 밖으로 밀어 잘라 줄 끝·줄 앞에 선이 혼자 남지 않게 함 */}
      <span className="block overflow-hidden">
        <span className="flex flex-wrap -ml-[25px] [&>span]:ml-3 [&>span]:pl-3 [&>span]:border-l [&>span]:border-[var(--line)]">
          <span>
            저장명 <b className="font-semibold text-[var(--ink)]">{data.label || "-"}</b>
          </span>
          <span>
            검토 공고명 <b className="font-semibold text-[var(--ink)]">{data.notice || "-"}</b>
          </span>
          <span className="whitespace-nowrap">
            평가기준일 <b className="font-semibold text-[var(--ink)] tabular-nums">{derived.end ? formatStamp(derived.end) : "-"}</b>
          </span>
          {typeof data.files_used?.ref_applied_at === "string" && (
            <span className="whitespace-nowrap">
              제척 기준 정보 반영{" "}
              <b className="font-semibold text-[var(--ink)] tabular-nums">
                {formatStamp(data.files_used.ref_applied_at)}
              </b>
            </span>
          )}
        </span>
      </span>
      {data.files_used?.update_status === "failed" && data.files_used.update_error && (
        <b className="block font-semibold text-[var(--bad)]">{data.files_used.update_error}</b>
      )}
      {data.files_used?.ref_recount === false && (
        <b className="block text-pretty font-semibold text-[var(--bad)]">
          예전 방식으로 만든 검토여서 제척 기준 정보 반영으로는 섭외 심사위원 목록과 기관 계열만 바뀌었습니다. 제척 대상을 다시 찾으려면 같은 파일로 새로 검토해 주십시오.
        </b>
      )}
      <span className="block">
        검토 파일{" "}
        <b className="font-semibold text-[var(--ink)]">
          {files.length ? files.join(DOT) : "자기소개서"}
        </b>
      </span>
      {derived.old_rules && (
        <b className="block text-pretty font-semibold text-[var(--bad)]">
          이전 판정 규칙으로 만든 검토 결과입니다. 제척 기준 정보 반영으로는 바뀌지 않으므로 지금 규칙으로 보려면 같은 파일로 새로 검토해 주십시오.
        </b>
      )}
    </>
  );
  const actions = (
    <div className="res-actions flex items-center gap-2">
      {!data.view?.legacy && (
        <button
          className="btn-ghost"
          type="button"
          title={"현재 제척 기준 정보로 다시 반영합니다.\n판정은 변경하지 않습니다."}
          onClick={() => void update()}
          disabled={busy === "update" || updating}
        >
          제척 기준 정보 반영
        </button>
      )}
      {!scanning && (
        <a className="btn-ghost" href={prelim.exportAllUrl(ticket, stage)} download>
          전체 엑셀 다운로드
        </a>
      )}
    </div>
  );

  // 첨부 zip 만 진행 중으로 두고 엑셀 결과 탭은 먼저 보여 줌(기관검토 2)
  // 멈춘 업로드는 첨부 탭이 이어 올리기를 직접 보여 줌
  const attachLine: ReactNode =
    data.attach_status === "uploading"
      ? upLine
      : (up?.error ??
        (!scanning
          ? null
          : `첨부 실적을 검사하고 있습니다${data.attach_total ? `(${data.attach_done ?? 0} / ${data.attach_total}개)` : ""}. 검사가 끝나면 첨부 실적 내 위배, 요약, 블라인드 최종 결과의 숫자가 바뀝니다.`));

  return (
    <div className="px-6 lg:px-10 py-9 max-w-[1480px] mx-auto fade-up">
      {head(meta, actions, criteriaLink)}
      <div className="prelim result mt-8">
        <div className="tabs" role="tablist">
          {tabs.map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k || (tab === "person" && k === "summary")}
              onClick={() => go(k)}
            >
              {label}
              {counts[k] != null && (
                <span className={counts[k] ? `badge ${BADGE_CLS[k]}` : "badge"} title={`${counts[k]}${BADGE_UNIT[k] ?? "건"}`}>
                  {counts[k]}
                </span>
              )}
            </button>
          ))}
        </div>

        {attachLine && ((tab !== "attach" && tab !== "pref") || (up?.error && !paused)) && (
          <div
            className="rulebox"
            role="status"
            aria-live="polite"
            style={up?.error && !paused ? { borderLeftColor: "var(--red)", color: "var(--red-text)" } : undefined}
          >
            {attachLine}
          </div>
        )}

        {notice && (
          <div
            className="rulebox"
            role="alert"
            style={{ borderLeftColor: "var(--red)", color: "var(--red-text)" }}
          >
            {notice}
          </div>
        )}
        <div ref={paneRef} style={{ display: "grid", gap: 24 }}>
          {(tab === "summary" || (tab === "final" && !derived.final)) && <SummaryTab ctx={ctx} />}
          {missing ? (
            <NotUploaded kind={missing} />
          ) : (
            <>
              {tab === "essay" && <EssayTab ctx={ctx} />}
              {tab === "attach" && <AttachTab ctx={ctx} />}
              {tab === "pref" && <PrefTab ctx={ctx} />}
              {tab === "inx" && <InternalTab ctx={ctx} />}
              {tab === "exx" && <ExternalTab ctx={ctx} />}
              {tab === "final" && derived.final && <FinalTab ctx={ctx} final={derived.final} />}
            </>
          )}
          {tab === "person" && <PersonView ctx={ctx} no={person ?? ""} />}
        </div>
        <ScrollJump />
      </div>
    </div>
  );
}
