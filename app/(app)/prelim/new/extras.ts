import type { PrelimUploadKind } from "@/lib/api";

// 신규 분석 생성에서 같이 올리는 확인 자료(PRELIM-007): 종류, 파일 이름, 항목 제목
export const EXTRAS: readonly [PrelimUploadKind, string, string][] = [
  ["inx", "연구 목록", "참여과제 연구책임자"],
  ["work", "인사기록", "소속(상위)부서장"],
];

/** 평가기준일 2년 전. 서버 derive.minus2y 와 같은 식(2월 29일은 28일) */
export function minus2y(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${y - 2}-${p(m)}-${p(m === 2 && d === 29 ? 28 : d)}`;
}

/** 고른 파일을 검토에 올림. done 은 이 검토에 이미 올린 파일이라 건너뜀. 하나가 실패해도 나머지는 올림 */
export async function uploadExtras<F>(
  ticket: string,
  files: Partial<Record<PrelimUploadKind, F | null>>,
  done: Partial<Record<PrelimUploadKind, F>>,
  put: (ticket: string, kind: PrelimUploadKind, file: F) => Promise<unknown>,
) {
  const out = { ...done };
  const fails: { label: string; reason: unknown }[] = [];
  for (const [kind, label] of EXTRAS) {
    const f = files[kind];
    if (!f || out[kind] === f) continue;
    try {
      await put(ticket, kind, f);
      out[kind] = f;
    } catch (reason) {
      fails.push({ label, reason });
    }
  }
  return { done: out, fails };
}

/** 파일 이름이 accept(".xlsx,.csv") 의 확장자 가운데 하나로 끝나는지. 대소문자 무시 */
export const acceptsName = (accept: string, name: string): boolean =>
  accept.split(",").some((ext) => name.toLowerCase().endsWith(ext.trim().toLowerCase()));
