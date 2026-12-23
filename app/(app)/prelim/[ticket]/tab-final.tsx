"use client";

import { useSearchParams } from "next/navigation";
import type { PrelimFinal, PrelimFinalRow } from "@/lib/api";
import { BLABEL, XBtn, shownNo } from "./parts";
import { useColFilter } from "./col-filter";
import { FILTERS, filterOf, stOf, type Filter } from "./final-filter";
import type { Ctx } from "./result-view";

const JCLS: Record<string, string> = { confirm: "v", hold: "h", dismiss: "ok" };

/** 블라인드 최종 결과. 판정은 표시만 하고 바꾸는 곳은 자기소개서·첨부 탭임 */
export default function FinalTab({ ctx, final }: { ctx: Ctx; final: PrelimFinal }) {
  const { exportUrl, focusNo, go } = ctx;
  const filter = filterOf(useSearchParams().get("st"));
  // 새로고침·뒤로 가기 뒤에도 거른 채로 보이게 주소에 둠. 걸러 본 기록은 쌓지 않음
  const setFilter = (k: Filter) => {
    const q = new URLSearchParams(window.location.search);
    const st = stOf(k);
    if (st) q.set("st", st);
    else q.delete("st");
    window.history.replaceState(null, "", `?${q}`);
  };
  // 판정은 위 판정 필터로 거르므로 열 메뉴를 두지 않음
  const t = useColFilter(filter === "all" ? final.rows : final.rows.filter((r) => r.st === filter), (r) => r.id, {
    no: { get: (r) => r.no, sort: true },
    kind: { get: (r) => r.kind, filter: true },
    cat: { get: (r) => r.cat, filter: true },
  });
  const rows = t.shown;
  const people = new Set(rows.map((r) => r.no)).size;
  const jump = (r: PrelimFinalRow) => go(r.kind === "자기소개서" ? "essay" : "attach", { focus: r.no });

  return (
    <div className="panel">
      <header>
        <h2>검토 결과 요약표</h2>
        <div className="hdtools">
          <div className="seg2" aria-label="판정 필터">
            {FILTERS.map(([k, label]) => (
              <button key={label} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}>
                {label}
              </button>
            ))}
          </div>
          {t.note ?? (
            <span className="hint">
              {rows.length}건 · 지원자 {people}명
            </span>
          )}
          <XBtn href={exportUrl("final")} title="전체 엑셀 다운로드" />
          <XBtn href={exportUrl("final-v")} cap="위배" title="위배 확정 엑셀 다운로드" />
        </div>
      </header>
      <div className="tblwrap">
        <table className="dtable">
          <thead>
            <tr>
              <th style={{ width: 150 }}>{t.head("no", "수험번호")}</th>
              <th style={{ width: 120 }}>{t.head("kind", "구분")}</th>
              <th style={{ width: 150 }}>{t.head("cat", "위배 항목")}</th>
              <th>위배 단어</th>
              <th style={{ width: 150 }}>위치</th>
              <th className="jcol" style={{ width: 140 }}>판정</th>
            </tr>
          </thead>
          <tbody>
            {rows.length ? (
              rows.map((r) => (
                <tr
                  key={r.id}
                  data-no={r.no}
                  data-jump
                  tabIndex={0}
                  title={`${r.kind === "자기소개서" ? "자기소개서 위배" : "첨부 실적 내 위배"} 화면으로 이동`}
                  className={focusNo === r.no ? "focus" : undefined}
                  onClick={() => jump(r)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && e.target === e.currentTarget) jump(r);
                  }}
                >
                  <td className="mono">{shownNo(r.no)}</td>
                  <td>{r.kind}</td>
                  <td>{r.cat}</td>
                  <td>
                    {r.word && <mark>{r.word}</mark>}
                    {r.file && <span className="sub">{r.file}</span>}
                  </td>
                  <td>{r.where}</td>
                  <td className="jcol">
                    <span className={`jb ${JCLS[r.st] ?? ""}`}>{BLABEL[r.st] ?? "미판정"}</span>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={6} className="no2">
                  해당하는 판정이 없습니다.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="penline">
        <b>감점 대상 {final.penalty.length}명</b>
        {final.penalty.length ? (
          final.penalty.map((p) => (
            <span className="chip" key={p.no}>
              <span className="mono">{shownNo(p.no)}</span>&nbsp;위배 확정 {p.count}건
            </span>
          ))
        ) : (
          <span className="hint">아직 위배 확정된 지원자가 없습니다.</span>
        )}
        <span className="hint rest">
          위배 확정자 감점 필요 · 보류·미판정 {final.pending}건
        </span>
      </div>
    </div>
  );
}
