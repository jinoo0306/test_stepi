"use client";

import { useState } from "react";
import type { PrelimEssayItem } from "@/lib/api";
import { BLABEL, DOT, Fold, Undecided, XBtn, shownNo } from "./parts";
import { useColFilter } from "./col-filter";
import type { Ctx } from "./result-view";

export default function EssayTab({ ctx }: { ctx: Ctx }) {
  const { data, derived, verdicts, busy, judge, focusNo, exportUrl } = ctx;
  const kpi = derived.summary_fixed.kpi;
  const [picked, setPicked] = useState<string[]>([]);
  // 서버 집계(derive.py)와 같게: 목록에 없는 유형은 기타로 셈
  const known = kpi.essay_by_type.map(([t]) => t);
  const typesOf = (b: PrelimEssayItem) =>
    (b.types?.length ? b.types : [b.type]).map((t) => (known.includes(t) ? t : "기타"));
  const essay = picked.length
    ? data.view.essay.filter((b) => typesOf(b).some((t) => picked.includes(t)))
    : data.view.essay;
  const people = derived.summary_fixed.people_matrix.filter(
    (p) => p.essay > 0 && (!picked.length || essay.some((b) => b.no === p.no)),
  );
  const toggle = (t: string) => setPicked((s) => (s.includes(t) ? s.filter((x) => x !== t) : [...s, t]));
  const cur = (id: string) => verdicts.essay[id]?.value;
  // 위배 항목은 위 점검 유형으로 거르므로 열 메뉴를 두지 않음
  const t = useColFilter(essay, (b) => b.id, {
    no: { get: (b) => b.no, sort: true },
    item: { get: (b) => b.item, filter: true },
    dec: { get: (b) => BLABEL[cur(b.id) ?? ""] ?? "미판정", filter: true },
  });

  const decButtons = (id: string) => {
    const c = cur(id);
    const waiting = busy === `essay:${id}`;
    const btn = (val: "confirm" | "dismiss" | "hold", cls: string) => (
      <button
        className={`btn ${cls} sm`}
        type="button"
        aria-pressed={c === val}
        disabled={waiting}
        onClick={() => judge("essay", id, c === val ? null : val)}
      >
        {BLABEL[val]}
      </button>
    );
    return (
      <div className="dec">
        {btn("confirm", "c")}
        {btn("dismiss", "d")}
        {btn("hold", "h")}
        <span className="now">
          {c ? (
            <>
              처리됨: <b style={{ color: "var(--ink)" }}>{BLABEL[c]}</b> · 같은 버튼을 다시 누르면 취소됩니다.
            </>
          ) : (
            "미판정"
          )}
        </span>
      </div>
    );
  };

  return (
    <>
      <div className="guide">
        <b>점검 유형</b>
        <div className="ref-chips essay-types" role="group" aria-label="점검 유형 필터">
          {kpi.essay_by_type
            .filter(([t, n]) => t !== "기타" || n > 0)
            .map(([t, n]) => (
              <button key={t} type="button" aria-pressed={picked.includes(t)} disabled={!n} onClick={() => toggle(t)}>
                {t} <span>{n}</span>
              </button>
            ))}
        </div>
        {picked.length > 0 && (
          <span className="essay-on">
            {known.filter((t) => picked.includes(t)).join(DOT)}만 표시 중 ·{" "}
            <button type="button" onClick={() => setPicked([])}>
              전체 보기
            </button>
          </span>
        )}
      </div>

      <div className="panel">
        <header>
          <h2>검토 결과 요약표</h2>
          <div className="hdtools">
            {t.note ?? <span className="hint">{picked.length ? `${essay.length}건` : `${kpi.essay_total}건`}</span>}
            <XBtn href={exportUrl("essay")} title="전체 엑셀 다운로드" />
            <XBtn href={exportUrl("essay-v")} cap="위배" title="위배 확정 엑셀 다운로드" />
          </div>
        </header>
        <div className="tblwrap">
          <table className="dtable">
            <thead>
              <tr>
                <th style={{ width: 100 }}>{t.head("no", "수험번호")}</th>
                <th style={{ width: 100 }}>위배 항목</th>
                <th>위배 단어</th>
                <th style={{ width: 160 }}>{t.head("item", "자기소개서 항목")}</th>
                <th style={{ width: 100 }}>{t.head("dec", "판정")}</th>
              </tr>
            </thead>
            <tbody>
              {t.shown.map((b) => {
                const d = cur(b.id);
                return (
                  <tr key={b.id}>
                    <td className="mono">{shownNo(b.no)}</td>
                    <td>{b.type.replaceAll(" · ", DOT)}</td>
                    <td>
                      <mark>{b.hit}</mark>
                    </td>
                    <td>{b.item}</td>
                    <td>{d ? BLABEL[d] : <Undecided no={b.no} />}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <Fold title="지원자별 상세 내역" hint={`지원자 ${people.length}명`} open={!!focusNo}>
      <div className="bcards">
        {people.map((p) => {
          const mine = essay.filter((b) => b.no === p.no);
          // 거르는 중이면 왼쪽 위배 유형·건수도 켜진 유형만 셈
          const types = (picked.length
            ? mine.flatMap(typesOf).filter((t) => picked.includes(t))
            : mine.flatMap((b) => b.types ?? [b.type])
          ).filter((t, i, a) => a.indexOf(t) === i);
          return (
            <article className={`bcard ${p.essay_done ? "done" : ""} ${focusNo === p.no ? "focus" : ""}`} data-no={p.no} key={p.no}>
              <div className="b-side">
                <h3>
                  <span className="mono">{shownNo(p.no)}</span>
                  <small>{p.name}</small>
                </h3>
                <div className="b-type">
                  위배 유형<b>{types.join(DOT)}</b>
                </div>
                <div className="b-type">
                  위배 건수<span style={{ fontSize: 14, color: "var(--ink)" }}>{picked.length ? mine.length : p.essay}건</span>
                </div>
              </div>
              <div className="b-main">
                {mine.map((b) => (
                  <div className="vblock" key={b.id}>
                    <div className="vhead">
                      <b>{b.item}</b>
                      {b.itemName && <span className="pill" style={{ height: "auto", minHeight: 22, whiteSpace: "normal" }}>{b.itemName}</span>}
                      <span className="tag hard">{b.type}</span>
                    </div>
                    <blockquote className="quote">
                      <span className="q-label">{b.item} 내 원문</span>
                      {b.before.startsWith("…") ? "" : "…"}
                      {b.before}
                      <mark>{b.hit}</mark>
                      {b.after}
                    </blockquote>
                    <div className="reason">
                      <span>위배 사유</span>
                      <p style={{ whiteSpace: "pre-line" }}>{b.why}</p>
                    </div>
                    {decButtons(b.id)}
                  </div>
                ))}
              </div>
            </article>
          );
        })}
      </div>
      </Fold>
    </>
  );
}
