"use client";

import type { PrelimDegreeAiRow } from "@/lib/api";
import { DOT, Dash, UpBtn, XBtn, Y2, shownNo, y2Word } from "./parts";
import { useColFilter } from "./col-filter";
import type { Ctx } from "./result-view";

const STEPI = "과학기술정책연구원";

const AI_CLS: Record<string, string> = {
  equivalent_expression: "ai-cand",
  related_uncertain: "ai-rel",
  unknown: "ai-unk",
  different: "ai-diff",
};

/** 전공명 AI 비교 한 줄. 근거는 서버가 만든 문장(전공별 한 줄), 확정하면 동일학력 제척에 들어감 */
function AiRow({ d, cls, judge, busy }: { d: PrelimDegreeAiRow; cls?: string; judge: Ctx["judge"]; busy: string | null }) {
  const v = d.verdict ?? null;
  const btn = (val: "confirm" | "dismiss", c: string, label: string) => (
    <button
      type="button"
      className={`jbtn ${c}`}
      aria-pressed={v === val}
      disabled={busy === `deg_ai:${d.id}`}
      onClick={() => void judge("deg_ai", d.id, v === val ? null : val)}
    >
      {label}
    </button>
  );
  return (
    <tr data-no={d.no} className={cls}>
      <td className="mono">{shownNo(d.no)}</td>
      <td className="nm">{d.name}</td>
      <td className="nm">{d.staff}</td>
      <td className="kw">{d.deg}</td>
      <td>{d.school}</td>
      <td className="kw">{d.prof}</td>
      <td style={{ whiteSpace: "pre-line" }}>{d.major || <span className="no2">빈 칸</span>}</td>
      <td style={{ whiteSpace: "pre-line" }}>{d.staffMajor || <span className="no2">빈 칸</span>}</td>
      <td>
        <span className={`tag wrap ${AI_CLS[d.relation] ?? "ai-unk"}`}>{d.label}</span>
      </td>
      <td style={{ whiteSpace: "pre-line" }}>
        {d.why ?? d.reason}
        {d.incomplete && <div className="no2">일부 비교 미완료</div>}
      </td>
      <td>
        <div className="jbtns">
          {btn("confirm", "c", "제척 확정")}
          {btn("dismiss", "d", "제외")}
        </div>
      </td>
    </tr>
  );
}

/** 올린 연구 목록·인사기록 파일에서 빠진 열·빈 칸 알림. 열 이름의 굵게 표시를 반영함 */
function UpWarn({ list }: { list?: string[] }) {
  if (!list?.length) return null;
  return (
    <div
      role="note"
      style={{ background: "var(--surface)", color: "var(--warn-text)", borderBottom: "1px solid var(--line)", padding: "12px 24px", fontSize: 14.5, lineHeight: 1.6 }}
    >
      {list.map((w, i) => (
        <div key={i}>{w.split(/\*\*(.+?)\*\*/g).map((p, j) => (j % 2 ? <strong key={j}>{p}</strong> : p))}</div>
      ))}
    </div>
  );
}

export default function InternalTab({ ctx }: { ctx: Ctx }) {
  const { derived, uploads, busy, upload, focusNo, exportUrl, judge } = ctx;
  const { staff_rows: rows, pending_count: pendingCnt, internal, work, degree } = derived.inx;
  const advisor = derived.inx.advisor ?? [];
  // api 재시작 전 응답에는 없음. 그때는 저장이 거절되므로 불일치 확인 칸을 그리지 않음
  const advisorCnt = derived.inx.advisor_counts;
  const ai = derived.inx.degree_ai;
  const aiCnt = derived.inx.degree_ai_counts;
  const aiShown = (ai ?? []).filter((d) => d.relation !== "different");
  const aiHead = (
    <tr>
      <th className="kw" style={{ width: 116, minWidth: 116 }}>수험번호</th>
      <th className="kw" style={{ width: 80, minWidth: 80 }}>성명</th>
      <th className="kw">내부직원</th>
      <th className="kw">학위</th>
      <th className="ai-sch">학교</th>
      <th className="kw">지도교수</th>
      <th className="ai-major">지원자 학과(전공)</th>
      <th className="ai-major">내부직원 학과(전공)</th>
      <th style={{ width: 112 }}>AI 비교 결과</th>
      <th className="ai-why">근거</th>
      <th style={{ width: 92 }}>담당자 판정</th>
    </tr>
  );
  const fcls = (no: string) => (focusNo === no ? "focus" : undefined);
  // 2년 판정이 없는 줄. cands 는 서버가 읽은 연구 목록에서 과제명이 같지 않은 줄에만 붙음(빈 목록 포함, derive.py).
  // 없거나 후보를 확정했으면 대조는 됐고 연구 종료일만 빈 것이라 빈 칸
  const noFlag = (f: (typeof internal)[number]) =>
    !uploads.inx ? "연구 목록 업로드 후 자동 계산" : !f.cands || f.picked ? null : f.cands.length ? "후보 확정 후 자동 계산" : "연구 목록에서 과제명을 찾지 못함";
  const noFlagCell = (f: (typeof internal)[number]) => {
    const t = noFlag(f);
    return t ? <span className="no2">{t}</span> : <Dash v={null} />;
  };
  const pf = useColFilter(internal, (f) => f.id, {
    no: { get: (f) => f.no, sort: true },
    from: { get: (f) => f.from, sort: true },
    to: { get: (f) => f.to, sort: true },
    pi: { get: (f) => f.pi, filter: true },
    s: { get: (f) => f.s, sort: true },
    e: { get: (f) => f.e, sort: true },
    ap: { get: (f) => f.ap, filter: true },
    y2: { get: (f) => (f.flag ? y2Word(f.flag === "yes") : noFlag(f)), filter: true },
  });
  const wf = useColFilter(work, (w) => w.id, {
    no: { get: (w) => w.no, sort: true },
    dept: { get: (w) => w.dept, filter: true },
    from: { get: (w) => w.from, sort: true },
    to: { get: (w) => w.to, sort: true },
    hd: { get: (w) => w.hd, filter: true },
    up: { get: (w) => w.up, filter: true },
    y2: { get: (w) => y2Word(w.within2y, w.to), filter: true },
  });
  const df = useColFilter(degree, (d) => d.id, {
    no: { get: (d) => d.no, sort: true },
    deg: { get: (d) => d.deg, filter: true },
    school: { get: (d) => d.school, filter: true },
    how: { get: (d) => (d.ai_confirmed ? "AI 비교 후 담당자 확정" : "학교·학과·지도교수 일치"), filter: true },
  });

  return (
    <>
      <div className="panel">
        <header>
          <h2>내부 제척위원 전체 목록</h2>
          <div className="hdtools">
            <span className="hint">
              내부 제척위원 {rows.length}명{pendingCnt ? ` · 확인 자료 미업로드 ${pendingCnt}건` : ""}
            </span>
            <XBtn href={exportUrl("inx-staff")} title="전체 엑셀 다운로드" />
            <XBtn href={exportUrl("inx-staff-v")} cap="제척" title="제척위원 엑셀 다운로드" />
          </div>
        </header>
        <div className="tblwrap">
          <table className="dtable">
            <thead>
              <tr>
                <th style={{ width: 90 }}>이름</th>
                <th style={{ width: 110 }}>직급/직위</th>
                <th style={{ width: 200 }}>소속부서명</th>
                <th style={{ width: 260 }}>제척사유</th>
                <th style={{ minWidth: 320 }}>관련 수험번호</th>
              </tr>
            </thead>
            <tbody>
              {rows.length ? (
                rows.map((r) => (
                  <tr key={r.name}>
                    <td className="nm">{r.name}</td>
                    <td>{r.title}</td>
                    <td>{r.dept}</td>
                    <td>{r.reasons.join(DOT)}</td>
                    <td>
                      <div className="nos">
                        {r.nos.map((n) => (
                          <span className="chip mono" key={n}>
                            {shownNo(n)}
                          </span>
                        ))}
                        <span className="hint">{r.nos.length}명</span>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="no2">
                    내부 제척위원이 없습니다. 연구 목록·인사기록 파일을 업로드하면 산출됩니다.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="panel">
        <header>
          <h2>참여과제 연구책임자</h2>
          <div className="hdtools">
            {pf.note ?? <span className="hint">시스템 추출 {internal.length}건</span>}
            <UpBtn kind="inx" label="연구 목록 파일 업로드" fileName={uploads.inx?.file_name} busy={busy === "up:inx"} onPick={upload} />
            <a className="tpl-link" style={{ marginTop: 0 }} href="/templates/연구 목록 양식.xlsx" download="연구 목록 양식.xlsx">
              양식 다운로드
            </a>
            <XBtn href={exportUrl("inx")} title="전체 엑셀 다운로드" />
            <XBtn href={exportUrl("inx-v")} cap="제척" title="제척위원 엑셀 다운로드" />
          </div>
        </header>
        <UpWarn list={uploads.inx?.warnings} />
        <div className="tblwrap">
          <table className="dtable hwrap">
            <thead>
              <tr>
                <th className="grp" colSpan={5}>
                  지원자 정보
                </th>
                <th className="grp in" colSpan={5}>
                  내부 확인 항목
                </th>
              </tr>
              <tr>
                <th style={{ width: 116, minWidth: 116 }}>{pf.head("no", "수험번호")}</th>
                <th style={{ width: 80, minWidth: 80 }}>지원자 성명</th>
                <th style={{ width: "19%" }}>참여과제(실적)명</th>
                <th style={{ width: "9%" }}>{pf.head("from", "참여 시작일")}</th>
                <th style={{ width: "9%" }}>{pf.head("to", "참여 종료일")}</th>
                <th>{pf.head("pi", "연구책임자")}</th>
                <th>{pf.head("s", "연구 시작일")}</th>
                <th>{pf.head("e", "연구 종료일")}</th>
                <th>{pf.head("ap", "상급결재권자")}</th>
                <th>{pf.head("y2", "2년 기준 여부")}</th>
              </tr>
            </thead>
            <tbody>
              {pf.shown.map((f) => {
                const merged = !(f.pi || f.s || f.e || f.ap || f.flag);
                const cands = !!f.cands?.length && (
                  <div className="grid gap-1 mt-2">
                    <span className="hint">비슷한 과제명 후보</span>
                    {f.cands.map((c) => (
                      <div className="fcell cand" key={c.id}>
                        <span className="fname2">
                          {c.project}
                          {c.pi ? `${DOT}${c.pi}` : ""}
                        </span>
                        <div className="jbtns">
                          <button
                            type="button"
                            className="jbtn c"
                            aria-pressed={f.picked === c.id}
                            disabled={busy === `proj:${f.id}`}
                            onClick={() => void judge("proj", f.id, f.picked === c.id ? null : c.id)}
                          >
                            확정
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                );
                return (
                <tr key={f.id} data-no={f.no} className={fcls(f.no)}>
                  <td className="mono">{shownNo(f.no)}</td>
                  <td className="nm">{f.name}</td>
                  <td>
                    {f.project}
                    {f.lead && <div className="hint">과제책임자 {f.lead}</div>}
                    {/* 다섯 칸을 합친 줄은 후보를 그 넓은 칸에 둠 */}
                    {!merged && cands}
                  </td>
                  <td className="mono">
                    <Dash v={f.from} />
                  </td>
                  <td className="mono">
                    <Dash v={f.to} />
                  </td>
                  {/* 연구 목록에서 아무것도 못 찾은 줄은 다섯 칸을 합쳐 안내를 한 번만 */}
                  {!merged ? (
                    <>
                      <td className="nm">
                        <Dash v={f.pi} />
                      </td>
                      <td className="mono">
                        <Dash v={f.s} />
                      </td>
                      <td className="mono">
                        <Dash v={f.e} />
                      </td>
                      <td>
                        <Dash v={f.ap} />
                      </td>
                      <td>{f.flag ? <Y2 yes={f.flag === "yes"} /> : noFlagCell(f)}</td>
                    </>
                  ) : (
                    <td colSpan={5} style={cands ? { verticalAlign: "top" } : undefined}>
                      {noFlagCell(f)}
                      {cands}
                    </td>
                  )}
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="panel">
        <header>
          <h2>소속(상위)부서장</h2>
          <div className="hdtools">
            {wf.note ?? (
              <span className="hint">
                {STEPI} 근무 이력 {work.length}건
              </span>
            )}
            <UpBtn kind="work" label="인사기록 파일 업로드" fileName={uploads.work?.file_name} busy={busy === "up:work"} onPick={upload} />
            <a className="tpl-link" style={{ marginTop: 0 }} href="/templates/인사기록 양식.xlsx" download="인사기록 양식.xlsx">
              양식 다운로드
            </a>
            <XBtn href={exportUrl("work")} title="전체 엑셀 다운로드" />
            <XBtn href={exportUrl("work-v")} cap="제척" title="제척위원 엑셀 다운로드" />
          </div>
        </header>
        <UpWarn list={uploads.work?.warnings} />
        <div className="tblwrap">
          <table className="dtable">
            <thead>
              <tr>
                <th className="grp" colSpan={5}>
                  근무 이력
                </th>
                <th className="grp in" colSpan={3}>
                  확인 항목
                </th>
              </tr>
              <tr>
                <th style={{ width: 116, minWidth: 116 }}>{wf.head("no", "수험번호")}</th>
                <th style={{ width: 80, minWidth: 80 }}>지원자 성명</th>
                <th style={{ width: "19%" }}>{wf.head("dept", "근무부서명")}</th>
                <th style={{ width: "9%" }}>{wf.head("from", "근무 시작일")}</th>
                <th style={{ width: "9%" }}>{wf.head("to", "근무 종료일")}</th>
                <th>{wf.head("hd", "부서장")}</th>
                <th>{wf.head("up", "상위부서장")}</th>
                <th>{wf.head("y2", "2년 이내 여부")}</th>
              </tr>
            </thead>
            <tbody>
              {wf.shown.map((w) => (
                <tr key={w.id} data-no={w.no} className={fcls(w.no)}>
                  <td className="mono">{shownNo(w.no)}</td>
                  <td className="nm">{w.name}</td>
                  <td>{w.dept}</td>
                  <td className="mono">
                    <Dash v={w.from} />
                  </td>
                  <td className="mono">
                    <Dash v={w.to} />
                  </td>
                  <td>
                    <Dash v={w.hd} />
                  </td>
                  <td>
                    <Dash v={w.up} />
                  </td>
                  <td>
                    <Y2 yes={w.within2y} to={w.to} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="panel">
        <header>
          <h2>학위별 동일학력</h2>
          <div className="hdtools">
            {df.note ?? <span className="hint">
              3개 항목 모두 일치 {degree.filter((d) => !d.ai_confirmed).length}건
              {degree.some((d) => d.ai_confirmed) && <> · AI 비교 후 담당자 확정 {degree.filter((d) => d.ai_confirmed).length}건</>}
            </span>}
            <XBtn href={exportUrl("degree")} title="전체 엑셀 다운로드" />
            <XBtn href={exportUrl("degree-v")} cap="제척" title="제척위원 엑셀 다운로드" />
          </div>
        </header>
        <div className="tblwrap">
          <table className="dtable">
            <thead>
              <tr>
                <th className="grp" colSpan={6}>
                  지원자
                </th>
                <th className="grp in" colSpan={4}>
                  일치 내부직원
                </th>
                <th style={{ width: 150 }}>판정</th>
              </tr>
              <tr>
                <th style={{ width: 116, minWidth: 116 }}>{df.head("no", "수험번호")}</th>
                <th style={{ width: 80, minWidth: 80 }}>성명</th>
                <th style={{ width: 72 }}>{df.head("deg", "학위")}</th>
                <th style={{ minWidth: 92 }}>{df.head("school", "학교")}</th>
                <th style={{ minWidth: 92 }}>학과(전공)</th>
                <th style={{ width: 84 }}>지도교수</th>
                <th style={{ width: 84 }}>성명</th>
                <th style={{ minWidth: 92 }}>학교</th>
                <th style={{ minWidth: 92 }}>학과(전공)</th>
                <th style={{ width: 60 }}>학위</th>
                <th style={{ width: 150 }}>{df.head("how", "일치 항목")}</th>
              </tr>
            </thead>
            <tbody>
              {df.shown.map((d) => (
                <tr key={d.id} data-no={d.no} className={fcls(d.no)}>
                  <td className="mono">{shownNo(d.no)}</td>
                  <td className="nm">{d.name}</td>
                  <td>{d.deg}</td>
                  <td>{d.school}</td>
                  <td style={{ whiteSpace: "pre-line" }}>{d.major}</td>
                  <td>{d.prof}</td>
                  <td className="nm">{d.staff}</td>
                  {/* 12/7 기관 요청: 소속부서 대신 학교·학과(전공). 12/9 전 검토는 직원 학교가 없어 지원자 학교(같은 학교끼리만 일치),
                      학과는 일치 근거에 남은 직원 전공명으로 보임 */}
                  <td>{d.staffSchool || d.school}</td>
                  <td style={{ whiteSpace: "pre-line" }}>{d.staffMajor || d.major_match?.staff_major || "-"}</td>
                  <td>{d.staffDeg}</td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <span className="yes2">{d.ai_confirmed ? "AI 비교 후 담당자 확정" : "학교·학과·지도교수 일치"}</span>
                  </td>
                </tr>
              ))}
              {!degree.length && (
                <tr>
                  <td colSpan={11} className="no2">
                    학위별 동일학력 지원자가 없습니다.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {ai && (
        <div className="panel">
          <header>
            <h2>전공명 AI 비교</h2>
            <div className="hdtools">
              <span className="hint">
                동일학력 후보 {aiCnt?.equivalent_expression ?? 0}건 · 검토 필요 {aiCnt?.related_uncertain ?? 0}건 · 판단 불가 {aiCnt?.unknown ?? 0}건 · 다른 전공{" "}
                {aiCnt?.different ?? 0}건
              </span>
              <XBtn href={exportUrl("degree-ai")} title="전체 엑셀 다운로드" />
            </div>
          </header>
          <div className="tblwrap">
            <table className="dtable fit">
              <thead>{aiHead}</thead>
              <tbody>
                {aiShown.length ? (
                  aiShown.map((d) => <AiRow key={d.id} d={d} cls={fcls(d.no)} judge={judge} busy={busy} />)
                ) : (
                  <tr>
                    <td colSpan={11} className="no2">
                      확인이 필요한 AI 비교 결과가 없습니다.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="panel">
        <header>
          <h2>지도교수</h2>
          <div className="hdtools">
            <span className="hint">
              지원자 지도교수가 내부직원 {advisorCnt?.hit ?? advisor.length}건{advisorCnt?.dismissed ? ` · 불일치 확인 ${advisorCnt.dismissed}건` : ""}
            </span>
          </div>
        </header>
        <div className="tblwrap">
          <table className="dtable">
            <thead>
              <tr>
                <th style={{ width: 116, minWidth: 116 }}>수험번호</th>
                <th style={{ width: 80, minWidth: 80 }}>성명</th>
                <th style={{ width: 120 }}>지원자 지도교수</th>
                <th style={{ width: 120 }}>일치 내부직원</th>
                <th>일치 항목</th>
                {advisorCnt && <th style={{ width: 120 }}>담당자 판정</th>}
              </tr>
            </thead>
            <tbody>
              {advisor.length ? (
                advisor.map((a) => (
                  <tr key={a.id} data-no={a.no} className={fcls(a.no)}>
                    <td className="mono">{shownNo(a.no)}</td>
                    <td className="nm">{a.name}</td>
                    <td>
                      {a.advisor}
                      {a.advSchoolDeg && <div className="hint">{a.advSchoolDeg}</div>}
                    </td>
                    <td className="nm">
                      {a.advisor}
                      {a.staffTitleDept && (
                        <div className="hint" style={{ fontWeight: 400, whiteSpace: "normal" }}>{a.staffTitleDept}</div>
                      )}
                    </td>
                    <td style={{ whiteSpace: "nowrap" }}>
                      <span className={a.verdict === "dismiss" ? "no2" : "yes2"}>지도교수 성명이 제척 기준 정보의 내부위원과 일치</span>
                    </td>
                    {advisorCnt && (
                      <td>
                        <button
                          type="button"
                          className="jbtn d"
                          aria-pressed={a.verdict === "dismiss"}
                          disabled={busy === `advisor:${a.id}`}
                          onClick={() => void judge("advisor", a.id, a.verdict === "dismiss" ? null : "dismiss")}
                        >
                          불일치 확인
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="no2">
                    지도교수가 내부직원인 지원자가 없습니다.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
