export interface JobProgress {
  total: number;
  done: number;
  /** 오류 횟수 누적. 같은 지원자가 재시도에서 또 실패하면 여러 번 셈 */
  failed: number;
  /** 실패한 지원자 수. 옛 서버 응답에는 없음 */
  failed_applicants?: number;
}

/** 실패한 지원자 수. 재시도로 끝난 지원자는 failed 에만 남으므로 서버가 준 사람 수를 믿고, 옛 서버만 오류 횟수로 셈 */
export function failedPeople(p: JobProgress): number {
  return typeof p.failed_applicants === "number" ? p.failed_applicants : p.failed;
}

/** "실패 2명" 또는 오류가 더 많으면 "실패 2명, 오류 3번" */
export function failedLabel(p: JobProgress, withAttempts = true): string | null {
  const people = failedPeople(p);
  if (people <= 0) return null;
  return withAttempts && p.failed > people ? `실패 ${people}명, 오류 ${p.failed}회` : `실패 ${people}명`;
}

/** 작업 화면 실패 경고. 첫 지원자 전에 크래시하거나 등록에 실패하면 실패 인원은 0 이지만 status·error 로 띄움 */
export function showFailureNotice(s: { status: string; progress: JobProgress; error?: string | null }): boolean {
  return failedPeople(s.progress) > 0 || s.status === "failed" || !!s.error;
}
