/**
 * 전체 지원자 PDF 가 멈춘 까닭. 변환기는 사람마다 "수험번호: 까닭 (칸 이름)", 작업에는 오류 원문을 줌.
 * 모두 실패했으면 사람마다의 까닭에서 찾고, 영어 기록뿐이면 빈 글
 */
export function stopReason(s: { failed: string[]; total: number; error: string | null }): string {
  const reasons =
    s.failed.length < s.total
      ? [s.error ?? ""]
      : s.failed.map((f) => f.replace(/^.*?: /, "").replace(/ \([^)]*\)$/, ""));
  return reasons.find((r) => /^[가-힣]/.test(r)) ?? "";
}
