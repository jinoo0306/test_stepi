// 날짜와 시각 표기를 한 꼴로 맞춤: 날짜 "2026. 12. 18.", 시각은 24시간 "16:57"
// timeZone 을 안 주면 실행 환경 시각으로 적음(시간대 없는 KST 벽시계 값을 new Date 로 읽은 자리용)

function parts(d: Date, timeZone?: string) {
  const f = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const o: Record<string, string> = {};
  for (const p of f.formatToParts(d)) o[p.type] = p.value;
  return o;
}

export function formatDate(d: Date, timeZone?: string): string {
  if (Number.isNaN(d.getTime())) return "-";
  const p = parts(d, timeZone);
  return `${p.year}. ${p.month}. ${p.day}.`;
}

export function formatDateTime(d: Date, timeZone?: string): string {
  if (Number.isNaN(d.getTime())) return "-";
  const p = parts(d, timeZone);
  return `${p.year}. ${p.month}. ${p.day}. ${p.hour}:${p.minute}`;
}

/** 목록의 짧은 꼴 "12. 10. 04:25". 올해가 아니면 연도까지 적음 */
export function formatShortDateTime(d: Date, timeZone?: string, now: Date = new Date()): string {
  if (Number.isNaN(d.getTime())) return "-";
  const p = parts(d, timeZone);
  const short = `${p.month}. ${p.day}. ${p.hour}:${p.minute}`;
  return p.year === parts(now, timeZone).year ? short : `${p.year}. ${short}`;
}

/** 서버가 준 "2026-12-18T09:27:11", "2026-12-18 09:27", "2026-12-18" 글을 시간대 계산 없이 옮김 */
export function formatStamp(s: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(s);
  if (!m) return s;
  const date = `${m[1]}. ${m[2]}. ${m[3]}.`;
  return m[4] ? `${date} ${m[4]}:${m[5]}` : date;
}
