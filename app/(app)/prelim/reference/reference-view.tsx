"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { CalendarDays, ChevronRight, ChevronUp, CircleCheck, Database, Download, Plus, Upload, X } from "lucide-react";
import PageHeader from "@/components/page-header";
import { Bar, Skeleton } from "@/components/page-skeleton";
import {
  ApiError,
  failText,
  prelim,
  type PrelimRefImportApplied,
  type PrelimRefImportPreview,
  type PrelimRefImportSheet,
  type PrelimRefKind,
  type PrelimRefRow,
} from "@/lib/api";
import { formatStamp } from "@/lib/format-date";
import { withTopic } from "@/lib/josa";
import { useFocusTrap } from "@/lib/use-focus-trap";
import "../prelim.css";

/** 엑셀 올리기 버튼을 보일지. 문제가 생기면 false 로 끔(내려받기는 그대로) */
const IMPORT_ENABLED = true;

type Field = {
  key: string;
  label: string;
  type?: "date" | "choice";
  options?: string[];
  required?: boolean;
  max?: number;
  wide?: boolean;
};
type Section = { title?: string; fields: Field[] };

const STAFF_FORM: Section[] = [
  {
    fields: [
      { key: "name", label: "성명", required: true, max: 40 },
      { key: "grade", label: "직급", max: 40 },
      { key: "dept", label: "부서", wide: true },
    ],
  },
  ...(
    [
      ["학부", "ug", "대학"],
      ["석사", "ms", "대학"],
      ["박사", "phd", "대학원"],
    ] as const
  ).map(([title, p, school]) => ({
    title,
    fields: [
      { key: `${p}_school`, label: school },
      { key: `${p}_major`, label: "전공" },
      { key: `${p}_advisor`, label: "지도교수(여러 명은 쉼표로 구분)", wide: true },
    ],
  })),
  { fields: [{ key: "note", label: "비고", max: 255, wide: true }] },
];

const REVIEWER_FORM: Section[] = [
  {
    title: "채용",
    fields: [
      { key: "recruitment", label: "채용명 (예: 2025년 9차)", required: true, wide: true },
      { key: "job_group", label: "직군" },
      { key: "employment", label: "고용형태", max: 40 },
      { key: "stage", label: "전형 (서류·필기·면접)", type: "choice", options: ["서류", "필기", "면접"], required: true },
      { key: "held_on", label: "일자", type: "date" },
    ],
  },
  {
    title: "위원",
    fields: [
      { key: "name", label: "성명", required: true, max: 40 },
      { key: "origin", label: "내부/외부", type: "choice", options: ["내부", "외부"] },
      { key: "org", label: "소속", wide: true },
      { key: "title", label: "직급", max: 60 },
      { key: "phone", label: "전화번호", max: 40 },
      { key: "mail", label: "메일", wide: true },
      { key: "note", label: "비고", max: 255, wide: true },
    ],
  },
];

const ORG_FORM: Section[] = [
  {
    fields: [
      { key: "kind", label: "계열", type: "choice", options: ["NRC", "NST"], required: true },
      { key: "name", label: "기관명", required: true, max: 120, wide: true },
      { key: "note", label: "비고", max: 255, wide: true },
    ],
  },
];

const FORMS: Record<PrelimRefKind, Section[]> = { staff: STAFF_FORM, reviewers: REVIEWER_FORM, orgs: ORG_FORM };
const NOUN: Record<PrelimRefKind, string> = { staff: "내부위원", reviewers: "심사위원", orgs: "연구기관" };

const TABS: { kind: PrelimRefKind; label: string; unit: string; desc: string; add: string }[] = [
  {
    kind: "staff",
    label: "내부위원 학력정보",
    unit: "명",
    add: "내부위원 추가",
    desc: "학교·전공·지도교수가 모두 같은 지원자를 동일학력 제척으로 표시하고, 지원자 지도교수가 내부위원인지 확인합니다.\n위원을 선택하면 수정할 수 있습니다.",
  },
  {
    kind: "reviewers",
    label: "섭외 심사위원 목록",
    unit: "명",
    add: "심사위원 추가",
    desc: "채용별로 섭외한 심사위원을 기록합니다. 검토를 실행하면 지원자의 지도교수가 이 목록에 있을 때 제척으로 표시하고, 제척(외부) 화면의 외부위원 목록표에도 이 목록을 사용합니다. 검토를 실행할 때 선택한 섭외 회차의 위원만 대조하고 외부위원 목록표에 보여 줍니다.",
  },
  {
    kind: "orgs",
    label: "연구기관 목록(외부 제척)",
    unit: "곳",
    add: "연구기관 추가",
    desc: "지원자가 최근 2년 이내에 재직하였거나 졸업한 기관이면 외부 제척으로 표시합니다.",
  },
];

// seen: 창을 열 때 읽은 수정 시각. 그사이 다른 담당자가 고쳤으면 서버가 저장을 막음(409)
type Drawer = { kind: PrelimRefKind; id: number | "new"; values: Record<string, string>; dirty: boolean; seen?: string | number | null };

const JOBS = ["연구직", "전문연구직", "행정직"];
const STAFF_GRADES = ["책임연구원", "선임연구원", "연구원"];
const STAGES = ["서류", "필기", "면접"];
const ORG_KINDS = ["NRC", "NST"];
const FOLD = 6;

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const matches = (r: PrelimRefRow, q: string) =>
  !q ||
  Object.entries(r).some(
    ([k, v]) => !["id", "created_at", "updated_at"].includes(k) && str(v).toLowerCase().includes(q),
  );
const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

const DATE_ERROR = "일자는 2025-10-20 형식으로 입력해 주십시오.";
/** 일자 글자를 YYYY-MM-DD 로. 20251020, 2025.10.20, 2025-10-20, 2025/10/20 을 받고 없는 날짜는 null (평가기준일 칸과 같은 규칙) */
function toIsoDate(text: string): string | null {
  const t = text.trim();
  const m = t.match(/^(\d{4})(\d{2})(\d{2})$/) ?? t.match(/^(\d{4})\s*[.\-/]\s*(\d{1,2})\s*[.\-/]\s*(\d{1,2})\s*\.?$/);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return dt.toISOString().slice(0, 10);
}

const splitJobs = (v: unknown) =>
  str(v)
    .split(/[\/,·]/)
    .map((j) => j.trim())
    .filter(Boolean);

const recruitmentOf = (r: PrelimRefRow) => str(r.recruitment) || "채용명 없음";

/** 행정직이 없는 채용의 필기 위원은 보이지 않음. 채용명으로 묶고 직군을 합쳐 판단.
 * 엑셀 내려받기도 같은 규칙(prelim_reference.py hidden_written_ids) */
function hiddenWritten(rows: PrelimRefRow[]) {
  const groups = new Map<string, PrelimRefRow[]>();
  for (const r of rows) groups.set(recruitmentOf(r), [...(groups.get(recruitmentOf(r)) ?? []), r]);
  const out = new Set<number>();
  for (const group of groups.values()) {
    if (group.flatMap((r) => splitJobs(r.job_group)).includes("행정직")) continue;
    for (const r of group) if (str(r.stage) === "필기") out.add(r.id);
  }
  return out;
}

const tabCount = (kind: PrelimRefKind, rows: PrelimRefRow[]) =>
  kind === "reviewers" ? rows.length - hiddenWritten(rows).size : rows.length;

export default function ReferenceView() {
  const [tab, setTab] = useState<PrelimRefKind>("staff");
  const [rows, setRows] = useState<Partial<Record<PrelimRefKind, PrelimRefRow[]>>>({});
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [drawer, setDrawer] = useState<Drawer | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedId, setSavedId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [drawerError, setDrawerError] = useState<string | null>(null);
  const [chips, setChips] = useState<string[]>([]);
  const [info, setInfo] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [preview, setPreview] = useState<PrelimRefImportPreview | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const uploadRef = useRef<HTMLButtonElement>(null);

  const spec = TABS.find((t) => t.kind === tab)!;

  const load = useCallback(async () => {
    try {
      const all = await Promise.all(TABS.map((t) => prelim.reference.list(t.kind)));
      setRows(Object.fromEntries(TABS.map((t, i) => [t.kind, all[i].items])));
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
    if (savedId === null) return;
    const t = setTimeout(() => setSavedId(null), 3000);
    return () => clearTimeout(t);
  }, [savedId]);

  // 고치던 내용이 있으면 버릴지 물음
  const leaveDrawer = () =>
    !drawer?.dirty || window.confirm("저장하지 않은 수정 내용이 있습니다. 저장하지 않고 닫으시겠습니까?");

  const closeDrawer = () => {
    if (!leaveDrawer()) return;
    setDrawer(null);
    setDrawerError(null);
  };

  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeDrawer();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function switchTab(kind: PrelimRefKind) {
    if (kind === tab || !leaveDrawer()) return;
    setDrawer(null);
    setError(null);
    setInfo(null);
    setSavedId(null);
    setQuery("");
    setChips([]);
    setTab(kind);
  }

  function openDrawer(kind: PrelimRefKind, row: PrelimRefRow | null, preset?: Record<string, string>) {
    if (!leaveDrawer()) return;
    const values = Object.fromEntries(
      FORMS[kind].flatMap((s) => s.fields).map((f) => [f.key, row ? str(row[f.key]) : (preset?.[f.key] ?? "")]),
    );
    setDrawerError(null);
    setInfo(null);
    setDrawer({ kind, id: row ? row.id : "new", values, dirty: false, seen: row?.updated_at ?? null });
  }

  async function saveDrawer() {
    if (!drawer || saving) return;
    const missing = FORMS[drawer.kind].flatMap((s) => s.fields).find((f) => f.required && !drawer.values[f.key]?.trim());
    if (missing) {
      setDrawerError(`${withTopic(missing.label.replace(/\s*\(.*\)$/, ""))} 필수 입력 항목입니다.`);
      return;
    }
    const dateKeys = new Set(FORMS[drawer.kind].flatMap((s) => s.fields).filter((f) => f.type === "date").map((f) => f.key));
    if ([...dateKeys].some((k) => drawer.values[k]?.trim() && !toIsoDate(drawer.values[k]))) {
      setDrawerError(DATE_ERROR);
      return;
    }
    setSaving(true);
    setDrawerError(null);
    try {
      const body = Object.fromEntries(
        Object.entries(drawer.values).map(([k, v]) => [k, (dateKeys.has(k) ? toIsoDate(v) : null) ?? (v.trim() || null)]),
      );
      const saved =
        drawer.id === "new"
          ? await prelim.reference.create(drawer.kind, body)
          : await prelim.reference.update(drawer.kind, drawer.id, { ...body, updated_at: drawer.seen == null ? null : String(drawer.seen) });
      // 저장은 끝났으니 창을 먼저 닫음. 남겨 두면 옛 수정 시각으로 다시 저장해 409 가 남
      setDrawer(null);
      setSavedId(saved.id);
      // 서버 정렬 자리에 보이도록 목록을 다시 받음
      const items = (await prelim.reference.list(drawer.kind)).items;
      setRows((prev) => ({ ...prev, [drawer.kind]: items }));
      if (drawer.kind === "reviewers" && hiddenWritten(items).has(saved.id))
        setInfo("행정직이 없는 채용의 필기 위원이므로 목록에는 표시되지 않으며, 제척 검토에는 사용됩니다.");
    } catch (e) {
      setDrawerError(failText(e, "저장에 실패하였습니다."));
      // 다른 담당자가 먼저 고친 줄이면 목록을 다시 받음. 창을 다시 열면 바뀐 값이 보임
      if (e instanceof ApiError && e.status === 409)
        void prelim.reference.list(drawer.kind).then((r) => setRows((prev) => ({ ...prev, [drawer.kind]: r.items })), () => {});
    } finally {
      setSaving(false);
    }
  }

  async function removeRow(kind: PrelimRefKind, row: PrelimRefRow) {
    const who = str(row.name) || "이 항목";
    if (!window.confirm(`${who}을(를) 삭제하시겠습니까? 삭제한 후에는 복구할 수 없습니다.`)) return false;
    setError(null);
    try {
      await prelim.reference.remove(kind, row.id);
      setRows((prev) => ({ ...prev, [kind]: (prev[kind] ?? []).filter((r) => r.id !== row.id) }));
      return true;
    } catch (e) {
      setError(failText(e, "삭제에 실패하였습니다."));
      return false;
    }
  }

  async function readFile(file: File) {
    if (!leaveDrawer()) return;
    setDrawer(null);
    setError(null);
    setReading(true);
    try {
      setPreview(await prelim.reference.importPreview(file));
    } catch (e) {
      setError(failText(e, "엑셀 파일을 읽을 수 없습니다."));
    } finally {
      setReading(false);
    }
  }

  function closePreview() {
    // 못 지워도 서버가 하루 뒤 지움
    if (preview) prelim.reference.importCancel(preview.token).catch(() => {});
    setPreview(null);
  }

  function applied(res: PrelimRefImportApplied) {
    setPreview(null);
    setNote(`${res.file_name} 업로드 완료 · 추가 ${res.add} · 수정 ${res.update}`);
    void load();
  }

  const list = rows[tab];
  const q = query.trim().toLowerCase();
  const chipBar =
    tab === "reviewers"
      ? { label: "직군", aria: "직군 필터", options: JOBS }
      : tab === "orgs"
        ? { label: "계열", aria: "계열 필터", options: ORG_KINDS }
        : { label: "직급", aria: "직급 필터", options: [...new Set([...(list ?? []).map((r) => str(r.grade)).filter(Boolean), ...STAFF_GRADES])] };
  // 올리기·수정으로 사라진 직급 칩이 선택된 채 남지 않게
  const activeChips = chips.filter((c) => chipBar.options.includes(c));

  return (
    <div className="px-6 lg:px-10 py-9 max-w-[1480px] mx-auto fade-up">
      <PageHeader
        eyebrow="사전스크리닝 검토"
        icon={Database}
        title="제척 기준 정보"
        description="제척 검토에 사용하는 내부위원·기관·심사위원 정보입니다. 이 화면에서 수정한 내용은 이후 생성하는 검토부터 반영됩니다."
        wideDescription
        aside={
          <div className="prelim ref-head-actions">
            <div className="btns">
              {IMPORT_ENABLED && (
                <>
                  <button
                    ref={uploadRef}
                    type="button"
                    className="btn sm quiet"
                    onClick={() => fileRef.current?.click()}
                    disabled={reading}
                  >
                    <Upload size={16} aria-hidden="true" /> {reading ? "불러오는 중" : "엑셀 업로드"}
                  </button>
                  <input
                    ref={fileRef}
                    type="file"
                    accept=".xlsx"
                    hidden
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (f) void readFile(f);
                    }}
                  />
                </>
              )}
              <a className="btn sm quiet" href={prelim.reference.exportUrl()} download>
                <Download size={16} aria-hidden="true" /> 엑셀 다운로드
              </a>
            </div>
            <a className="tpl-link" href={prelim.reference.exportUrl(true)} download>
              빈 양식 다운로드
            </a>
          </div>
        }
      />
      <div className="prelim mt-6 ref">
        <div className="tabs" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.kind}
              type="button"
              role="tab"
              aria-selected={t.kind === tab}
              onClick={() => switchTab(t.kind)}
            >
              {t.label}
              <span className="badge">{rows[t.kind] ? `${tabCount(t.kind, rows[t.kind]!)}${t.unit}` : "-"}</span>
            </button>
          ))}
        </div>

        <p className="ref-desc">{spec.desc}</p>
        {note && (
          <div className="upload-note" role="status">
            <CircleCheck size={16} aria-hidden="true" />
            <span>{note}</span>
          </div>
        )}
        <div className="ref-bar">
          <div className="ref-filters">
            <input
              className="ref-search"
              type="search"
              placeholder="이름·학교·기관 검색"
              aria-label={`${spec.label} 검색`}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {!!list?.length && !!chipBar.options.length && (
              <div className="ref-jobs" role="group" aria-label={chipBar.aria}>
                <span>{chipBar.label}</span>
                {chipBar.options.map((j) => (
                  <button key={j} type="button" aria-pressed={chips.includes(j)} onClick={() => setChips((c) => toggle(c, j))}>
                    <i aria-hidden="true" />
                    {j}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button type="button" className="btn sm primary" onClick={() => openDrawer(tab, null)}>
            <Plus size={16} aria-hidden="true" /> {spec.add}
          </button>
        </div>

        {error && (
          <p role="alert" className="ref-error">
            {error}
          </p>
        )}
        {info && (
          <p role="status" className="hint">
            {info}
          </p>
        )}

        {failed ? (
          <div className="empty">제척 기준 정보를 불러오지 못하였습니다. 잠시 후 새로고침해 주십시오.</div>
        ) : !list ? (
          <Skeleton className="ref-groups">
            {[4, 3].map((rows, i) => (
              <section key={i} className="ref-group">
                <header>
                  <Bar className="h-5 w-40" />
                </header>
                {Array.from({ length: rows }).map((_, j) => (
                  <div key={j} className="flex items-center gap-6 px-6 py-4 border-t border-[var(--line)] first-of-type:border-t-0">
                    <Bar className="h-4 w-20" />
                    <Bar className="h-4 w-14" />
                    <Bar className="h-4 flex-1 max-w-[520px]" />
                  </div>
                ))}
              </section>
            ))}
          </Skeleton>
        ) : tab === "staff" ? (
          <StaffGroups
            rows={list}
            query={q}
            grades={activeChips}
            savedId={savedId}
            openId={drawer?.kind === "staff" ? drawer.id : null}
            onOpen={(r) => openDrawer("staff", r)}
          />
        ) : tab === "orgs" ? (
          <OrgGroups
            rows={list}
            query={q}
            kinds={activeChips}
            savedId={savedId}
            openId={drawer?.kind === "orgs" ? drawer.id : null}
            onOpen={(r, preset) => openDrawer("orgs", r, preset)}
          />
        ) : (
          <ReviewerGroups
            rows={list}
            query={q}
            jobs={activeChips}
            savedId={savedId}
            openId={drawer?.kind === "reviewers" ? drawer.id : null}
            onOpen={(r, preset) => openDrawer("reviewers", r, preset)}
          />
        )}

        {drawer && (
          <>
            <div className="ref-scrim" onClick={closeDrawer} aria-hidden="true" />
            <aside className="ref-drawer" role="dialog" aria-modal="true" aria-label={`${NOUN[drawer.kind]} 편집`}>
              <header>
                <h2>
                  {NOUN[drawer.kind]} {drawer.id === "new" ? "추가" : "수정"}
                </h2>
                <button type="button" className="ref-close" onClick={closeDrawer} aria-label="닫기">
                  <X size={20} />
                </button>
              </header>
              <form
                className="ref-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  void saveDrawer();
                }}
              >
                <div className="ref-form-body">
                  {FORMS[drawer.kind].map((s, i) => (
                    <fieldset key={i}>
                      {s.title && <legend>{s.title}</legend>}
                      <div className="ref-fields">
                        {s.fields.map((f) => {
                          const value = drawer.values[f.key] ?? "";
                          const set = (v: string) =>
                            setDrawer((d) => (d ? { ...d, dirty: true, values: { ...d.values, [f.key]: v } } : d));
                          const title = (
                            <span>
                              {f.label}
                              {f.required && <em> 필수</em>}
                            </span>
                          );
                          if (f.type === "choice")
                            return (
                              <div key={f.key} className={`choice${f.wide ? " wide" : ""}`} role="group" aria-label={f.label}>
                                {title}
                                <div className="seg2">
                                  {f.options!.map((o) => (
                                    <button
                                      key={o}
                                      type="button"
                                      aria-pressed={value === o}
                                      onClick={() => set(value === o && !f.required ? "" : o)}
                                    >
                                      {o}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            );
                          if (f.type === "date") return <DateField key={f.key} title={title} value={value} onChange={set} />;
                          return (
                            <label key={f.key} className={f.wide ? "wide" : undefined}>
                              {title}
                              <input
                                className="input"
                                type="text"
                                maxLength={f.max ?? 120}
                                value={value}
                                autoFocus={f === FORMS[drawer.kind].flatMap((x) => x.fields).find((x) => x.type !== "choice")}
                                onChange={(e) => set(e.target.value)}
                              />
                            </label>
                          );
                        })}
                      </div>
                    </fieldset>
                  ))}
                </div>
                <footer>
                  {drawerError && (
                    <p role="alert" className="ref-error">
                      {drawerError}
                    </p>
                  )}
                  <div className="ref-form-btns">
                    {drawer.id !== "new" && (
                      <button
                        type="button"
                        className="btn sm link ref-del"
                        onClick={async () => {
                          const row = rows[drawer.kind]?.find((r) => r.id === drawer.id);
                          if (row && (await removeRow(drawer.kind, row))) setDrawer(null);
                        }}
                      >
                        삭제
                      </button>
                    )}
                    <button type="button" className="btn sm quiet" onClick={closeDrawer} disabled={saving}>
                      취소
                    </button>
                    <button type="submit" className="btn sm primary" disabled={saving}>
                      {saving ? "저장 중" : "저장"}
                    </button>
                  </div>
                </footer>
              </form>
            </aside>
          </>
        )}

        {preview && (
          <ImportDialog preview={preview} onClose={closePreview} onApplied={applied} returnFocus={uploadRef} />
        )}
      </div>
    </div>
  );
}

/** 묶음 한 장: 머리 + 줄들. FOLD 줄 넘으면 "전체 N명 보기", 펼치면 "접기" */
function RefGroup({
  head,
  action,
  items,
  unit,
  expanded,
  onToggle,
}: {
  head: ReactNode;
  action?: ReactNode;
  items: ReactNode[];
  unit: string;
  expanded: boolean;
  onToggle: () => void;
}) {
  const folded = !expanded && items.length > FOLD;
  return (
    <section className="ref-group">
      <header>
        <h3>{head}</h3>
        {action}
      </header>
      {folded ? items.slice(0, FOLD) : items}
      {folded && (
        <div className="ref-more">
          <button
            type="button"
            onClick={(e) => {
              // 버튼이 사라지므로 새로 보이는 첫 줄로 포커스를 옮김
              const card = e.currentTarget.closest("section");
              onToggle();
              requestAnimationFrame(() => card?.querySelectorAll<HTMLElement>(".ref-row")[FOLD]?.focus());
            }}
          >
            전체 {items.length}
            {unit} 보기 <ChevronRight size={14} aria-hidden="true" style={{ display: "inline", verticalAlign: "-2px" }} />
          </button>
        </div>
      )}
      {expanded && items.length > FOLD && (
        <div className="ref-more">
          <button type="button" onClick={onToggle}>
            접기 <ChevronUp size={14} aria-hidden="true" style={{ display: "inline", verticalAlign: "-2px" }} />
          </button>
        </div>
      )}
    </section>
  );
}

/** 줄 한 개: 앞 칸(전형·직급 등 태그) + 이름 + 부가 정보 */
function RefRow({
  row,
  lead,
  sub,
  savedId,
  openId,
  onOpen,
}: {
  row: PrelimRefRow;
  lead?: ReactNode;
  sub?: ReactNode;
  savedId: number | null;
  openId: number | "new" | null;
  onOpen: (r: PrelimRefRow) => void;
}) {
  return (
    <button
      type="button"
      className={`ref-row rv${lead ? "" : " nolead"}${openId === row.id ? " open" : ""}`}
      onClick={() => onOpen(row)}
    >
      {lead ? <span className="stagecell">{lead}</span> : null}
      <span className="name">
        <b>{str(row.name)}</b>
        {sub ? <small>{sub}</small> : null}
      </span>
      <span className="go">
        {savedId === row.id ? (
          <span className="ref-saved" role="status">
            저장됨
          </span>
        ) : (
          <>
            수정 <ChevronRight size={14} aria-hidden="true" style={{ display: "inline", verticalAlign: "-2px" }} />
          </>
        )}
      </span>
    </button>
  );
}

/** 방금 저장한 줄이 접힌 자리에 있으면 그 묶음을 펼침 */
function useExpanded(savedKey: string | null, savedId: number | null) {
  const [open, setOpen] = useState<string[]>([]);
  const [prevKey, setPrevKey] = useState<string | null>(null);
  // 저장한 줄이나 묶음이 바뀔 때만 펼침(같은 묶음의 다른 줄 저장도 포함), 그 뒤 사용자가 접으면 접힌 채로 둠
  const key = savedKey === null ? null : `${savedId}:${savedKey}`;
  if (key !== prevKey) {
    setPrevKey(key);
    if (savedKey !== null && !open.includes(savedKey)) setOpen([...open, savedKey]);
  }
  return [open, (k: string) => setOpen((o) => (o.includes(k) ? o.filter((x) => x !== k) : [...o, k]))] as const;
}

function groupBy(rows: PrelimRefRow[], key: (r: PrelimRefRow) => string) {
  const groups = new Map<string, PrelimRefRow[]>();
  for (const r of rows) groups.set(key(r), [...(groups.get(key(r)) ?? []), r]);
  return groups;
}

const DEGREES = [
  ["학부", "ug"],
  ["석사", "ms"],
  ["박사", "phd"],
] as const;

/** 내부위원 부가 정보: 학위별 학교·전공(지도교수) */
function degreeLine(r: PrelimRefRow) {
  return DEGREES.flatMap(([lv, p]) => {
    const body = [r[`${p}_school`], r[`${p}_major`]].map(str).filter(Boolean).join(" ");
    if (!body) return [];
    const adv = str(r[`${p}_advisor`]);
    return [`${lv} ${body}${adv ? `(지도교수\u00a0${adv.replaceAll(" ", "\u00a0")})` : ""}`];
  }).join(" · ");
}

const deptOf = (r: PrelimRefRow) => str(r.dept) || "부서 없음";

function StaffGroups({
  rows,
  query,
  grades,
  savedId,
  openId,
  onOpen,
}: {
  rows: PrelimRefRow[];
  query: string;
  grades: string[];
  savedId: number | null;
  openId: number | "new" | null;
  onOpen: (r: PrelimRefRow) => void;
}) {
  const saved = rows.find((r) => r.id === savedId);
  const [open, expand] = useExpanded(saved ? deptOf(saved) : null, savedId);
  const shown = rows.filter((r) => (!grades.length || grades.includes(str(r.grade))) && matches(r, query));
  if (!shown.length)
    return (
      <div className="ref-none box">
        {query || grades.length ? "조건에 맞는 내부위원이 없습니다." : "등록된 내부위원이 없습니다."}
      </div>
    );
  const groups = [...groupBy(shown, deptOf).entries()].sort(
    ([a], [b]) => Number(a === "부서 없음") - Number(b === "부서 없음") || a.localeCompare(b, "ko"),
  );
  return (
    <div className="ref-groups">
      {groups.map(([dept, members]) => (
        <RefGroup
          key={dept}
          head={
            <>
              {dept}
              <span>{members.length}명</span>
            </>
          }
          unit="명"
          expanded={open.includes(dept)}
          onToggle={() => expand(dept)}
          items={members.map((r) => (
            <RefRow
              key={r.id}
              row={r}
              lead={<span className="stage">{str(r.grade) || "직급 없음"}</span>}
              sub={[degreeLine(r), str(r.note)].filter(Boolean).join(" · ")}
              savedId={savedId}
              openId={openId}
              onOpen={onOpen}
            />
          ))}
        />
      ))}
    </div>
  );
}

function OrgGroups({
  rows,
  query,
  kinds,
  savedId,
  openId,
  onOpen,
}: {
  rows: PrelimRefRow[];
  query: string;
  kinds: string[];
  savedId: number | null;
  openId: number | "new" | null;
  onOpen: (r: PrelimRefRow | null, preset?: Record<string, string>) => void;
}) {
  const saved = rows.find((r) => r.id === savedId);
  const [open, expand] = useExpanded(saved ? str(saved.kind) : null, savedId);
  // 연구기관은 기관명으로만 찾음
  const shown = rows.filter((r) => !query || str(r.name).toLowerCase().includes(query));
  const cards = ORG_KINDS.filter((k) => !kinds.length || kinds.includes(k)).flatMap((kind) => {
    const all = rows.filter((r) => r.kind === kind);
    const members = shown.filter((r) => r.kind === kind);
    return query && !members.length ? [] : [{ kind, all, members }];
  });
  if (!cards.length) return <div className="ref-none box">검색 결과가 없습니다.</div>;
  return (
    <div className="ref-groups">
      {cards.map(({ kind, all, members }) => (
        <RefGroup
          key={kind}
          head={
            <>
              {kind} 계열
              <span>{all.length}곳</span>
            </>
          }
          action={
            <button type="button" className="btn sm link" onClick={() => onOpen(null, { kind })}>
              <Plus size={15} aria-hidden="true" /> 이 계열에 기관 추가
            </button>
          }
          unit="곳"
          expanded={open.includes(kind)}
          onToggle={() => expand(kind)}
          items={
            members.length
              ? members.map((r) => (
                  <RefRow
                    key={r.id}
                    row={r}
                    sub={str(r.note)}
                    savedId={savedId}
                    openId={openId}
                    onOpen={onOpen}
                  />
                ))
              : [
                  <div key="none" className="ref-none">
                    등록된 기관이 없습니다.
                  </div>,
                ]
          }
        />
      ))}
    </div>
  );
}

/** 일자 칸. 크롬 날짜 칸은 숫자가 오른쪽에서 밀려 들어와(0002 -> 2005) 글자 칸으로 받고, 달력 버튼은 숨긴 날짜 칸을 엶 */
function DateField({ title, value, onChange }: { title: ReactNode; value: string; onChange: (v: string) => void }) {
  const pickerRef = useRef<HTMLInputElement>(null);
  const [typing, setTyping] = useState(false);
  const iso = toIsoDate(value);
  const bad = value.trim() !== "" && iso === null;
  return (
    <label>
      {title}
      <div className="datebox">
        <input
          className="input"
          type="text"
          inputMode="numeric"
          placeholder="예: 2025-10-20"
          maxLength={20}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setTyping(true)}
          onBlur={() => {
            setTyping(false);
            if (iso && iso !== value) onChange(iso);
          }}
          aria-invalid={bad && !typing}
        />
        <button
          type="button"
          className="cal"
          aria-label="달력"
          title="달력"
          onClick={() => {
            const p = pickerRef.current;
            if (!p) return;
            p.value = iso ?? "";
            p.showPicker?.();
          }}
        >
          <CalendarDays size={18} aria-hidden />
        </button>
        <input
          ref={pickerRef}
          type="date"
          tabIndex={-1}
          aria-hidden
          className="picker"
          onChange={(e) => e.target.value && onChange(e.target.value)}
        />
      </div>
      {bad && !typing && <span className="bad">{DATE_ERROR}</span>}
    </label>
  );
}

function OriginTag({ origin }: { origin: unknown }) {
  const o = str(origin);
  if (!o) return null;
  return <span className={`tag origin ${o === "내부" ? "in" : "ex"}`}>{o}</span>;
}

const ORIGINS = ["내부", "외부"];
const cardKey = (r: PrelimRefRow) => [recruitmentOf(r), str(r.job_group), str(r.employment)].join("|");
const jobRank = (v: unknown) => {
  const i = JOBS.indexOf(splitJobs(v)[0] ?? "");
  return i < 0 ? JOBS.length : i;
};

function ReviewerGroups({
  rows,
  query,
  jobs,
  savedId,
  openId,
  onOpen,
}: {
  rows: PrelimRefRow[];
  query: string;
  jobs: string[];
  savedId: number | null;
  openId: number | "new" | null;
  onOpen: (r: PrelimRefRow | null, preset?: Record<string, string>) => void;
}) {
  if (!rows.length)
    return (
      <div className="ref-emptycard">
        <b>기록된 심사위원이 없습니다.</b>
        <p>
          채용이 완료되면 해당 채용에 섭외한 서류·필기·면접 위원을 기록해 주십시오.
          <br />
          직전 채용과 동일 직군 채용의 위원은 다음 채용에서 다시 섭외할 수 없으므로 이 목록을 기준으로 합니다.
        </p>
        <button type="button" className="btn sm primary" onClick={() => onOpen(null)}>
          <Plus size={16} aria-hidden="true" /> 심사위원 추가
        </button>
      </div>
    );
  const hidden = hiddenWritten(rows);
  // 공고·직군·고용형태가 모두 같은 위원을 한 묶음으로. 같은 공고끼리 붙여 두고 공고 안에서는 직군 순서
  const recOrder = [...new Set(rows.map(recruitmentOf))];
  const cards = [...groupBy(rows, cardKey).entries()]
    .flatMap(([key, group]) => {
      const all = group.filter((r) => !hidden.has(r.id));
      if (!all.length) return [];
      const first = all[0];
      const jobList = splitJobs(first.job_group);
      if (jobs.length && jobList.length && !jobList.some((j) => jobs.includes(j))) return [];
      const members = all.filter((r) => matches(r, query));
      if (query && !members.length) return [];
      return [{ key, first, jobList, members }];
    })
    .sort(
      (a, b) =>
        recOrder.indexOf(recruitmentOf(a.first)) - recOrder.indexOf(recruitmentOf(b.first)) ||
        jobRank(a.first.job_group) - jobRank(b.first.job_group) ||
        str(a.first.employment).localeCompare(str(b.first.employment)),
    );
  if (!cards.length) return <div className="ref-none box">검색 결과가 없습니다.</div>;
  return (
    <div className="ref-groups">
      {cards.map(({ key, first, jobList, members }) => {
        const byStage = groupBy(
          [...members].sort((a, b) => str(a.held_on).localeCompare(str(b.held_on))),
          (r) => str(r.stage) || "전형 미정",
        );
        const stages = [...STAGES.filter((st) => byStage.has(st)), ...[...byStage.keys()].filter((st) => !STAGES.includes(st))];
        return (
          <section key={key} className="ref-group">
            <header>
              <h3>
                {recruitmentOf(first)}
                {jobList.map((j) => (
                  <em key={j} className="job">
                    {j}
                  </em>
                ))}
                {str(first.employment) ? <em className="emp">{str(first.employment)}</em> : null}
              </h3>
              <button
                type="button"
                className="btn sm link"
                onClick={() =>
                  onOpen(null, {
                    recruitment: str(first.recruitment),
                    job_group: str(first.job_group),
                    employment: str(first.employment),
                  })
                }
              >
                <Plus size={15} aria-hidden="true" /> 이 채용에 위원 추가
              </button>
            </header>
            {/* 같은 전형이 여러 날이면 날짜마다 따로 묶음. 일자 없는 위원은 그 전형이 하루뿐이면 그 날에, 아니면 맨 뒤에 따로 */}
            {stages.flatMap((st) => {
              const all = byStage.get(st)!;
              const days = new Set(all.map((r) => str(r.held_on)).filter(Boolean));
              const only = days.size === 1 ? [...days][0] : "";
              return [...groupBy(all, (r) => str(r.held_on) || only)].sort(([a], [b]) => (a || "9").localeCompare(b || "9"));
            }).map(([date, list]) => {
              const st = str(list[0].stage) || "전형 미정";
              const cols = [...ORIGINS, ""]
                .map((o) => ({ o, people: list.filter((r) => (ORIGINS.includes(str(r.origin)) ? str(r.origin) : "") === o) }))
                .filter((c) => c.people.length || (c.o && !query));
              return (
                <div key={`${st}|${date}`} className="ref-stage">
                  <div className="ref-stage-head">
                    <b>{st}</b>
                    {date ? <span className="date">{formatStamp(date)}</span> : null}
                    <span className="cnt">
                      {cols.map((c) => `${c.o || "내부/외부 없음"} ${c.people.length}명`).join(" · ")}
                    </span>
                  </div>
                  <div className="ref-stage-cols">
                    {cols.map(({ o, people }) => (
                      <div key={o || "none"} className="ref-stage-col">
                        <div className="ref-col-head">
                          {o ? <OriginTag origin={o} /> : <span className="tag">내부/외부 없음</span>}
                        </div>
                        {people.map((r) => (
                          <RefRow
                            key={r.id}
                            row={r}
                            sub={r.org || r.title ? [r.org, r.title].filter(Boolean).map(str).join(" · ") : null}
                            savedId={savedId}
                            openId={openId}
                            onOpen={onOpen}
                          />
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}

const shown = (v: string) => v || "빈 칸";
// 추가 표 칸. 섭외 심사위원은 같은 사람이 공고·전형마다 한 줄이라 이름만으로는 어느 줄인지 알 수 없음
const ADD_COLS: Record<PrelimRefKind, [string, (v: Record<string, string>) => string][]> = {
  reviewers: [
    ["공고", (v) => v.recruitment],
    ["직군·고용형태", (v) => [v.job_group, v.employment].filter(Boolean).join(" · ")],
    ["전형", (v) => v.stage],
    ["내부/외부", (v) => v.origin],
  ],
  staff: [
    ["직급", (v) => v.grade],
    ["부서", (v) => v.dept],
  ],
  orgs: [["계열", (v) => v.kind]],
};
const NAME_COL: Record<PrelimRefKind, string> = { reviewers: "이름", staff: "성명", orgs: "기관명" };

function ImportAdded({ s }: { s: PrelimRefImportSheet }) {
  const [open, setOpen] = useState(false);
  const cols = ADD_COLS[s.kind];
  const rows = open ? s.added : s.added.slice(0, FOLD);
  return (
    <div className="imp-part">
      <h4>
        추가 <span>{s.add}</span>
      </h4>
      <div className="imp-scroll">
        <table className={`dtable imp-grid imp-add imp-add-${s.kind}`}>
          <thead>
            <tr>
              <th>엑셀 행</th>
              <th>{NAME_COL[s.kind]}</th>
              {cols.map(([h]) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.row}>
                <td>{a.row}행</td>
                <td>
                  {a.name}
                  {a.same_name && <span className="tag opt">같은 이름이 이미 있습니다</span>}
                </td>
                {cols.map(([h, f]) => (
                  <td key={h}>{f(a.values ?? {})}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {s.added.length > FOLD && (
        <div className="ref-more imp-more">
          <button type="button" onClick={() => setOpen((x) => !x)} aria-expanded={open}>
            {open ? (
              <>
                접기 <ChevronUp size={14} aria-hidden="true" style={{ display: "inline", verticalAlign: "-2px" }} />
              </>
            ) : (
              <>
                전체 {s.added.length}
                {s.kind === "orgs" ? "곳" : "명"} 보기{" "}
                <ChevronRight size={14} aria-hidden="true" style={{ display: "inline", verticalAlign: "-2px" }} />
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}

/** 엑셀 올리기 확인창: 시트별 건수, 반영 안 할 줄, 추가·수정 줄 */
function ImportDialog({
  preview,
  onClose,
  onApplied,
  returnFocus,
}: {
  preview: PrelimRefImportPreview;
  onClose: () => void;
  onApplied: (res: PrelimRefImportApplied) => void;
  returnFocus: RefObject<HTMLButtonElement | null>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const total = (f: (s: PrelimRefImportSheet) => number) => preview.sheets.reduce((n, s) => n + f(s), 0);
  const nAdd = total((s) => s.add);
  const nUpdate = total((s) => s.update);
  const nSkip = total((s) => s.skipped.length);

  useFocusTrap(boxRef);

  useEffect(() => {
    // Enter 한 번에 반영되지 않게 첫 초점은 닫기 버튼
    closeRef.current?.focus();
    const back = returnFocus.current;
    const body = document.body.style;
    const prev = { overflow: body.overflow, paddingRight: body.paddingRight };
    // 루트 scrollbar-gutter 자리는 clientWidth 에 안 잡혀 body 폭 차이로 스크롤바 폭을 잼
    const width = document.body.getBoundingClientRect().width;
    body.overflow = "hidden";
    const gap = document.body.getBoundingClientRect().width - width;
    if (gap > 0) body.paddingRight = `${gap}px`;
    return () => {
      Object.assign(body, prev);
      // 파일 선택창을 거치며 원래 초점이 사라지므로 엑셀 업로드 버튼으로 직접 돌려보냄
      back?.focus();
    };
  }, [returnFocus]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  async function apply() {
    if (busy) return;
    // 반영 버튼이 잠기면 초점이 배경으로 빠지므로 팝업에 붙잡아 둠
    boxRef.current?.focus();
    setBusy(true);
    setError(null);
    try {
      onApplied(await prelim.reference.importApply({ token: preview.token }));
    } catch (e) {
      setError(failText(e, "반영에 실패하였습니다."));
      setBusy(false);
    }
  }

  return (
    // 배경을 눌러도 닫지 않음. 닫기·취소·Escape 로만 닫음
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(27,26,64,0.32)] p-4">
      <div ref={boxRef} tabIndex={-1} className="imp-box" role="dialog" aria-modal="true" aria-labelledby="imp-title">
        <header className="imp-head">
          <div>
            <h2 id="imp-title">엑셀 업로드 미리보기</h2>
            <p className="imp-file">{preview.file_name}</p>
          </div>
          <button ref={closeRef} type="button" className="ref-close" onClick={onClose} aria-label="닫기" disabled={busy}>
            <X size={20} />
          </button>
        </header>
        <div className="imp-body">
          {preview.no_change && <div className="imp-same">변경 사항이 없습니다.</div>}
          <table className="dtable imp-count">
            <thead>
              <tr>
                <th>시트</th>
                <th>추가</th>
                <th>수정</th>
                <th>미반영</th>
              </tr>
            </thead>
            <tbody>
              {preview.sheets.map((s) => (
                <tr key={s.kind}>
                  <td className="nm">{s.label}</td>
                  {s.found && (s.add || s.update || s.skipped.length) ? (
                    <>
                      <td>{s.add}</td>
                      <td>{s.update}</td>
                      <td className={s.skipped.length ? "skip" : undefined}>{s.skipped.length}</td>
                    </>
                  ) : (
                    <td colSpan={3} className="none">
                      {s.found ? "변경 없음" : "바꾸지 않음"}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {preview.sheets.map((s) =>
            s.notes.length || s.add || s.update || s.skipped.length ? (
              <section key={s.kind} className="imp-sheet">
                <h3>{s.label}</h3>
                {s.notes.map((n) => (
                  <p key={n} className="hint">
                    {n}
                  </p>
                ))}
                {s.skipped.length > 0 && (
                  <div className="imp-part">
                    <h4>
                      미반영 <span className="skip">{s.skipped.length}</span>
                    </h4>
                    <p className="hint">아래 행은 반영하지 않습니다. 엑셀에서 고쳐 다시 올려 주십시오.</p>
                    <div className="imp-scroll">
                      <table className="dtable imp-grid imp-skip">
                        <thead>
                          <tr>
                            <th>엑셀 행</th>
                            <th>대상</th>
                            <th>사유</th>
                          </tr>
                        </thead>
                        <tbody>
                          {s.skipped.map((k) => (
                            <tr key={k.row}>
                              <td>{k.row}행</td>
                              <td>{k.name}</td>
                              <td>{k.reason}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
                {s.add > 0 && <ImportAdded s={s} />}
                {s.update > 0 && (
                  <div className="imp-part">
                    <h4>
                      수정 <span>{s.update}</span>
                    </h4>
                    <div className="imp-scroll">
                      <table className="dtable imp-grid imp-diff">
                        <thead>
                          <tr>
                            <th>대상</th>
                            <th>항목</th>
                            <th>기존 값</th>
                            <th>변경 값</th>
                          </tr>
                        </thead>
                        <tbody>
                          {s.updated.flatMap((u) =>
                            u.changes.map((c, i) => (
                              <tr key={`${u.id}-${i}`}>
                                {i === 0 && (
                                  <th scope="rowgroup" rowSpan={u.changes.length}>
                                    {u.name}
                                    <span className="imp-row">{u.row}행</span>
                                  </th>
                                )}
                                <td>{c.label}</td>
                                <td>{shown(c.db)}</td>
                                <td className="new">{shown(c.excel)}</td>
                              </tr>
                            )),
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </section>
            ) : null,
          )}
        </div>
        <footer className="imp-foot">
          {error && (
            <p role="alert" className="ref-error">
              {error}
            </p>
          )}
          <div className="imp-foot-row">
            {!preview.no_change && (
              <p className="imp-total">
                추가 <b>{nAdd}</b>건, 수정 <b>{nUpdate}</b>건을 반영합니다.
                {nSkip > 0 && (
                  <>
                    {" "}
                    미반영 <b className="skip">{nSkip}</b>건은 반영하지 않습니다.
                  </>
                )}
              </p>
            )}
            <div className="ref-form-btns">
              <button type="button" className="btn sm quiet" onClick={onClose} disabled={busy}>
                {preview.no_change ? "닫기" : "취소"}
              </button>
              {!preview.no_change && (
                <button type="button" className="btn sm primary" onClick={() => void apply()} disabled={busy}>
                  {busy ? "반영 중" : "반영"}
                </button>
              )}
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
