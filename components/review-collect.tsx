"use client";

import { useEffect, useState } from "react";
import { ThumbsDown, ThumbsUp } from "lucide-react";
import { api, type FeedbackEntry } from "@/lib/api";
import { collectReviews, type ReviewItem } from "@/lib/review-collect";
import { showSource } from "@/lib/show-source";
import Card from "@/components/card";
import { Clamp, tagCls } from "@/components/feedback-buttons";

/** 지원자 결과 화면의 리뷰 모아 보기 탭(ACCT-002 FR-018). reviewerId 는 리뷰어 자기 아이디, 관리자는 null */
export default function ReviewCollect({
  jobId,
  applicantId,
  items,
  reviewerId,
}: {
  jobId: string;
  applicantId: string;
  items: ReviewItem[];
  reviewerId: string | null;
}) {
  const [feed, setFeed] = useState<FeedbackEntry[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [missing, setMissing] = useState<string | null>(null);

  // 탭을 처음 열 때 읽고, 같은 화면에서 피드백을 저장·삭제할 때마다 다시 읽음(저장이 칸을 벗어날 때 뒤늦게 끝남)
  useEffect(() => {
    let alive = true;
    let seq = 0;
    const load = () => {
      const n = ++seq;
      api.listFeedback(jobId, applicantId).then(
        (r) => {
          if (!alive || n !== seq) return;
          setFeed(r.items);
          setFailed(false);
        },
        () => alive && n === seq && setFailed(true),
      );
    };
    load();
    window.addEventListener("feedback-saved", load);
    return () => {
      alive = false;
      window.removeEventListener("feedback-saved", load);
    };
  }, [jobId, applicantId]);

  // 그 칸이 화면에 없으면 이 탭으로 돌아와 그 줄에 알림
  const go = (it: ReviewItem) => {
    setMissing(null);
    // 옮겨 간 탭의 방문 기록을 되돌려 뒤로 가기가 고르지 않은 탭에 서지 않게 함. 찾는 사이 다른 곳으로 갔으면 그대로 둠
    showSource(it.ask, null, () => {
      if (window.location.href !== movedTo) return;
      window.history.back();
      setMissing(it.ask);
    });
    const movedTo = window.location.href;
  };

  const r = feed && collectReviews(items, feed, reviewerId);
  const cell = "py-3 pr-4 align-top";
  return (
    <Card
      title="리뷰 모아 보기"
      className="mt-6"
      desc={`${reviewerId ? "내가" : "리뷰어가"} 남긴 적절함·부적절함과 의견을 항목별로 모았습니다. 항목을 누르면 그 자리로 이동합니다.`}
      action={
        !failed &&
        !!r?.count && (
          <span className="text-[13.5px] text-[var(--ink-muted)] tabular-nums">
            {reviewerId ? "" : `리뷰어 ${r.reviewers}명 · `}피드백 {r.count}건
          </span>
        )
      }
    >
      {failed ? (
        <p className="py-8 text-center text-[15px] text-[var(--ink-muted)]">피드백을 불러오지 못하였습니다. 잠시 후 새로고침해 주십시오.</p>
      ) : !r ? null : r.count === 0 ? (
        <p className="py-8 text-center text-[15px] text-[var(--ink-muted)]">남긴 피드백이 없습니다.</p>
      ) : (
        // 칸 너비 고정: 의견의 띄어쓰기 없는 긴 글(주소 등)이 다른 칸을 누르지 않게 함
        <table className="w-full table-fixed text-left text-[14.5px] leading-[1.6]">
          <thead>
            <tr className="border-b border-[var(--line-strong)] text-[13.5px] text-[var(--ink-muted)]">
              <th className="py-2.5 pr-4 font-semibold w-[26%]">항목</th>
              {!reviewerId && <th className="py-2.5 pr-4 font-semibold w-[120px]">리뷰어</th>}
              <th className="py-2.5 pr-4 font-semibold w-[112px]">평가</th>
              <th className="py-2.5 font-semibold">의견</th>
            </tr>
          </thead>
          {r.groups.map(({ item, rows }) => (
            <tbody
              key={item.ask}
              // 의견 글을 끌어 고를 때와 전체 보기 단추는 이동하지 않음
              onClick={(e) => {
                if ((e.target as Element).closest("button") || window.getSelection()?.toString()) return;
                go(item);
              }}
              className="cursor-pointer border-b border-[var(--line)] hover:bg-[var(--bg-2)]"
            >
              {rows.map((f, i) => (
                <tr key={f.account}>
                  {i === 0 && (
                    <td rowSpan={rows.length} className={cell}>
                      {/* 아래 줄까지 단추 이름에 넣어 같은 항목 이름끼리 구별되게 함 */}
                      <button type="button" onClick={() => go(item)} className="group text-left">
                        <span className="font-semibold text-[var(--ink)] group-hover:underline underline-offset-2">{item.name}</span>
                        {item.sub && <span className="mt-0.5 text-[13px] text-[var(--ink-muted)] line-clamp-2 break-words">{item.sub}</span>}
                      </button>
                      {missing === item.ask && (
                        <p role="status" className="mt-1 text-[12.5px] text-[var(--ink-muted)]">
                          이 항목은 지금 화면에 표시되지 않습니다.
                        </p>
                      )}
                    </td>
                  )}
                  {!reviewerId && (
                    <td className={`${cell} font-semibold text-[var(--ink)]`}>
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="break-all" translate="no">{f.account}</span>
                        {f.account_status === "disabled" && <span className={tagCls}>사용 중지</span>}
                      </span>
                    </td>
                  )}
                  <td className={`${cell} whitespace-nowrap`}>
                    {f.rating === null ? (
                      <span className="text-[var(--ink-muted)]">-</span>
                    ) : (
                      <span className={`inline-flex items-center gap-1.5 font-semibold ${f.rating ? "text-[var(--good)]" : "text-[var(--bad)]"}`}>
                        {f.rating ? <ThumbsUp size={15} aria-hidden="true" /> : <ThumbsDown size={15} aria-hidden="true" />}
                        {f.rating ? "적절함" : "부적절함"}
                      </span>
                    )}
                  </td>
                  <td className="py-3 align-top">{f.comment ? <Clamp text={f.comment} className="text-[var(--ink)]" /> : <span className="text-[var(--ink-muted)]">-</span>}</td>
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      )}
    </Card>
  );
}
