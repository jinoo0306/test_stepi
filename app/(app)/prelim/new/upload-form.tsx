"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ArrowRight, CalendarDays, ChevronLeft, ChevronRight, Download } from "lucide-react";
import PageHeader from "@/components/page-header";
import { api, failReason, failText, JOB_MODES, JOB_TRACKS, prelim, type JobMode, type PrelimRefSummary, type PrelimRound, type PrelimUploadKind } from "@/lib/api";
import { formatStamp } from "@/lib/format-date";
import { browseZip, rememberZip, startAttachUpload, type ZipHandle } from "../attach-upload";
import "../prelim.css";
import { acceptsName, EXTRAS, minus2y, uploadExtras } from "./extras";
import { jobChoices, pickRounds } from "./round-pick";

type Slot = "essay" | "attach" | "origin" | PrelimUploadKind;

const TOGGLE_STYLE = { display: "flex", alignItems: "center", gap: 10, fontSize: 17.5, fontWeight: 600 } as const;
const BOX_STYLE = { width: 20, height: 20, accentColor: "var(--navy)" } as const;

const roundKey = (r: PrelimRound) => JSON.stringify([r.recruitment, r.job_group, r.employment]);

const noSub = () => () => {};
const EMPTY_TEXT = "파일을 끌어다 놓거나 클릭하여 선택해 주십시오.";

// 평가기준일 범위는 백엔드와 같게
const EVAL_MIN = "2000-01-01";
const EVAL_MAX = "2099-12-31";

/** 평가기준일 글자를 YYYY-MM-DD 로. 20260930, 2026.9.30, 2026-09-30, 2026/09/30 을 받고 없는 날짜·범위 밖은 null */
function toIsoDate(text: string): string | null {
  const t = text.trim();
  const m = t.match(/^(\d{4})(\d{2})(\d{2})$/) ?? t.match(/^(\d{4})\s*[.\-/]\s*(\d{1,2})\s*[.\-/]\s*(\d{1,2})\s*\.?$/);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  const iso = dt.toISOString().slice(0, 10);
  return iso >= EVAL_MIN && iso <= EVAL_MAX ? iso : null;
}

// 암호를 건 xlsx·xlsm 은 zip 이 아니라 OLE 문서(D0 CF 11 E0)로 저장됨
async function isLockedExcel(f: File): Promise<boolean> {
  if (!/\.xls[xm]$/i.test(f.name)) return false;
  const b = new Uint8Array(await f.slice(0, 4).arrayBuffer());
  return b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0;
}

// zip 끝 목록과 중앙 목록 첫 항목만 봄(잘린 파일·zip 아닌 파일). 그 밖의 손상은 첨부 검사가 알림
async function isBrokenZip(f: File): Promise<boolean> {
  const read = async (at: number, n: number) =>
    at < 0 || n < 0 || at + n > f.size ? null : new DataView(await f.slice(at, at + n).arrayBuffer());
  const tailAt = Math.max(0, f.size - 65557);
  const tail = await read(tailAt, f.size - tailAt);
  let e = -1;
  for (let i = (tail?.byteLength ?? 0) - 22; i >= 0 && e < 0; i--) if (tail!.getUint32(i, true) === 0x06054b50) e = i;
  if (!tail || e < 0) return true;
  // 중앙 목록은 끝 목록 바로 앞에서 그 크기만큼 거슬러 찾음(앞에 다른 내용이 붙은 zip 도 열림)
  let end = tailAt + e;
  let entries = tail.getUint16(e + 10, true);
  let size = tail.getUint32(e + 12, true);
  const loc = await read(end - 20, 20);
  if (loc && loc.getUint32(0, true) === 0x07064b50) {
    // 4GB 가 넘는 zip(ZIP64)은 위치 표시가 가리키는 곳, 없으면 바로 앞의 ZIP64 끝 목록을 씀
    let z: DataView | null = null;
    for (const at of [Number(loc.getBigUint64(8, true)), end - 76]) {
      const v: DataView | null = z ? null : await read(at, 56);
      if (v?.getUint32(0, true) === 0x06064b50) [z, end] = [v, at];
    }
    if (!z) return true;
    entries = Number(z.getBigUint64(32, true));
    size = Number(z.getBigUint64(40, true));
  }
  if (entries === 0) return false;
  const cd = await read(end - size, 4);
  return !cd || cd.getUint32(0, true) !== 0x02014b50;
}

function DropBox({
  accept,
  label,
  file,
  onPick,
  onClick,
  onClear,
  disabled,
}: {
  accept: string;
  label: string;
  file: File | null;
  onPick: (f: File | null) => Promise<boolean>;
  onClick?: (e: React.MouseEvent<HTMLInputElement>) => void;
  onClear: () => void;
  disabled?: boolean;
}) {
  const [over, setOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const cls = ["drop", over && "over", file && "filled"]
    .filter(Boolean)
    .join(" ");
  return (
    <div
      className={cls}
      onDragEnter={() => !disabled && setOver(true)}
      onDragOver={() => !disabled && setOver(true)}
      onDragLeave={() => setOver(false)}
      onDrop={() => setOver(false)}
    >
      <span className="fname">{file ? file.name : EMPTY_TEXT}</span>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        disabled={disabled}
        aria-label={label}
        onClick={onClick}
        onChange={async (e) => {
          const input = e.currentTarget;
          const f = input.files?.[0] ?? null;
          // 끌어다 놓기는 accept 를 거치지 않음
          if (f && !acceptsName(accept, f.name)) {
            window.alert(`${accept.replaceAll(",", " 또는 ")} 파일만 업로드할 수 있습니다.`);
            input.value = "";
            return;
          }
          // 거절한 파일은 입력칸에서도 비워 같은 파일을 다시 골라도 반응하게 함
          if (!(await onPick(f))) input.value = "";
        }}
      />
      <span className="btn tertiary">{file ? "변경" : "파일 선택"}</span>
      {file && !disabled && (
        <button
          type="button"
          className="btn tertiary"
          style={{ pointerEvents: "auto", zIndex: 1 }}
          onClick={() => {
            if (inputRef.current) inputRef.current.value = "";
            onClear();
          }}
        >
          선택 해제
        </button>
      )}
    </div>
  );
}

export default function UploadForm({ fromPrelim }: { fromPrelim: boolean }) {
  const router = useRouter();
  const [files, setFiles] = useState<Record<Slot, File | null>>({
    essay: null,
    attach: null,
    origin: null,
    inx: null,
    work: null,
  });
  const [evalDate, setEvalDate] = useState("");
  const pickerRef = useRef<HTMLInputElement>(null);
  const [saveName, setSaveName] = useState("");
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ref, setRef] = useState<PrelimRefSummary | null>(null);
  const [attachMaxGb, setAttachMaxGb] = useState<number | null>(null);
  // 지도교수와 대조할 섭외 회차(PRELIM-004). 고른 것이 없으면 값을 안 보내 서버가 전원을 봄
  const [rounds, setRounds] = useState<PrelimRound[]>([]);
  const [roundsRead, setRoundsRead] = useState<"loading" | "ok" | "failed">("loading");
  const [roundsOn, setRoundsOn] = useState<string[]>([]);
  const [roundPage, setRoundPage] = useState(0);
  const [roundJob, setRoundJob] = useState("");
  const roundPages = Math.ceil(rounds.length / 5);
  // 고른 zip 을 기억해 두면 새로고침 뒤 다시 고르지 않고 이어 올림(PRELIM-002)
  const zipHandle = useRef<{ file: File; handle: ZipHandle } | null>(null);
  // 같은 파일로 지원자 분석 만들기(PRELIM-003). 시트가 여럿이면 분석 쪽만 시트 이름이 필요함. 검토 현황에서 오면 꺼 둠
  const [withJob, setWithJob] = useState(!fromPrelim);
  // 한 화면 입구(CHG-002). 검토를 끄면 분석만 만듦
  const [withPrelim, setWithPrelim] = useState(true);
  const [track, setTrack] = useState("");
  const [mode, setMode] = useState<JobMode>("full");
  const [sheets, setSheets] = useState<Record<"essay" | "origin", string[]>>({ essay: [], origin: [] });
  const [sheet, setSheet] = useState<Record<"essay" | "origin", string>>({ essay: "", origin: "" });
  // 한쪽만 만들어졌을 때 그 번호와 그때 입력, 그 검토에 이미 올린 연구 목록·인사기록(ups). 다시 실행하면 없는 쪽만 보냄
  const [madeAt, setMadeAt] = useState<{ ticket?: string; jobId?: string; prelimIn?: unknown[]; jobIn?: unknown[]; ups?: Partial<Record<PrelimUploadKind, File>> }>({});
  const [jobError, setJobError] = useState<string | null>(null);

  const loadRounds = useCallback(
    () =>
      prelim.reference.rounds().then(
        (r) => {
          setRounds(r.items);
          setRoundsRead("ok");
        },
        () => setRoundsRead("failed"),
      ),
    [],
  );

  // 내부위원·섭외 심사위원·연구기관은 제척 기준 정보 탭에서 읽는다는 안내용 건수
  useEffect(() => {
    let alive = true;
    prelim.reference
      .summary()
      .then((r) => alive && setRef(r))
      .catch(() => {});
    void loadRounds();
    // 첨부 상한은 서버 설정값(ATTACH_MAX_GB)을 그대로 보여 줌
    prelim.attach
      .status()
      .then((s) => alive && setAttachMaxGb(Math.round(s.max_bytes / 1024 ** 3)))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [loadRounds]);

  // 칸마다 마지막으로 고른 파일. 앞서 고른 파일의 늦은 시트 목록 응답을 거르는 데 씀
  const [picked] = useState(() => new Map<Slot, File | null>());
  const pick = (slot: Slot, label?: string) => async (f: File | null) => {
    picked.set(slot, f);
    if (f && label && (await isLockedExcel(f))) {
      setFiles((prev) => ({ ...prev, [slot]: null }));
      window.alert(
        `${label} 파일에 암호가 설정되어 있어 업로드할 수 없습니다.\n` +
          "엑셀에서 암호를 해제한 뒤(파일 > 정보 > 통합 문서 보호 > 암호 설정) 다시 업로드해 주십시오.",
      );
      return false;
    }
    if (f && slot === "attach" && (await isBrokenZip(f).catch(() => true))) {
      setFiles((prev) => ({ ...prev, [slot]: null }));
      window.alert("zip 파일을 열지 못하였습니다. zip 으로 압축한 파일인지 확인해 주십시오.");
      return false;
    }
    setFiles((prev) => ({ ...prev, [slot]: f }));
    if (slot === "essay" || slot === "origin") {
      // 못 읽는 파일은 고른 채로 두지 않고 서버 까닭을 바로 알림
      let fail: unknown = null;
      const names = f ? await api.listExcelSheets(f).catch((e: unknown) => ((fail = e), [])) : [];
      // 그사이 다른 파일을 골랐으면 늦게 온 결과는 버림
      if (picked.get(slot) !== f) return true;
      if (fail) {
        window.alert(failReason(fail));
        setFiles((prev) => ({ ...prev, [slot]: null }));
        return false;
      }
      setSheets((prev) => ({ ...prev, [slot]: names }));
      setSheet((prev) => ({ ...prev, [slot]: names.length === 1 ? names[0] : "" }));
    }
    return true;
  };
  const jobOn = withJob && !!files.essay;
  // 분석명(request_id) 은 80자라, 분석도 만들 때는 검토 저장명도 같은 80자로 맞춤
  const label = jobOn ? saveName.slice(0, 80) : saveName;
  const roundsKey = [...roundsOn].sort().join("\n");
  const prelimIn = [files.essay, files.origin, files.attach, evalDate, saveName, roundsKey];
  const evalIso = toIsoDate(evalDate);
  // 평가기준일은 인재상 기준일로도 씀. 검토 체크를 껐다 켜도 같은 분석을 다시 씀
  const jobIn = [files.essay, files.origin, saveName, track, mode, sheet.essay, sheet.origin, evalIso];
  const same = (a: unknown[] | undefined, b: unknown[]) => !!a?.every((v, i) => v === b[i]);
  const jobSame = same(madeAt.jobIn, jobIn);
  // 첨부가 있으면 분석 입력을 고쳤을 때 검토도 다시 만듦(새 분석 번호를 실어야 논문 PDF 가 넘어감)
  const made = {
    ticket: same(madeAt.prelimIn, prelimIn) && (!files.attach || jobSame) ? madeAt.ticket : undefined,
    jobId: jobSame ? madeAt.jobId : undefined,
  };
  const failMsg = [error, jobError && `지원자 분석은 만들지 못하였습니다. ${jobError}`].filter(Boolean).join(" ");
  const evalBad = evalDate.trim() !== "" && evalIso === null;
  // 치는 도중에는 빨간 안내를 숨김
  const [evalTyping, setEvalTyping] = useState(false);
  const evalShowBad = evalBad && !evalTyping;
  // 오늘 날짜는 브라우저에서만 읽음(서버와 시간대가 다르면 처음 그린 글자가 어긋남)
  const today = useSyncExternalStore(noSub, () => new Date().toLocaleDateString("sv-SE"), () => null);
  const base = evalIso ?? today;
  // 직군·고용형태를 고른 상태면 평가기준일 앞 회차로 다시 고름. 손으로 고친 체크는 roundJob 을 비워 두므로 그대로 둠
  const repick = (jobKey: string, date: string | null) => {
    if (!jobKey) return;
    const [job, emp] = JSON.parse(jobKey) as [string, string];
    setRoundsOn(pickRounds(rounds, job, emp, date ?? undefined).map(roundKey));
    setRoundPage(0);
  };
  const changeEval = (v: string) => {
    setEvalDate(v);
    const iso = v.trim() ? toIsoDate(v) : today;
    if (iso) repick(roundJob, iso);
  };
  const win = evalBad || !base ? null : minus2y(base);
  // 지원정보를 올렸는데 섭외 회차를 안 고르면 전원과 대조되므로 고르게 함. 회차가 있는지 모를 때(읽는 중·실패)도 막음
  const needRound = withPrelim && !!files.origin && (roundsRead !== "ok" || (rounds.length > 0 && roundsOn.length === 0));
  // 회차 때문에 잠겼으면 앞 실행의 오류보다 먼저 보임
  const roundMsg = !needRound
    ? ""
    : roundsRead === "failed"
      ? "섭외 회차를 불러오지 못하였습니다."
      : roundsRead === "loading"
        ? "섭외 회차를 불러오는 중입니다."
        : "섭외 회차를 하나 이상 선택해 주십시오.";
  const ready = ((withPrelim && !!(files.essay || files.attach || files.origin)) || jobOn) && !(withPrelim && evalBad) && !needRound;

  // 올리는 중 새로고침·창 닫기는 묻고 떠남(서버에 생겨도 화면이 번호를 잃음)
  useEffect(() => {
    if (!running) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [running]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready || running) return;
    setRunning(true);
    setError(null);
    setJobError(null);
    const runPrelim = async (jobId?: string) => {
      const form = new FormData();
      if (files.essay) form.append("apply_xlsx", files.essay);
      if (files.origin) form.append("raw_xlsm", files.origin);
      // zip 은 검토를 만든 뒤 따로 올림. 첨부만 올려도 검토를 만들 수 있게 알림
      if (files.attach) form.append("has_attach", "true");
      if (evalIso) form.append("eval_date", evalIso);
      if (label.trim()) form.append("label", label.trim());
      if (jobId) form.append("job_id", jobId);
      if (roundsOn.length) form.append("rounds", `[${roundsOn.join(",")}]`);
      const res = await prelim.run(form);
      // 엑셀 결과를 먼저 보도록 결과 화면으로 바로 넘어가고, zip 은 뒤에서 계속 올림
      if (files.attach) {
        if (zipHandle.current?.file === files.attach) await rememberZip(res.ticket, zipHandle.current.handle);
        startAttachUpload(res.ticket, files.attach, null);
      }
      return res.ticket;
    };
    // 분석을 먼저 만들고 그 번호를 검토에 실어 첨부 실적의 논문을 넘김(CHG-003). 한쪽 실패가 다른 쪽을 막지 않음
    const [j] = await Promise.allSettled([
      jobOn
        ? (made.jobId ??
          api
            .uploadExcel(files.essay!, {
              request_id: label.trim() || undefined,
              mode,
              job_track: track || undefined,
              info_file: files.origin ?? undefined,
              sheet_name: sheet.essay || undefined,
              info_sheet_name: (files.origin && sheet.origin) || undefined,
              eval_date: evalIso ?? undefined,
            })
            .then((r) => r.job_id))
        : undefined,
    ]);
    const jobId = j.status === "fulfilled" ? j.value : undefined;
    const [p] = await Promise.allSettled([withPrelim ? (made.ticket ?? runPrelim(jobId)) : undefined]);
    const ticket = p.status === "fulfilled" ? p.value : undefined;
    const ups = ticket
      ? await uploadExtras(ticket, files, ticket === made.ticket ? (madeAt.ups ?? {}) : {}, prelim.upload.put)
      : { done: {}, fails: [] };
    const upMsg = ups.fails.map((f) => `${f.label} 파일을 올리지 못하였습니다. ${failReason(f.reason)}`).join(" ");
    if (p.status === "rejected") setError(failText(p.reason, "사전스크리닝 실행에 실패하였습니다."));
    else if (upMsg) setError(upMsg);
    // 둘 다 같은 까닭(연결 끊김 등)이면 앞 안내 하나만 보임
    if (j.status === "rejected" && !(p.status === "rejected" && failReason(p.reason) === failReason(j.reason)))
      setJobError(failText(j.reason, "업로드에 실패하였습니다."));
    if (p.status === "fulfilled" && j.status === "fulfilled" && !upMsg) {
      if (ticket) router.push(`/prelim/${encodeURIComponent(ticket)}${jobId ? `?job=${encodeURIComponent(jobId)}` : ""}`);
      else if (jobId) router.push(`/jobs/${encodeURIComponent(jobId)}`);
      return;
    }
    setMadeAt({ ticket, jobId, prelimIn, jobIn, ups: ups.done });
    setRunning(false);
  }

  return (
    <div className="px-6 lg:px-10 py-9 max-w-[1480px] mx-auto fade-up">
      <PageHeader
        title="신규 분석 생성"
        description={
          !withPrelim
            ? "자기소개서로 지원자 분석을 만듭니다."
            : jobOn
              ? "파일을 한 번 올려 사전스크리닝 검토와 지원자 분석을 함께 만듭니다."
              : "파일을 올려 사전스크리닝 검토를 만듭니다. 자기소개서를 올리고 지원자 분석 만들기를 고르면 지원자 분석도 함께 만듭니다."
        }
        wideDescription
      />
      <div className="prelim mt-8">
        <div className="upload-cols">
          <form className="stack" style={{ gap: 32 }} onSubmit={submit}>
            <section className="stack">
              <div className="sec-head">
                <h2>1. 검토 파일</h2>
                <a className="tpl-all" href="/templates/양식 모음.zip" download="양식 모음.zip" >
                  <Download size={18} aria-hidden="true" />
                  양식 다운로드
                </a>
              </div>

              <div className="file-row">
                <div>
                  <div className="name">
                    자기소개서
                  </div>
                  <div className="hint lim">.xlsx 파일</div>
                </div>
                <DropBox
                  accept=".xlsx"
                  label="자기소개서 xlsx 파일 선택"
                  file={files.essay}
                  onPick={pick("essay", "자기소개서")}
                  onClear={() => void pick("essay")(null)}
                />
              </div>

              <div className="file-row">
                <div>
                  <div className="name">
                    지원정보
                  </div>
                  <div className="hint lim">
                    .xlsx 또는 .xlsm 파일 <b>업로드하지 않으면 제척 검토를 수행하지 않습니다.</b>
                  </div>
                </div>
                <DropBox
                  accept=".xlsx,.xlsm"
                  label="지원정보 파일 선택"
                  file={files.origin}
                  onPick={pick("origin", "지원정보")}
                  onClear={() => void pick("origin")(null)}
                />
              </div>

              <div className="file-row">
                <div>
                  <div className="name">
                    첨부 실적
                  </div>
                  <div className="hint lim">
                    .zip 파일 (pdf·docx·이미지) {attachMaxGb !== null && <b>최대 {attachMaxGb}GB</b>}
                  </div>
                </div>
                <DropBox
                  accept=".zip"
                  label="첨부 실적 zip 파일 선택"
                  file={withPrelim ? files.attach : null}
                  onPick={pick("attach")}
                  onClear={() => void pick("attach")(null)}
                  disabled={!withPrelim}
                  onClick={(e) =>
                    browseZip(e, (file, handle) => {
                      zipHandle.current = { file, handle };
                      void pick("attach")(file);
                    })
                  }
                />
              </div>

              {EXTRAS.map(([kind, label, title]) => (
                <div className="file-row" key={kind}>
                  <div>
                    <div className="name">
                      {title}
                    </div>
                    <div className="hint lim">
                      {label} .xlsx 또는 .csv 파일{" "}
                      {kind === "inx" && withPrelim && win && <b>연구 종료일 기준 <span className="whitespace-nowrap">{formatStamp(win)} (평가기준일 2년 전)</span></b>}
                    </div>
                  </div>
                  <DropBox
                    accept=".xlsx,.csv"
                    label={`${label} 파일 선택`}
                    file={withPrelim ? files[kind] : null}
                    onPick={pick(kind, label)}
                    onClear={() => void pick(kind)(null)}
                    disabled={!withPrelim}
                  />
                </div>
              ))}

              <div className="file-row">
                <div>
                  <div className="name">
                    제척 기준 정보{" "}
                    <span className="tag opt" title="파일을 올리지 않아도 제척 기준 정보 화면에 등록된 자료를 불러옵니다.">
                      자동
                    </span>
                  </div>
                </div>
                <div className="refbox">
                  <span>
                    제척 기준 정보에서 불러옵니다
                    {ref && (
                      <>
                        {/* 줄은 가운뎃점 앞에서만 바뀌게 이름과 수를 묶음 */}
                        {" "}·&nbsp;내부위원&nbsp;<b>{ref.staff.count}명</b> ·&nbsp;섭외&nbsp;심사위원&nbsp;명단&nbsp;<b>{ref.reviewers.count}줄</b> ·&nbsp;연구기관&nbsp;<b>{ref.orgs.count}곳</b>
                      </>
                    )}
                  </span>
                  <Link href="/prelim/reference" className="btn link">
                    제척 기준 정보로 이동
                  </Link>
                </div>
              </div>
            </section>

            <section className="stack">
              <h2>2. 검토 설정</h2>
              <label style={TOGGLE_STYLE}>
                <input type="checkbox" style={BOX_STYLE} checked={withPrelim} onChange={(e) => setWithPrelim(e.target.checked)} />
                사전스크리닝 검토 만들기
              </label>
              <div className="two">
                {withPrelim && (
                <div className="field">
                  <label htmlFor="prelim-evaldate">평가기준일</label>
                  <div className="datebox">
                    <input
                      className="input"
                      id="prelim-evaldate"
                      type="text"
                      inputMode="numeric"
                      placeholder="예: 2026-09-30"
                      value={evalDate}
                      onChange={(e) => changeEval(e.target.value)}
                      onFocus={() => setEvalTyping(true)}
                      onBlur={() => {
                        setEvalTyping(false);
                        if (evalIso) setEvalDate(evalIso);
                      }}
                      aria-invalid={evalShowBad}
                    />
                    <button
                      type="button"
                      className="cal"
                      aria-label="달력"
                      title="달력"
                      onClick={() => {
                        const p = pickerRef.current;
                        if (!p) return;
                        p.value = evalIso ?? "";
                        p.showPicker?.();
                      }}
                    >
                      <CalendarDays size={20} aria-hidden />
                    </button>
                    {/* 달력 버튼이 여는 날짜 선택 창. 칸 자체는 글자 칸이라 지우고 고치기 쉬움 */}
                    <input
                      ref={pickerRef}
                      type="date"
                      min={EVAL_MIN}
                      max={EVAL_MAX}
                      tabIndex={-1}
                      aria-hidden
                      className="picker"
                      onChange={(e) => changeEval(e.target.value)}
                    />
                  </div>
                  <span className="hint" style={evalShowBad ? { color: "var(--red-text)" } : undefined}>
                    {evalShowBad
                      ? "날짜를 2026-09-30 형식으로 입력해 주십시오."
                      : "입력하지 않으면 오늘 날짜를 기준으로 검토합니다."}
                  </span>
                </div>
                )}
                <div className="field">
                  <label htmlFor="prelim-savename">저장명</label>
                  <input
                    className="input"
                    id="prelim-savename"
                    type="text"
                    placeholder="예: 2026년 1차"
                    // 서버 한도: 검토 이름 120자, 분석명(request_id) 80자
                    maxLength={jobOn ? 80 : 120}
                    value={label}
                    onChange={(e) => setSaveName(e.target.value)}
                  />
                  <span className="hint">검토 결과를 구분하는 이름입니다.</span>
                </div>
              </div>
              {withPrelim && rounds.length > 0 && (
                <div className="field">
                  <div className="sec-head">
                    <label>
                      섭외 회차 <span className="hint">{rounds.length}개 중 {roundsOn.length}개 선택</span>
                    </label>
                    <button
                      type="button"
                      className="btn link"
                      style={{ visibility: roundsOn.length ? "visible" : "hidden" }}
                      onClick={() => {
                        setRoundsOn([]);
                        setRoundJob("");
                      }}
                    >
                      선택 해제
                    </button>
                  </div>
                  <select
                    className="input"
                    aria-label="이번 공고 직군·고용형태"
                    value={roundJob}
                    onChange={(e) => {
                      setRoundJob(e.target.value);
                      repick(e.target.value, base);
                    }}
                  >
                    <option value="">이번 공고 직군·고용형태 선택</option>
                    {jobChoices(rounds).map((p) => (
                      <option key={JSON.stringify(p)} value={JSON.stringify(p)}>
                        {p[0] + (p[1] ? `(${p[1]})` : "")}
                      </option>
                    ))}
                  </select>
                  <div role="group" aria-label="섭외 회차" style={{ display: "grid", gap: 8 }}>
                    {rounds.slice(roundPage * 5, roundPage * 5 + 5).map((r) => {
                      const k = roundKey(r);
                      return (
                        <label key={k} style={{ ...TOGGLE_STYLE, fontSize: 15.5, fontWeight: 400, color: "var(--ink)" }}>
                          <input
                            type="checkbox"
                            style={BOX_STYLE}
                            checked={roundsOn.includes(k)}
                            onChange={(e) => {
                              setRoundsOn((prev) => (e.target.checked ? [...prev, k] : prev.filter((x) => x !== k)));
                              setRoundJob("");
                            }}
                          />
                          {[
                            [r.held_on && formatStamp(r.held_on), r.recruitment, r.job_group].filter(Boolean).join(" · ") + (r.employment ? `(${r.employment})` : ""),
                            `외부위원 ${r.count}명`,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </label>
                      );
                    })}
                  </div>
                  {roundPages > 1 && (
                    <span className="vw-nav" style={{ justifyContent: "flex-end" }}>
                      <button className="jbtn" type="button" aria-label="이전 페이지" aria-disabled={roundPage === 0} onClick={() => setRoundPage((n) => Math.max(0, n - 1))}>
                        <ChevronLeft size={16} aria-hidden="true" />
                      </button>
                      {roundPage + 1} / {roundPages}
                      <button className="jbtn" type="button" aria-label="다음 페이지" aria-disabled={roundPage >= roundPages - 1} onClick={() => setRoundPage((n) => Math.min(roundPages - 1, n + 1))}>
                        <ChevronRight size={16} aria-hidden="true" />
                      </button>
                    </span>
                  )}
                  <span className="hint">
                    선택한 섭외 회차의 위원만 검토에 사용합니다. 이번 공고 직군·고용형태를 고르면 관련 회차가 자동으로 선택되며, 직접 선택하거나 변경할 수도 있습니다.
                  </span>
                </div>
              )}
            </section>

            <section className="stack">
              <h2>
                3. 지원자 분석
              </h2>
              <label style={TOGGLE_STYLE}>
                <input
                  type="checkbox"
                  style={BOX_STYLE}
                  checked={jobOn}
                  disabled={!files.essay}
                  onChange={(e) => setWithJob(e.target.checked)}
                />
                같은 파일로 지원자 분석 만들기
              </label>
              <span className="hint" style={{ marginTop: -8 }}>
                {files.essay
                  ? "위 자기소개서·지원정보로 지원자 분석을 함께 만듭니다. 분석명은 저장명과 같습니다."
                  : "지원자 분석에는 자기소개서가 필요합니다."}
                {/* 첨부 zip 은 사전스크리닝 검토와 함께 올라갈 때만 논문이 넘어감 */}
                {files.essay && withPrelim && " 지원자 분석도 만들면 첨부 실적의 논문첨부·학술지 게재 폴더의 PDF를 분석 논문으로 넘깁니다."}
              </span>
              {/* 직군 지정 칸은 처음부터 보이고 지원자 분석을 켜야 고를 수 있음 */}
              <div className="two" style={jobOn ? undefined : { opacity: 0.45 }}>
                <div className="field">
                  <label htmlFor="prelim-track">직군 지정</label>
                  <select className="input" id="prelim-track" disabled={!jobOn} value={track} onChange={(e) => setTrack(e.target.value)}>
                    {JOB_TRACKS.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label id="prelim-mode">분석 수준 선택</label>
                  <div className="stageseg" role="group" aria-labelledby="prelim-mode">
                    {JOB_MODES.map((m) => (
                      <button key={m.v} type="button" disabled={!jobOn} aria-pressed={mode === m.v} onClick={() => setMode(m.v)}>
                        {m.t}
                      </button>
                    ))}
                  </div>
                  <span className="hint">{JOB_MODES.find((m) => m.v === mode)?.d}</span>
                </div>
                {(["essay", "origin"] as const).map(
                  (s) =>
                    jobOn &&
                    files[s] &&
                    sheets[s].length > 1 && (
                      <div className="field" key={s}>
                        <label htmlFor={`prelim-sheet-${s}`}>
                          {s === "essay" ? "분석할 시트" : "지원정보 시트"} ({sheets[s].length}개 감지)
                        </label>
                        <select
                          className="input"
                          id={`prelim-sheet-${s}`}
                          required
                          value={sheet[s]}
                          onChange={(e) => setSheet((prev) => ({ ...prev, [s]: e.target.value }))}
                        >
                          <option value="">시트 선택</option>
                          {sheets[s].map((n) => (
                            <option key={n} value={n}>
                              {n}
                            </option>
                          ))}
                        </select>
                      </div>
                    ),
                )}
              </div>
            </section>

            <div className="run">
              <button
                className="btn primary"
                type="submit"
                disabled={!ready || running}
                style={{ minWidth: 200, justifyContent: "space-between" }}
              >
                {running
                  ? withPrelim ? "검토 중" : "업로드 중"
                  : made.ticket && !made.jobId && jobOn
                    ? "지원자 분석 다시 시도"
                    : made.jobId && !made.ticket && withPrelim
                      ? "사전스크리닝 검토 다시 시도"
                      : withPrelim ? "검토 실행" : "분석 시작"}{" "}
                <ArrowRight size={18} aria-hidden="true" />
              </button>
              <span role={failMsg && !roundMsg ? "alert" : undefined} style={failMsg && !roundMsg ? { color: "var(--red-text)" } : undefined}>
                {roundMsg ||
                  failMsg ||
                  (!withPrelim && !withJob
                    ? "사전스크리닝 검토나 지원자 분석 중 하나 이상을 선택해 주십시오."
                    : ready
                      ? "검토할 파일이 준비되었습니다."
                      : withPrelim
                        ? "자기소개서·지원정보·첨부 실적 중 하나 이상을 업로드하면 검토를 실행할 수 있습니다."
                        : "자기소개서를 업로드하면 분석을 시작할 수 있습니다.")}
              </span>
              {/* 새로고침하면 고른 파일이 지워져 제자리에서 다시 부름 */}
              {needRound && roundsRead === "failed" && (
                <button
                  type="button"
                  className="btn link shrink-0 whitespace-nowrap"
                  onClick={() => {
                    setRoundsRead("loading");
                    void loadRounds();
                  }}
                >
                  다시 시도
                </button>
              )}
            </div>
            {(made.ticket || made.jobId) && (
              <div className="refbox">
                <span>
                  {made.ticket ? "검토는 만들었습니다." : "지원자 분석은 만들었습니다."}
                  {made.ticket && !made.jobId && files.attach && jobOn && " 첨부 실적의 논문 PDF는 다시 만드는 지원자 분석으로 넘기지 않습니다."}
                </span>
                <Link
                  className="btn link"
                  href={made.ticket ? `/prelim/${encodeURIComponent(made.ticket)}` : `/jobs/${encodeURIComponent(made.jobId!)}`}
                >
                  {made.ticket ? "검토 결과 보기" : "분석 결과 보기"}
                </Link>
              </div>
            )}
          </form>

          <aside className="info">
            <h2>이 검토에서 확인하는 항목</h2>
            <div>
              <b>자기소개서 위배</b>
              <p>자기소개서 항목별로 블라인드 기준을 벗어난 표현이 있는지 확인합니다.</p>
            </div>
            <div>
              <b>첨부 실적 내 위배</b>
              <p>제출한 실적 파일의 본문·파일명에 지원자 성명이 남아 있는지 확인합니다.</p>
            </div>
            <div>
              <b>가산점 증빙 검토</b>
              <p>지원정보에서 가점 대상자를 표시하고, 첨부 실적의 가점 증빙 파일을 확인해 가점 부여 여부를 판정합니다.</p>
            </div>
            <div>
              <b>제척(내부)</b>
              <p>평가기준일 기준 최근 2년 내 종료된 내부 과제의 연구책임자·상급결재권자, 소속부서장과 동일학력·지도교수인 내부직원을 확인합니다.</p>
            </div>
            <div>
              <b>제척(외부)</b>
              <p>평가기준일 기준 최근 2년 내 외부기관 재직 경력과, 지원자의 지도교수가 섭외 심사위원인지 확인합니다.</p>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
