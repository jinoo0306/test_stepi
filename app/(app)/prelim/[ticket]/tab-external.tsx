"use client";

import type { PrelimCommittee, PrelimOrgRow } from "@/lib/api";
import { formatStamp } from "@/lib/format-date";
import { Dash, Fold, OUT_STAGES, STAGES, XBtn, Y2, shownNo, y2Word } from "./parts";
import { useColFilter } from "./col-filter";
import type { Ctx } from "./result-view";

function AdvisorTag({ c }: { c: PrelimCommittee }) {
  return (
    <span className="srcpills">
      {(c.reasons ?? [])
        .filter((r) => r.startsWith("지원자 지도교수"))
        .map((r) => (
          <span className="pill srcpill src-prev" key={r}>
            {r}
          </span>
        ))}
    </span>
  );
}

/** 제척 외부위원명·외부위원 목록표가 같은 칸 비율을 쓰게 한 곳에 둠 */
function ComHead() {
  return (
    <thead>
      <tr>
        <th style={{ width: "29%" }}>섭외 회차</th>
        <th style={{ width: "8%" }}>성명</th>
        <th>소속</th>
        <th style={{ width: "14%" }}>직급/직위</th>
        <th style={{ width: "15%" }}>구분</th>
      </tr>
    </thead>
  );
}

function OrgTable({ rows }: { rows: PrelimOrgRow[] }) {
  return (
    <div className="tblwrap">
      <table className="dtable">
        <thead>
          <tr>
            <th>제척대상 기관명</th>
            {/* 둘로 나눈 좁은 표에서도 머리글이 두 줄로 꺾이지 않게 함 */}
            <th style={{ width: 90, whiteSpace: "nowrap" }}>지원자 수</th>
            <th style={{ width: 90, whiteSpace: "nowrap" }}>경력 건수</th>
            <th style={{ width: 110, whiteSpace: "nowrap" }}>2년 이내 건수</th>
          </tr>
        </thead>
        <tbody>
          {rows.length ? (
            rows.map((r) => (
              <tr key={r.org}>
                <td className="nm">{r.org}</td>
                <td className="mono">{r.people}명</td>
                <td className="mono">{r.count}건</td>
                <td className="mono">{r.within}건</td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={4} className="no2">
                이 전형에 남아 있는 지원자 중 2년 이내 재직 이력이 있는 외부 경력기관이 없습니다.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

const ORG_KINDS = ["NRC", "NST"];
const STAGE_ORDER: Record<string, number> = { 서류: 0, 필기: 1, 면접: 2 };

/** 섭외 회차(날짜·공고·직군·고용형태·전형)마다 맨 앞 '섭외 회차' 칸을 합쳐 그 회차 위원을 나열. 최근 날짜 먼저, 날짜가 없는 옛 명단은 뒤에 */
function ComGroups({ list }: { list: PrelimCommittee[] }) {
  const groups = new Map<string, { label: string; date: string; stage: string; rest: string; order: number; people: { c: PrelimCommittee; title: string }[] }>();
  for (const c of list) {
    // 날짜를 싣기 전 API 응답이면 공고·직군(src)만
    const rounds: NonNullable<PrelimCommittee["rounds"]> = c.rounds ?? c.src.map((s) => ({ date: null, recruitment: s, job_group: null, employment: null, stage: null }));
    for (const r of rounds) {
      const head = [r.recruitment, r.job_group].filter(Boolean).join(" ");
      const rest = head + (r.employment ? `(${r.employment})` : "");
      const label = [r.date, rest, r.stage].filter(Boolean).join(" · ") || "섭외 심사위원";
      const g = groups.get(label) ?? { label, date: r.date ?? "", stage: r.stage ?? "", rest, order: STAGE_ORDER[r.stage ?? ""] ?? 3, people: [] };
      // 직급은 그 회차에 적힌 값
      if (!g.people.some((p) => p.c === c)) g.people.push({ c, title: r.title || c.title });
      groups.set(label, g);
    }
  }
  const sorted = [...groups.values()].sort(
    (a, b) => b.date.localeCompare(a.date) || b.rest.localeCompare(a.rest) || a.order - b.order,
  );
  return sorted.map((g) => {
    const top = [formatStamp(g.date), g.stage].filter(Boolean).join(" ");
    return (
    <tbody key={g.label}>
      {g.people.map(({ c, title }, i) => (
        <tr key={`${c.name}|${c.org}`}>
          {i === 0 && (
            <th className="rhead" rowSpan={g.people.length} scope="rowgroup">
              <b>{top || g.rest || "섭외 심사위원"}</b>
              {top && g.rest && <span className="hint">{g.rest}</span>}
            </th>
          )}
          <td className="nm">{c.name}</td>
          <td>{c.org}</td>
          <td>{title}</td>
          <td>
            <AdvisorTag c={c} />
          </td>
        </tr>
      ))}
    </tbody>
    );
  });
}

export default function ExternalTab({ ctx }: { ctx: Ctx }) {
  const { derived, stage, setStage, busy, judge, verdicts, focusNo, exportUrl } = ctx;
  const cur = derived.exx[stage];
  const limitedRows = cur.limited_org_rows;
  // 계열을 모르는 기관이 하나라도 있으면(api 재시작 전 응답, 기준 정보에서 지운 기관) 나누지 않고 한 표로
  const byKind = limitedRows.length > 0 && limitedRows.every((r) => ORG_KINDS.includes(r.kind ?? ""));
  const restricted = cur.restricted_committee;
  const com = derived.summary_fixed.committee_list;
  const uploaded = com.length > 0;
  const dropped = derived.summary_fixed.dropped_count;
  const detail = derived.exx_detail;
  const advisor = derived.exx_advisor ?? [];
  // 전형 결과 칸이 지원자 줄을 세로로 합치므로 정렬은 수험번호만(다른 열로 섞으면 합친 칸이 깨짐)
  const ef = useColFilter(detail, (f) => f.id, {
    no: { get: (f) => f.no, sort: true },
    org: { get: (f) => f.org, filter: true },
    y2: { get: (f) => y2Word(f.within2y, f.to), filter: true },
    out: { get: (f) => (verdicts.out[f.no]?.value ? `${verdicts.out[f.no]?.value} 탈락` : "미선택"), filter: true },
  });
  const shownDetail = ef.shown;

  return (
    <>
      <div className="panel">
        <header>
          <h2>외부위원 및 기관 목록</h2>
          <div className="hdtools">
            <div className="stageseg" aria-label="전형 선택">
              {STAGES.map((st) => (
                <button type="button" key={st} aria-pressed={stage === st} onClick={() => setStage(st)}>
                  {st}전형
                </button>
              ))}
            </div>
            <XBtn href={exportUrl("exx-org")} title="제척 외부기관·위원 총괄 엑셀 다운로드" />
          </div>
        </header>
        {!!dropped && (
          <div className="guide" style={{ background: "#fff", borderBottom: "1px solid var(--line)" }}>
            <span className="hint">
              탈락 처리 {dropped}명{cur.gone_orgs.length ? ` · 이 전형에서 제외된 기관: ${cur.gone_orgs.join(", ")}` : ""}
            </span>
          </div>
        )}
        <div className="two" style={{ padding: "20px 0 0", alignItems: "start", gridTemplateColumns: "minmax(0,1fr)" }}>
          <div>
            <div className="hint" style={{ margin: "0 24px 8px" }}>
              <b style={{ color: "var(--ink)" }}>제척대상 기관명</b> {cur.limited_org_count}개
            </div>
            {byKind ? (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 24, alignItems: "start" }}>
                {ORG_KINDS.map((k) => {
                  const rows = limitedRows.filter((r) => r.kind === k);
                  return (
                    <div key={k}>
                      <div className="hint" style={{ margin: "0 24px 8px" }}>
                        <b style={{ color: "var(--ink)" }}>{k}</b> {rows.length}개
                      </div>
                      {rows.length > 0 && <OrgTable rows={rows} />}
                    </div>
                  );
                })}
              </div>
            ) : (
              <OrgTable rows={limitedRows} />
            )}
          </div>
          <div>
            <div className="hint" style={{ margin: "0 24px 8px" }}>
              <b style={{ color: "var(--ink)" }}>제척 외부위원명</b>{" "}
              <span title="직전공고·동일직군 최근공고에 섭외된 위원은 모두 제척 외부위원입니다. 화면에서는 선택한 섭외 회차의 위원(선택하지 않으면 전원)을 이 위원으로 봅니다.">
                직전·동일직군(최근)
              </span>{" "}
              {restricted.length}명
            </div>
            <div className="tblwrap">
              <table className="dtable">
                <ComHead />
                {restricted.length ? (
                  <ComGroups list={restricted} />
                ) : (
                  <tbody>
                    <tr>
                      <td colSpan={5} className="no2">
                        제척 기준 정보에 등록된 섭외 심사위원이 없습니다
                      </td>
                    </tr>
                  </tbody>
                )}
              </table>
            </div>
          </div>
        </div>
      </div>

      <div className="panel">
        <header>
          <h2>외부심사위원 풀 내 지도교수 경험</h2>
          <div className="hdtools">
            <span className="hint">제척 {advisor.length}건</span>
          </div>
        </header>
        <div className="tblwrap">
          <table className="dtable">
            <thead>
              <tr>
                <th style={{ width: 116, minWidth: 116 }}>수험번호</th>
                <th style={{ width: 80, minWidth: 80 }}>성명</th>
                <th style={{ width: 120 }}>지원자 지도교수</th>
                <th>일치 항목</th>
              </tr>
            </thead>
            <tbody>
              {advisor.length ? (
                advisor.map((a) => (
                  <tr key={a.id} data-no={a.no} className={focusNo === a.no ? "focus" : undefined}>
                    <td className="mono">{shownNo(a.no)}</td>
                    <td className="nm">{a.name}</td>
                    <td className="nm yes2">{a.advisor}</td>
                    <td>지도교수 성명이 제척 기준 정보의 섭외 심사위원과 일치</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4} className="no2">
                    지도교수가 섭외 심사위원 목록에 있는 지원자가 없습니다.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="panel">
        <header>
          <h2>외부위원 목록표</h2>
          <div className="hdtools">
            <span className="hint">
              {uploaded
                ? `제척 기준 정보 위원 ${com.length}명 · 제척 ${restricted.length}명`
                : "제척 기준 정보에 등록된 섭외 심사위원이 없습니다"}
            </span>
            <XBtn href={exportUrl("exx-com")} title="외부위원 목록 엑셀 다운로드" />
          </div>
        </header>
        {uploaded ? (
          <div className="tblwrap">
            <table className="dtable">
              <ComHead />
              <ComGroups list={restricted} />
            </table>
          </div>
        ) : (
          <div className="empty">
            제척 기준 정보 화면에서 섭외 심사위원을 등록하면 외부위원 목록표와 제척 외부위원이 표시됩니다.
          </div>
        )}
      </div>

      <Fold
        title="지원자별 상세 내역"
        hint={ef.note ?? `${detail.length}건`}
        open={!!focusNo}
        tools={
          <>
            <XBtn href={exportUrl("exx")} title="전체 엑셀 다운로드" />
            <XBtn href={exportUrl("exx-v")} cap="제척" title="2년 이내 해당자 엑셀 다운로드" />
          </>
        }
      >
        <div className="tblwrap">
          <table className="dtable">
            <thead>
              <tr>
                <th style={{ width: 116, minWidth: 116 }}>{ef.head("no", "수험번호")}</th>
                <th style={{ width: 80, minWidth: 80 }}>지원자 성명</th>
                <th>{ef.head("org", "경력기관명")}</th>
                <th style={{ width: 104 }}>근무 시작일</th>
                <th style={{ width: 104 }}>근무 종료일</th>
                <th style={{ width: 170 }}>{ef.head("y2", "평가기준일 2년 이내 여부")}</th>
                <th style={{ width: 170 }}>{ef.head("out", "전형 결과")}</th>
              </tr>
            </thead>
            <tbody>
              {shownDetail.map((f, i) => {
                const out = verdicts.out[f.no]?.value;
                // 거르면 지원자 줄 수가 바뀌므로 합친 칸을 보이는 줄로 다시 셈
                const first = shownDetail[i - 1]?.no !== f.no;
                let span = 1;
                while (shownDetail[i + span]?.no === f.no) span++;
                // 한 지원자의 여러 줄은 전형 결과 칸이 세로로 합쳐져 있어, 줄마다 테두리를 치지 않고 묶음 전체를 한 상자로 강조함
                const focused = focusNo === f.no;
                const last = shownDetail[i + 1]?.no !== f.no;
                const cls =
                  [f.out ? "dropped" : "", focused ? "gfocus" : "", focused && first ? "gf-first" : "", focused && last ? "gf-last" : ""]
                    .filter(Boolean)
                    .join(" ") || undefined;
                return (
                  <tr key={f.id} data-no={f.no} className={cls}>
                    <td className="mono">{shownNo(f.no)}</td>
                    <td className="nm">{f.name}</td>
                    <td>{f.org}</td>
                    <td className="mono">
                      <Dash v={f.from} />
                    </td>
                    <td className="mono">
                      <Dash v={f.to} />
                    </td>
                    <td>
                      <Y2 yes={f.within2y} to={f.to} />
                    </td>
                    {first && (
                      <td rowSpan={span} className={focused ? "gf-span" : undefined}>
                        <div className="outbtns">
                          {OUT_STAGES.map((st) => (
                            <button
                              className="outbtn"
                              type="button"
                              key={st}
                              aria-pressed={out === st}
                              disabled={busy === `out:${f.no}`}
                              onClick={() => judge("out", f.no, out === st ? null : st)}
                            >
                              {st} 탈락
                            </button>
                          ))}
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Fold>
    </>
  );
}
