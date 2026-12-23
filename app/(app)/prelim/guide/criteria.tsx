"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { Info, ShieldAlert } from "lucide-react";
import PageHeader from "@/components/page-header";
import { isNotFound, prelim } from "@/lib/api";
import "../prelim.css";

// 12/2 회의 1-4: 자기소개서 위배를 뺀 탭의 점검 기준 설명은 검토 현황 맨 위 예시 항목 한 곳에 모음
export type CriteriaTab = "attach" | "pref" | "inx" | "exx";

const NONE_VALUES = "빈칸, '-', '해당없음', '비대상', '아니오', '해당사항없음', '미해당', '비해당', '아니요', '아님', '없음', 'N', 'No', 'N/A', 'X', '0'";

// [탭, 탭 이름, [항목 이름, 설명][]]. 결과 탭 안내 문구와 검사 동작(scripts/prelim_check)에 맞춤
const CRITERIA: [CriteriaTab, string, [string, ReactNode][]][] = [
  [
    "attach",
    "첨부 실적 내 위배",
    [
      ["검출 대상", <>첨부 실적(zip) 안의 <b>pdf·docx·doc·hwp·hwpx·txt·이미지 본문</b>과 <b>파일명</b>에서 지원자 성명을 <b>한글·영문·한자</b> 표기로 검출합니다. <b>대학교·대학원 졸업구분 증빙, 어학능력 증빙, 취업우대 증빙서류, 관리자 업로드 파일</b> 폴더는 검사하지 않습니다.</>],
      ["판정", <>검출된 파일은 <b>위배 후보</b>이며, 원본을 확인해 <b>위배 확정 / 문제 없음 / 보류</b>로 판정합니다. 해당 페이지 보기 창에서도 바로 판정하고 이전·다음 파일로 넘길 수 있습니다.</>],
      ["판정 완료", <>지원자의 파일을 <b>확인하지 못한 파일</b>까지 모두 <b>위배 확정</b> 또는 <b>문제 없음</b>(시스템이 미리 채운 것 포함)으로 판정하면 판정 완료로 표시합니다. <b>보류가 남아 있으면 완료가 아닙니다.</b></>],
      ["위배가 아닌 것", <><b>가림 처리·다중 성명 나열·동명이인·이미지 텍스트 미검출</b>은 위배로 판단하지 않습니다. 이 중 <b>다중 성명 나열·가림 확인·이미지 텍스트 미검출</b>은 시스템이 <b>문제 없음</b>으로 미리 채워 두며 바꿀 수 있습니다. <b>동명이인</b>과 <b>수기 마스킹</b> 표시가 붙은 파일은 직접 확인해 판정해 주십시오.</>],
      ["확인하지 못한 파일", <>열지 못했거나 <b>일부만 확인한 파일</b>(hwp 는 앞부분만 확인)은 <b>확인하지 못한 파일</b>에 따로 모읍니다. 성명 검출 여부를 원본에서 직접 확인해 <b>위배 확정 / 문제 없음 / 보류</b>로 판정합니다. 위배 확정한 파일은 검출된 파일과 같이 감점 대상에 들어갑니다. 검사하지 않는 폴더의 파일과 수험번호 폴더 안내는 판정 없이 표에만 보입니다.</>],
    ],
  ],
  [
    "pref",
    "가산점 증빙 검토",
    [
      ["대상자", <>지원정보 엑셀의 <b>장애여부·보훈여부·저소득층여부·수료·인턴증 수여 기간 확인·이전지역/지역인재</b> 중 하나라도 해당하는 지원자를 표시합니다.</>],
      ["해당 없음으로 보는 값", <>{NONE_VALUES}. <b>그 밖의 값이 입력되어 있으면 대상자</b>입니다.</>],
      ["증빙 파일", <>첨부 실적(zip)의 <b>가점 증빙 폴더</b>에서 지원자의 파일을 찾아 보여 줍니다. 없으면 <b>증빙 없음</b>입니다.</>],
      ["자동 판정", <>증빙 파일에서 해당 항목의 <b>서류 낱말</b>이 읽히면 <b>가점 부여</b>로 자동 판정하고 <b>자동</b>으로 표시합니다. 서류의 본인 여부와 발급일·기간, <b>이전지역/지역인재의 학교 소재지</b>는 확인하지 않습니다. 증빙이 없거나, 판독하지 못한 파일, 서류 낱말이 없는 증빙, 보훈의 본인·가족 관계가 지원정보와 다른 증빙, 대상자인지 알 수 없는 지원정보 값은 자동 판정하지 않습니다. 이전지역/지역인재는 대학 졸업·학위 서류만 자동 판정합니다(졸업예정·재학·고등학교·전문학사 제외). 다만 증빙으로 확인된 점수보다 높아질 수 없으면 기다리지 않고 자동 판정합니다.</>],
      ["가점 점수", <><b>보훈 본인 10점, 가족 5점, 장애 5점, 이전지역인재 3점, 지역인재 2점, 저소득층 2점</b>이고 <b>STEPI인턴수료증은 서류 면제</b>입니다. 여러 항목에 해당하면 <b>가장 높은 점수 하나</b>만 판정에 표시합니다. 보훈 본인·가족을 정할 수 없으면 <b>5~10점</b>으로 표시합니다. 최종합격 3명 이하 분야의 보훈 가점 미적용은 담당자가 확인합니다.</>],
      ["판정", <>증빙 파일을 확인한 후 <b>가점 부여 / 가점 미부여 / 보류</b>로 판정하고 사유를 입력합니다. 담당자가 판정하면 자동 판정보다 우선합니다.</>],
      ["못 읽은 열", <>지원정보 엑셀에 위 열이 없으면 결과 화면 위에 <b>못 읽은 열</b>로 알리고, 나머지 열로 대상자를 선택합니다.</>],
    ],
  ],
  [
    "inx",
    "제척(내부)",
    [
      ["참여과제", <>평가기준일 기준 <b>최근 2년 내 종료된 내부 과제</b>의 <b>연구책임자·상급결재권자</b>를 평가에서 제척합니다. 2년 기준 여부는 <b>연구 종료일</b>과 평가기준일을 비교해 자동 계산됩니다.</>],
      ["근무부서", <>평가기준일 기준 <b>최근 2년 내 근무 이력</b>이 있는 근무부서의 <b>부서장·상위부서장</b>을 평가에서 제척합니다. 2년 이내 여부는 <b>근무 종료일</b>과 평가기준일을 비교해 자동 계산됩니다.</>],
      ["동일학력", <>학위별 <b>학교·학과·지도교수가 모두 일치</b>하는 내부직원을 평가에서 제척합니다. 제척 기준 정보의 <b>내부위원 학력정보</b>와 대조합니다.</>],
      ["지도교수", <>지원자의 <b>지도교수 성명이 제척 기준 정보의 내부위원과 일치</b>하면 표시합니다. 동명이인일 수 있으므로 소속을 확인해 주십시오. 동명이인이면 <b>불일치 확인</b>을 누르면 내부 제척위원 전체 목록과 건수에서 빠집니다.</>],
      ["전공명 AI 비교", <>학교·지도교수는 같지만 전공명이 직접 일치하지 않는 학력은 AI 모델로 비교합니다. <b>제척 확정이 아니므로</b> 양쪽 전공 원문과 근거를 확인한 뒤 <b>제척 확정 / 제외</b>로 판정해 주십시오. 다른 전공으로 판단된 학력은 판정 대상에서 제외하고 전체 엑셀에만 포함합니다. <b>제척 확정</b>을 선택한 행만 학위별 동일학력, 내부 제척위원 전체 목록과 건수에 반영됩니다.</>],
      ["비슷한 과제명", <>지원자가 입력한 과제명이 연구 목록과 같지 않으면 <b>비슷한 과제명 후보</b>를 보여 줍니다. 담당자가 <b>확정</b>한 후보만 연구책임자·상급결재권자가 입력됩니다.</>],
      ["파일 업로드", <>참여과제·근무부서 확인 항목은 결과 화면에서 <b>연구 목록</b>(순번 / 과제명 / 연구책임자 / 연구시작일 / 연구종료일)과 <b>인사기록</b>(이름 / 직위명 / 소속부서명 / 근무시작일 / 근무종료일) 파일을 업로드하면 입력됩니다.</>],
    ],
  ],
  [
    "exx",
    "제척(외부)",
    [
      ["제척대상 기관", <>지원자가 평가기준일 기준 <b>최근 2년 내 재직</b>한 기관이 제척 기준 정보의 <b>연구기관 목록</b>에 있으면 해당 기관 소속 외부위원 섭외가 제한됩니다.</>],
      ["외부위원", <>외부위원은 제척 기준 정보의 <b>섭외 심사위원 목록</b>에서 신규 분석 생성에서 선택한 <b>섭외 회차</b>의 위원(선택하지 않으면 전원)을 불러오며, 제한 기관 소속이면 표시합니다.</>],
      ["지도교수", <>지원자의 <b>지도교수가 섭외 심사위원 목록에 있고 그 위원의 소속이 대학이면</b>(소속이 비어 있는 위원 포함) 그 지원자를 제척으로 표시합니다. 선택한 섭외 회차의 위원(선택하지 않으면 전원)과 대조하며, 동명이인일 수 있으므로 소속을 확인해 주십시오.</>],
      ["직전공고 위원", <><b>직전공고·동일직군 최근공고에 섭외된 위원</b>은 모두 제척 외부위원입니다. 화면에서는 선택한 섭외 회차의 위원(선택하지 않으면 전원)을 이 위원으로 봅니다.</>],
      ["전형", <><b>서류·필기·면접</b> 전형을 골라 볼 수 있습니다. 서류·필기 <b>탈락</b>을 누르면 다음 전형의 외부위원 및 기관 목록에서 해당 지원자가 제외되고, 다시 누르면 취소됩니다.</>],
    ],
  ],
];

/** 결과 화면 제목 옆 링크(탭과 상관없이 같은 자리). 보던 탭과 검토 번호를 넘겨 점검 기준 안내 맨 위에 그 검토의 알림을 같이 봄 */
export function CriteriaLink({ tab, ticket }: { tab?: CriteriaTab; ticket?: string }) {
  const q = new URLSearchParams();
  if (tab) q.set("tab", tab);
  if (ticket) q.set("ticket", ticket);
  return (
    // 검토 알림도 이 화면에서 보므로 글자 링크보다 눈에 띄게 앱 공통 테두리 단추(btn-ghost)로 둠
    <Link className="btn-ghost inline-flex items-center gap-1.5 !text-[15.5px] tracking-normal" href={`/prelim/guide?${q}`}>
      <Info size={16} aria-hidden />
      점검 기준 보기
    </Link>
  );
}

export const CRITERIA_TABS = CRITERIA.map(([k]) => k);

/** 경고문을 문장 단위로 나눔. 괄호 안이나 파일 이름 안의 마침표는 문장 끝으로 보지 않음 */
function splitSentences(text: string): string[] {
  const out: string[] = [];
  let buf = "";
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    buf += ch;
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    else if (ch === "." && depth === 0 && !/\S/.test(text[i + 1] ?? "")) {
      out.push(buf.trim());
      buf = "";
    }
  }
  if (buf.trim()) out.push(buf.trim());
  return out.length ? out : [text];
}

/** 경고문의 굵게 표시를 반영함 */
function withBold(text: string) {
  return text.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part));
}

export default function CriteriaView({ initial, ticket }: { initial: CriteriaTab; ticket?: string }) {
  const [tab, setTab] = useState(initial);
  const [, , rows] = CRITERIA.find(([k]) => k === tab)!;
  // 요약 탭에서 왔으면 그 검토의 알림(쓴 제척 기준 정보·검사하지 못한 것)을 맨 위에 보임. 못 불러오면 그 사실을 알림
  const [review, setReview] = useState<{ label: string | null; warnings: string[] } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    if (!ticket) return;
    prelim
      .result(ticket)
      .then((r) => setReview({ label: r.label, warnings: [...(r.counts.skipped ?? []), ...(r.derived?.warnings ?? [])] }))
      .catch((e) => setFailed(isNotFound(e) ? "검토를 찾을 수 없습니다." : "검토 결과를 불러오지 못하였습니다. 잠시 후 새로고침해 주십시오."));
  }, [ticket]);
  return (
    <div className="px-6 lg:px-10 py-9 max-w-[1480px] mx-auto fade-up">
      <PageHeader
        back={ticket ? { href: `/prelim/${encodeURIComponent(ticket)}`, label: "검토 결과" } : { href: "/prelim", label: "검토 현황" }}
        eyebrow="사전스크리닝 검토"
        icon={ShieldAlert}
        title="점검 기준 안내"
        description={ticket ? undefined : "검토 결과 없이 탭별 점검 기준만 보여 주는 예시 항목입니다."}
        wideDescription
      />
      <div className="prelim result mt-8">
        {failed && (
          <div className="rulebox" role="alert">
            {failed}
          </div>
        )}
        {review && (
          <div className="grid gap-2">
            <div className="text-[14px] text-[var(--ink-muted)]">
              저장명 <b className="font-semibold text-[var(--ink)]">{review.label || "-"}</b>
            </div>
            {review.warnings.length > 0 && (
              <div className="rulebox warn-list">
                {review.warnings.map((w, i) => {
                  const [first, ...rest] = splitSentences(w);
                  return (
                    <div key={i} className="warn">
                      <div>{withBold(first)}</div>
                      {rest.map((t, j) => (
                        <div key={j} className="cont">
                          {withBold(t)}
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
        <div className="tabs" role="tablist">
          {CRITERIA.map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              onClick={() => {
                setTab(k);
                history.replaceState(null, "", `?tab=${k}${ticket ? `&ticket=${encodeURIComponent(ticket)}` : ""}`);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        {/* 문단마다 처음 굵은 글씨 한 곳만 남김(화면 QA D37) */}
        <dl className="crit [&_dd>b~b]:font-normal!" role="tabpanel">
          {rows.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
