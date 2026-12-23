"use client";

import { useState } from "react";
import { ChevronLeft } from "lucide-react";
import { BLABEL, Dash, Y2, shownNo } from "./parts";
import type { Ctx } from "./result-view";
import { Viewer, attText, attachFileUrl, attachState, langLabel, pageLabel, unreadItem } from "./tab-attach";
import { PrefCats, PrefFiles, PrefVerdict, PrefViewer, type PrefOpen } from "./tab-preference";

function Sec({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="panel">
      <header>
        <h2>{title}</h2>
      </header>
      {children}
    </div>
  );
}
const None = () => <div className="empty">해당 없음</div>;

export default function PersonView({ ctx, no }: { ctx: Ctx; no: string }) {
  const { data, derived, verdicts, go, ticket } = ctx;
  const [viewing, setViewing] = useState<{ id: string; mode: "hit" | "all" } | null>(null);
  const p = derived.summary_fixed.people_matrix.find((x) => x.no === no) ?? {
    no, name: "-", essay: 0, attach: 0, internal: 0, external: 0, essay_done: false, out: null,
  };
  const essay = data.view.essay.filter((b) => b.no === no);
  const attach = data.view.attach.filter((a) => a.no === no);
  const unread = (derived.attach_unread ?? []).filter((r) => r.no === no && r.judge);
  const notViolation = attach.filter((a) => attachState(a, verdicts.attach).value === "dismiss").length;
  const internal = derived.inx.internal.filter((f) => f.no === no);
  const external = derived.exx_detail.filter((f) => f.no === no);
  const inxHits = (derived.inx.items ?? []).filter((it) => it.no === no && it.win);
  const exOther = (derived.exx_advisor ?? [])
    .filter((a) => a.no === no)
    .map((a) => ({ id: a.id, kind: "외부심사위원 풀 내 지도교수 경험", text: a.advisor }));
  const current = viewing ? attach.find((a) => a.id === viewing.id) : null;
  const pref = derived.pref?.rows.find((r) => r.no === no);
  const [prefOpen, setPrefOpen] = useState<PrefOpen | null>(null);

  return (
    <>
      <button className="backlink" type="button" onClick={() => go("summary")}>
        <ChevronLeft size={15} aria-hidden="true" />
        요약 화면으로 이동
      </button>
      <div className="phead">
        <div>
          <div className="eyebrow">개인별 위배·제척 정리</div>
          <h2>
            <b>{shownNo(p.no)}</b> {p.name}
          </h2>
        </div>
        <div className="pstat">
          <div>
            자기소개서 위배<b>{p.essay}건</b>
          </div>
          <div>
            첨부 실적 위배<b>{p.attach}건</b>
            {notViolation > 0 && <small>위배 아님 {notViolation}건 제외</small>}
          </div>
          <div>
            제척(내부)<b>{p.internal}건</b>
          </div>
          <div>
            제척(외부)<b>{p.external}건</b>
          </div>
        </div>
      </div>

      <Sec title="자기소개서 위배">
        {essay.length ? (
          <div className="tblwrap">
            <table className="dtable">
              <thead>
                <tr>
                  <th style={{ width: 120 }}>위배 항목</th>
                  <th style={{ width: 150 }}>자기소개서 항목</th>
                  <th>위배 단어</th>
                  <th>위배 사유</th>
                  <th style={{ width: 110 }}>판정</th>
                </tr>
              </thead>
              <tbody>
                {essay.map((b) => {
                  const d = verdicts.essay[b.id]?.value;
                  return (
                    <tr key={b.id}>
                      <td>{b.type}</td>
                      <td>{b.item}</td>
                      <td>
                        <mark>{b.hit}</mark>
                      </td>
                      <td style={{ whiteSpace: "pre-line" }}>{b.why}</td>
                      <td className={d ? "" : "no2"}>{d ? BLABEL[d] : "미판정"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <None />
        )}
      </Sec>

      <Sec title="첨부 실적 내 위배">
        {attach.length || unread.length ? (
          <div className="tblwrap">
            <table className="dtable">
              <thead>
                <tr>
                  <th style={{ width: 110 }}>실적 카테고리</th>
                  <th>파일명</th>
                  <th style={{ width: 130 }}>매칭 언어</th>
                  <th style={{ width: 100 }}>매칭 페이지</th>
                  <th style={{ width: 240 }}>판정 내용</th>
                </tr>
              </thead>
              <tbody>
                {attach.map((a) => {
                  const t = attText(attachState(a, verdicts.attach));
                  return (
                    <tr key={a.id}>
                      <td>{a.cat}</td>
                      <td>
                        <div className="fcell">
                          <span className="fname2">{a.file}</span>
                          <div className="jbtns">
                            <button className="jbtn" type="button" onClick={() => setViewing({ id: a.id, mode: "hit" })}>
                              해당 페이지 보기
                            </button>
                            <button className="jbtn" type="button" onClick={() => setViewing({ id: a.id, mode: "all" })}>
                              전체 보기
                            </button>
                            <a className="jbtn" href={attachFileUrl(ticket, a.id)} style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", color: "inherit" }}>
                              다운로드
                            </a>
                          </div>
                        </div>
                      </td>
                      <td>{langLabel(a)}</td>
                      <td className="mono">{pageLabel(a)}</td>
                      <td>
                        <span className={`jtext ${t.cls}`}>{t.t}</span>
                      </td>
                    </tr>
                  );
                })}
                {unread.map((r) => {
                  const t = attText(attachState(unreadItem(r), verdicts.attach));
                  return (
                    <tr key={r.id}>
                      <td>{r.cat}</td>
                      <td>
                        <div className="fcell">
                          <span className="fname2">{r.file}</span>
                          {r.stored && (
                            <div className="jbtns">
                              <a className="jbtn" href={attachFileUrl(ticket, r.id)} style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", color: "inherit" }}>
                                다운로드
                              </a>
                            </div>
                          )}
                        </div>
                      </td>
                      <td />
                      <td>확인하지 못한 파일 · {r.why}</td>
                      <td>
                        <span className={`jtext ${t.cls}`}>{t.t}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <None />
        )}
      </Sec>

      <Sec title="제척(내부)">
        {inxHits.length > 0 && (
          <div className="tblwrap">
            <table className="dtable">
              <thead>
                <tr>
                  <th style={{ width: 150 }}>제척 구분</th>
                  <th>근거</th>
                  <th style={{ width: 200 }}>내부 제척위원</th>
                </tr>
              </thead>
              <tbody>
                {inxHits.map((it) => (
                  <tr key={it.id}>
                    <td>{it.kind}</td>
                    <td>{it.basis}</td>
                    <td className="nm">
                      {it.targets.length ? it.targets.map((t) => t.label).join(", ") : <span className="no2">파일 업로드 후 확인</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {internal.length ? (
          <div className="tblwrap">
            <table className="dtable">
              <thead>
                <tr>
                  <th>참여과제(실적)명</th>
                  <th style={{ width: 150 }}>참여 구분</th>
                  <th style={{ width: 110 }}>참여 시작일</th>
                  <th style={{ width: 110 }}>참여 종료일</th>
                  <th style={{ width: 120 }}>연구책임자</th>
                  <th style={{ width: 140 }}>2년 기준 여부</th>
                </tr>
              </thead>
              <tbody>
                {internal.map((f) => (
                  <tr key={f.id}>
                    <td>{f.project}</td>
                    <td>{f.kind}</td>
                    <td className="mono">
                      <Dash v={f.from} />
                    </td>
                    <td className="mono">
                      <Dash v={f.to} />
                    </td>
                    <td className="nm">{f.pi || "-"}</td>
                    <td>{f.flag ? <Y2 yes={f.flag === "yes"} /> : <span className="no2">연구 종료일 미입력</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : inxHits.length ? null : (
          <None />
        )}
      </Sec>

      <Sec title="제척(외부)">
        {exOther.length > 0 && (
          <div className="tblwrap">
            <table className="dtable">
              <thead>
                <tr>
                  <th style={{ width: 150 }}>제척 구분</th>
                  <th>내용</th>
                </tr>
              </thead>
              <tbody>
                {exOther.map((x) => (
                  <tr key={x.id}>
                    <td>{x.kind}</td>
                    <td className="nm">{x.text}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {external.length ? (
          <div className="tblwrap">
            <table className="dtable">
              <thead>
                <tr>
                  <th>경력기관명</th>
                  <th style={{ width: 120 }}>근무 시작일</th>
                  <th style={{ width: 120 }}>근무 종료일</th>
                  <th style={{ width: 170 }}>평가기준일 2년 이내 여부</th>
                </tr>
              </thead>
              <tbody>
                {external.map((f) => (
                  <tr key={f.id}>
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
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : exOther.length ? null : (
          <None />
        )}
      </Sec>

      {pref && (
        <Sec title="가산점 증빙 검토">
          <div className="tblwrap">
            <table className="dtable">
              <thead>
                <tr>
                  <th style={{ width: 260 }}>해당 항목</th>
                  <th>증빙 파일 · 원본 확인</th>
                  <th style={{ width: 200 }}>판정 내용</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    <PrefCats row={pref} />
                  </td>
                  <td>
                    <PrefFiles row={pref} onOpen={setPrefOpen} />
                  </td>
                  <td>
                    <PrefVerdict row={pref} />
                    {pref.verdict?.reason && <div className="hint mt-1">{pref.verdict.reason}</div>}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </Sec>
      )}

      {prefOpen && <PrefViewer ticket={ticket} open={prefOpen} onClose={() => setPrefOpen(null)} />}
      {current && viewing && (
        <Viewer ticket={ticket} item={current} mode={viewing.mode} onMode={(m) => setViewing({ id: current.id, mode: m })} onClose={() => setViewing(null)} />
      )}
    </>
  );
}
