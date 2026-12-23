"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { DOT, XBtn, shownNo } from "./parts";
import type { Ctx, TabKey } from "./result-view";
import { PrefText } from "./tab-preference";

const CELL_TITLE: Record<string, string> = {
  essay: "자기소개서 위배",
  attach: "첨부 실적 내 위배",
  inx: "제척(내부)",
  exx: "제척(외부)",
};

export default function SummaryTab({ ctx }: { ctx: Ctx }) {
  const { derived, stage, go, exportUrl } = ctx;
  const s = derived.summary_fixed;
  const { kpi, progress } = s;
  const exCom = derived.exx[stage].restricted_committee;
  const inStaff = s.internal_staff;
  const restMissing = kpi.missing.count - kpi.missing.rows.length;
  // api 재시작 전 응답에는 감점 값이 없음
  const hasPen = !!derived.final;
  const pen = hasPen ? (kpi.penalty_people ?? 0) : null;

  const num = (n: number | null) => (n ? "num" : "num zero");
  // 가산점 증빙 검토(B안): 지원정보로 고른 대상자가 있는 검토만 칸과 열을 보임
  const prefRows = derived.pref?.read ? derived.pref.rows : null;
  // 보류는 판정 완료가 아님(서버 progress 와 같은 기준)
  const prefDone = prefRows?.filter((r) => r.verdict?.value === "grant" || r.verdict?.value === "deny").length ?? 0;

  const cell = (n: number, cls: string, no: string, tab: Exclude<TabKey, "person" | "summary">) =>
    n ? (
      <span
        className={`cell ${cls}`}
        role="button"
        tabIndex={0}
        title={`${CELL_TITLE[tab]} 화면으로 이동`}
        onClick={(e) => {
          e.stopPropagation();
          go(tab, { focus: no });
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.stopPropagation();
            go(tab, { focus: no });
          }
        }}
      >
        {n}
      </span>
    ) : (
      <span className="no2">-</span>
    );

  return (
    <>
      <section className="band">
        <div>
          <div className="big">
            확인이 필요한 지원자{" "}
            <button
              type="button"
              title="사전스크리닝 검토 해당 지원자로 이동"
              onClick={() => document.getElementById("matrix")?.scrollIntoView({ block: "start", behavior: "smooth" })}
            >
              {s.people_matrix.length}명
            </button>
          </div>
          <p>
            자기소개서 {kpi.essay_total}건 · 첨부 실적 {kpi.attach_total}건 · 제척(내부) {kpi.internal_total}건 ·
            제척(외부) {kpi.external_total}건
          </p>
        </div>
        <div className="pring">
          <div className="t">
            완료
            <b>
              {progress.done} / {progress.total}건
            </b>
          </div>
        </div>
      </section>

      <section className="kpis">
        <div className="kpi">
          <div className="k-top">
            자기소개서 위배
          </div>
          <div className={num(kpi.essay_total)}>
            {kpi.essay_total}
            <small>건 · 지원자{"\u00a0"}{kpi.essay_people}명</small>
          </div>
          <div className="chips">
            {kpi.essay_by_type
              .filter(([, n]) => n)
              .map(([t, n]) => (
                <span className="chip" key={t}>
                  {t} {n}
                </span>
              ))}
          </div>
          <button className="cta" type="button" onClick={() => go("essay")}>
            위배 구절 <ChevronRight size={14} aria-hidden="true" />
          </button>
        </div>

        <div className="kpi att">
          <div className="k-top">
            첨부 실적 내 위배
          </div>
          <div className={num(s.attach_confirmed)}>
            {s.attach_confirmed}
            <small>건 확정 · 후보{"\u00a0"}{kpi.attach_total}건</small>
          </div>
          {/* 넓은 화면에서도 두 값이 한 줄에 섞이지 않게 줄을 나눔 */}
          <div className="chips" style={{ flexDirection: "column", alignItems: "flex-start" }}>
            <div>
              판정 완료 <span className="chip">{kpi.attach_done} / {kpi.attach_total}건</span>
            </div>
            <div>
              보류·미판정 <span className="chip">{kpi.attach_total - kpi.attach_done}</span>
            </div>
          </div>
          <button className="cta" type="button" onClick={() => go("attach")}>
            실적 파일 <ChevronRight size={14} aria-hidden="true" />
          </button>
        </div>

        {prefRows && (
          <div className="kpi att">
            <div className="k-top">
              가산점 증빙 검토
            </div>
            <div className={num(prefRows.length)}>
              {prefRows.length}
              <small>명</small>
            </div>
            {/* 넓은 화면에서도 두 값이 한 줄에 섞이지 않게 줄을 나눔 */}
            <div className="chips" style={{ flexDirection: "column", alignItems: "flex-start" }}>
              <div>
                판정 완료 <span className="chip">{prefDone} / {prefRows.length}명</span>
              </div>
              <div>
                보류·미판정 <span className="chip">{prefRows.length - prefDone}</span>
              </div>
            </div>
            <button className="cta" type="button" onClick={() => go("pref")}>
              증빙 파일 <ChevronRight size={14} aria-hidden="true" />
            </button>
          </div>
        )}

        <div className="kpi">
          <div className="k-top">
            제척
          </div>
          <div className={num(kpi.internal_total + kpi.external_total)}>
            {kpi.internal_total + kpi.external_total}
            <small>건</small>
          </div>
          <div className="legend">
            <span>
              제척(외부) <b>{kpi.external_total}</b>건
            </span>
            <span>
              제척(내부) <b>{kpi.internal_total}</b>건
            </span>
          </div>
          <button className="cta" type="button" onClick={() => go("inx")}>
            제척 내역 <ChevronRight size={14} aria-hidden="true" />
          </button>
        </div>

        <div className="kpi">
          <div className="k-top">
            수험번호 누락
          </div>
          <div className={num(kpi.missing.count)}>
            {kpi.missing.count}
            <small>행</small>
          </div>
          <div className="chips">
            {kpi.missing.rows.map((r) => (
              <span className="chip" key={r}>
                {r}행
              </span>
            ))}
            {restMissing > 0 && <span>외 {restMissing}행</span>}
          </div>
          {kpi.missing.count > 0 && (
            <Link className="cta" href="/prelim/new" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}>
              파일 재업로드
            </Link>
          )}
        </div>

        {pen != null && (
          <div className="kpi">
            <div className="k-top">
              감점 대상 지원자
            </div>
            <div className={num(pen)}>
              {pen}
              <small>명</small>
            </div>
            <button className="cta" type="button" onClick={() => go("final")}>
              블라인드 최종 결과 <ChevronRight size={14} aria-hidden="true" />
            </button>
          </div>
        )}
      </section>

      <section className="sum-cols">
        <div className="panel">
          <header id="matrix">
            <h2>사전스크리닝 검토 해당 지원자</h2>
            <div className="hdtools">
              <XBtn href={exportUrl("summary")} title="전체 엑셀 다운로드" />
            </div>
          </header>
          <div className="tblwrap">
            <table className="matrix">
              <thead>
                <tr>
                  <th>지원자</th>
                  <th>자기소개서 위배</th>
                  <th>첨부 실적 위배</th>
                  {prefRows && <th>가산점</th>}
                  <th>제척(내부)</th>
                  <th>제척(외부)</th>
                  {hasPen && <th>감점</th>}
                  <th />
                </tr>
              </thead>
              <tbody>
                {s.people_matrix.map((p) => (
                  <tr
                    key={p.no}
                    data-person={p.no}
                    tabIndex={0}
                    onClick={() => go("person", { person: p.no })}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && e.target === e.currentTarget) go("person", { person: p.no });
                    }}
                  >
                    <td className="who">
                      <span className="mono">{shownNo(p.no)}</span>
                      <small>{p.name}</small>
                    </td>
                    <td>{cell(p.essay, "b", p.no, "essay")}</td>
                    <td>{cell(p.attach, "a", p.no, "attach")}</td>
                    {prefRows && (
                      <td>
                        {p.pref ? (
                          <span
                            role="button"
                            tabIndex={0}
                            title="가산점 증빙 검토 화면으로 이동"
                            onClick={(e) => {
                              e.stopPropagation();
                              go("pref", { focus: p.no });
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.stopPropagation();
                                go("pref", { focus: p.no });
                              }
                            }}
                          >
                            <PrefText value={p.pref.verdict} auto={p.pref.auto} points={p.pref.points} />
                          </span>
                        ) : (
                          <span className="no2">-</span>
                        )}
                      </td>
                    )}
                    <td>{cell(p.internal, "s", p.no, "inx")}</td>
                    <td>{cell(p.external, "h", p.no, "exx")}</td>
                    {hasPen && (
                      <td>{p.penalty ? <span className="badge red">감점 대상</span> : <span className="no2">-</span>}</td>
                    )}
                    <td className="go">
                      <ChevronRight size={18} aria-hidden="true" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="panel">
          <header>
            <h2>제척 외부기관</h2>
            {!s.org_bars.length && <span className="hint">해당 없음</span>}
          </header>
          {s.org_bars.length > 0 && (
            <div className="bars">
              {s.org_bars.map(([org, n]) => (
                <div className="bar-row" key={org}>
                  <div className="l">
                    <span>{org}</span>
                    <b>{n}명</b>
                  </div>
                </div>
              ))}
            </div>
          )}
          <header style={{ borderTop: "1px solid var(--line)" }}>
            <h2>제척 외부위원</h2>
            <span className="hint">{exCom.length ? `${exCom.length}명${DOT}${stage}전형 기준` : "등록된 섭외 심사위원 없음"}</span>
          </header>
          {exCom.length ? (
            <div className="nolist">
              {exCom.map((c) => (
                <div className="row" key={`${c.name}|${c.org}`}>
                  <span className="nm" style={{ color: "var(--ink)", fontWeight: 600 }}>
                    {c.name}
                  </span>
                  <span className="nm">{c.org}</span>
                  <span className="pj">{c.title}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty">제척 기준 정보 화면에서 섭외 심사위원을 등록하면 제척 외부위원이 표시됩니다.</div>
          )}
          <header style={{ borderTop: "1px solid var(--line)" }}>
            <h2>내부 제척위원</h2>
            <span className="hint">
              {inStaff.length
                ? `${inStaff.length}명`
                : ctx.data.files_used && !ctx.data.files_used.raw_xlsm
                  ? "해당 없음"
                  : "확인 자료 업로드 전"}
            </span>
          </header>
          {inStaff.length ? (
            <div className="nolist">
              {inStaff.map((r) => (
                <div className="row" key={r.name}>
                  <span className="nm" style={{ color: "var(--ink)", fontWeight: 600 }}>
                    {r.name}
                  </span>
                  <span className="nm">{[r.title, r.dept].filter((v) => v && v !== "-").join(DOT) || "-"}</span>
                  <span className="pj">{r.reasons.join("·")}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty">
              {ctx.data.files_used && !ctx.data.files_used.raw_xlsm
                ? "지원정보 파일을 업로드하지 않아 제척 검토를 수행하지 않았습니다."
                : "제척(내부) 화면에서 연구 목록·인사기록 파일을 업로드하면 내부 제척위원이 표시됩니다."}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
