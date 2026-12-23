import { serverNow } from "@/lib/server-now";
import TimelineTrack, { type BarSeg } from "@/components/timeline-track";

/** timeline-section.tsx 와 동일한 형태 (지원정보 xlsx 주입분) */
type EducationItem = {
  kind: string;
  school?: string;
  degree?: string;
  major?: string;
  start_date?: string;
  end_date?: string;
  status?: string;
};

type CareerItem = {
  company: string;
  department?: string;
  title?: string;
  employment_type?: string;
  start_date?: string;
  end_date?: string;
};

/** 바 하나를 그리는 데 필요한 최소 정보로 정규화한 형태 */
type Segment = {
  label: string;
  /** 막대에 전체 이름이 안 들어갈 때 쓸 짧은 이름(학위·직위) */
  short: string;
  org: string;
  detail: string;
  start: number; // epoch ms
  end: number | null; // null = 종료일 미기재 (재직중·휴학), 차트 오른쪽 끝까지
  studying?: boolean; // 졸업구분이 재학
  badEnd?: boolean; // 종료일이 적혀 있으나 읽지 못함(오타). 재직·재학으로 보지 않음
  status?: string;
};

/**
 * "2017.03.02" / "2017-03-02" / "2017.03" / "2017" 를 epoch ms 로.
 * 파싱 실패는 null: 호출부에서 해당 항목을 건너뜀
 */
function parseDate(s?: unknown): number | null {
  // education·career 는 백엔드에서 dict[str, Any] 로 검증 없이 내려옴.
  // xlsx 에서 날짜가 시리얼 숫자(43570)로 들어오면 truthy 라 통과한 뒤
  // s.match 에서 터지고, 서버 컴포넌트라 페이지 전체가 오류 화면이 됨.
  if (typeof s !== "string" || !s) return null;
  const m = s.match(/^(\d{4})[.\-/년]?\s*(\d{1,2})?[.\-/월]?\s*(\d{1,2})?/);
  if (!m) return null;
  const y = Number(m[1]);
  if (y < 1900 || y > 2200) return null;

  // new Date 는 범위를 넘는 값을 조용히 굴림: new Date(2017, 12, 1) 은 2018년 1월이 됨.
  // 지원정보 xlsx 는 사람이 손으로 만들어 "2017.13" 같은 오타가 들어올 수 있고,
  // 그대로 두면 1년 어긋난 막대가 경고 없이 그려짐. 여기서 잘라냄.
  const month = m[2] ? Number(m[2]) : 1;
  if (month < 1 || month > 12) return null;
  const day = m[3] ? Number(m[3]) : 1;
  if (day < 1 || day > 31) return null;

  const t = new Date(y, month - 1, day);
  // 2019.02.31 같은 날짜는 3월로 굴러감. 월이 바뀌었으면 잘못된 입력임
  if (t.getMonth() !== month - 1) return null;
  return t.getTime();
}

/** 화면에 쓸 기간 문자열: 연.월 까지만 */
function ymLabel(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/**
 * 눈금 연도 목록.
 * 전체 기간이 4년인 지원자와 25년인 지원자가 같이 있으므로 간격을 자동 조정함.
 * (8년 미만 1년 / 20년 미만 2년 / 그 이상 5년 단위)
 */
function tickYears(startY: number, endY: number): number[] {
  const span = endY - startY;
  const step = span < 8 ? 1 : span < 20 ? 2 : 5;
  const first = Math.ceil(startY / step) * step;
  const out: number[] = [];
  for (let y = first; y <= endY; y += step) out.push(y);
  return out;
}

function toSegments(
  education: EducationItem[] | null | undefined,
  career: CareerItem[] | null | undefined,
): { edu: Segment[]; car: Segment[] } {
  const edu: Segment[] = [];
  for (const e of education || []) {
    const start = parseDate(e.start_date);
    if (start === null) continue; // 날짜 없으면 바에서 제외 (아래 목록에는 그대로 남음)
    const status = typeof e.status === "string" ? e.status : undefined;
    edu.push({
      label: [e.school || e.kind, e.degree].filter(Boolean).join(" "),
      short: e.degree || e.kind || e.school || "",
      org: e.school || e.kind,
      detail: [e.major, e.status].filter(Boolean).join(" · "),
      start,
      end: parseDate(e.end_date),
      badEnd: !!e.end_date && parseDate(e.end_date) === null,
      studying: !!status?.includes("재학"),
      status,
    });
  }

  const car: Segment[] = [];
  for (const c of career || []) {
    // 백엔드는 경력 기간 한 칸("2017.03 ~ 2019.02")을 start_date 에 통째로 넣고 end_date 는 비워 보냄
    const [rawStart, rawEnd] =
      !c.end_date && typeof c.start_date === "string" && c.start_date.includes("~")
        ? c.start_date.split("~").map((x) => x.trim())
        : [c.start_date, c.end_date];
    const start = parseDate(rawStart);
    if (start === null) continue;
    // "재직중"·"현재" 종료는 지금 다니는 것으로 봄(timeline-section.tsx 와 같은 기준)
    const ongoing = typeof rawEnd === "string" && /재직|현재/.test(rawEnd);
    car.push({
      label: [c.company, c.title].filter(Boolean).join(" "),
      short: c.title || c.company,
      org: c.company,
      detail: [c.department, c.employment_type].filter(Boolean).join(" · "),
      start,
      end: ongoing ? null : parseDate(rawEnd),
      badEnd: !ongoing && !!rawEnd && parseDate(rawEnd) === null,
    });
  }

  edu.sort((a, b) => a.start - b.start);
  car.sort((a, b) => a.start - b.start);
  return { edu, car };
}

/** 12/2 회의·12/3 시안 G2 Z: 경력 노랑, 학력 남색, 지금 다니는 것(재직·재학)은 같은 색 빗금 */
const FILL = {
  car: "#F5C000",
  job: "repeating-linear-gradient(135deg, #F5C000 0 5px, #D9A800 5px 10px)",
  edu: "#373282",
  study: "repeating-linear-gradient(135deg, #373282 0 5px, #5A55A8 5px 10px)",
} as const;
const INK = { car: "#1B1A40", job: "#1B1A40", edu: "#FFFFFF", study: "#FFFFFF" } as const;
type Kind = keyof typeof FILL;

const monthOf = (ms: number) => {
  const d = new Date(ms);
  return d.getFullYear() * 12 + d.getMonth();
};
/** 겹친 기간은 한 번만 센 달 수(오늘까지) */
function monthsCovered(segs: Segment[], now: number): number {
  const seen = new Set<number>();
  for (const s of segs) for (let k = monthOf(s.start); k <= monthOf(Math.min(s.end ?? now, now)); k += 1) seen.add(k);
  return seen.size;
}
const lengthLabel = (n: number) =>
  [Math.floor(n / 12) && `${Math.floor(n / 12)}년`, n % 12 && `${n % 12}개월`].filter(Boolean).join(" ") || "1개월 미만";

/**
 * 얇은 막대의 최소 폭(%). 짧은 항목이 긴 축에서 실 조각이 되지 않게 함.
 * 실측: 27년 축에서 5개월 경력은 0.9% = 900px 바에서 8px 로 잡기도 어려움
 */
const MIN_WIDTH = 2.2;

/**
 * 레인 배정: 기간이 겹치는 항목만 아래 줄로 내림 (Gantt 의 표준 해법).
 *
 * 반드시 실제 폭으로 계산해야 함. 최소 폭으로 부풀린 값을 쓰면
 * 겹치지도 않는 이력이 갈라짐. 2개월 경력(실폭 1.6%)이 2.2% 로 부풀려져
 * 0.02% 차이로 다음 경력을 밀어내는 사례가 실제로 나왔음.
 * 최소 폭은 "얇은 막대를 마우스로 잡게" 하는 렌더링 편의일 뿐,
 * 시간에 대한 사실이 아님. 레인은 사실로만 나눔.
 *
 * 여유 간격(gap)도 두지 않음. 2025.02 졸업, 2025.03 입학처럼 잇달아
 * 이어지는 학력은 17.5년 축에서 0.25% 밖에 안 떨어져 있는데, 이걸 갈라놓으면
 * 두 과정을 동시에 다닌 것처럼 읽힘. 연속된 이력은 붙어 보이는 것이 맞고,
 * 구분은 색이 맡음.
 *
 * segs 는 호출 전에 시작일 순으로 정렬돼 있어야 함 (toSegments 에서 정렬함).
 * 그래야 첫 빈 레인에 넣는 greedy 가 최소 레인 수를 보장함.
 *
 * 그래서 이 함수는 화면 값이 아니라 실제 시각(ms) 을 받음. 퍼센트를 받으면
 * 누군가 pos() 에 클램프나 최소 폭을 넣는 순간 같은 버그가 세 번째로 재발하는데,
 * 인자 자체가 사실이면 그 통로가 막힘
 */
function assignLanes(segs: Segment[], axisEnd: number): number[] {
  const laneEnd: number[] = []; // 레인별 마지막 종료 시각(ms)
  return segs.map((s) => {
    // 종료일 미기재(재직중·휴학)는 축 끝까지. 역전 입력은 시작 시점의 점으로 봄
    const end = Math.max(s.end ?? axisEnd, s.start);
    let lane = laneEnd.findIndex((e) => e <= s.start);
    if (lane === -1) lane = laneEnd.length;
    // 역전 입력이 레인 끝을 뒤로 물리면, 뒤 항목이 빈 레인으로 오판돼 겹쳐 그려짐
    laneEnd[lane] = Math.max(laneEnd[lane] ?? -Infinity, end);
    return lane;
  });
}

/**
 * 개발 모드 자기점검: 레인 배정이 사실과 어긋나면 알림.
 *
 * 이 로직은 같은 종류의 버그가 두 번 재발했음. 두 번 다 화면용으로 만든 값이
 * 「누가 겹치는가」라는 사실 판단에 흘러든 것이 원인이었음.
 * 주석은 세 번째를 막지 못하므로 원본 ms 기준으로 실제로 검사함.
 * 서버 컴포넌트라 경고는 dev 서버 터미널에 뜸
 */
function warnIfLanesWrong(
  track: string,
  segs: Segment[],
  lanes: number[],
  axisEnd: number,
): void {
  if (process.env.NODE_ENV === "production" || segs.length === 0) return;

  const endOf = (s: Segment) => Math.max(s.end ?? axisEnd, s.start);
  const warn = (msg: string) =>
    console.warn(
      `[TimelineBar] ${track}: ${msg}`,
      segs.map((s, i) => ({ label: s.label, lane: lanes[i] })),
    );

  for (let i = 1; i < segs.length; i += 1) {
    if (segs[i].start < segs[i - 1].start) {
      warn("시작일 순으로 정렬돼 있지 않다 (greedy 최소 레인 전제가 깨진다)");
      break;
    }
  }

  // 같은 레인 안에서는 어떤 두 항목도 겹치면 안 됨
  for (let i = 0; i < segs.length; i += 1) {
    for (let j = i + 1; j < segs.length; j += 1) {
      if (lanes[i] !== lanes[j]) continue;
      if (segs[i].start < endOf(segs[j]) && segs[j].start < endOf(segs[i])) {
        warn(`같은 레인에 겹치는 항목이 있다 (${segs[i].label} ↔ ${segs[j].label})`);
        return;
      }
    }
  }

  // 최소성: 구간 그래프에서 최소 레인 수 = 최대 동시 겹침 깊이
  const events = segs.flatMap((s) => [
    { t: s.start, k: 1 },
    { t: endOf(s), k: -1 },
  ]);
  // 끝점이 맞닿는 것(졸업일 = 입학일)은 겹침이 아니므로 같은 시각에선 -1 을 먼저 봄
  events.sort((a, b) => a.t - b.t || a.k - b.k);
  let cur = 0;
  let deep = 0;
  for (const e of events) {
    cur += e.k;
    deep = Math.max(deep, cur);
  }
  const used = lanes.reduce((n, l) => Math.max(n, l + 1), 0);
  const depth = Math.max(1, deep);
  if (used !== depth) warn(`레인 ${used}겹 ≠ 동시 진행 ${depth}건`);

  const broken = segs.filter((s) => s.end !== null && s.end < s.start);
  if (broken.length > 0) {
    console.warn(
      `[TimelineBar] ${track}: 종료일이 시작일보다 빠른 항목`,
      broken.map((s) => s.label),
    );
  }
}

/**
 * 그려질 폭: 최소 폭까지 넓히되 같은 레인의 다음 막대를 침범하지 않는 선까지만.
 * 부풀리기가 옆 막대를 덮어 한 덩어리로 보이는 것을 막음.
 * 레인 배정이 끝난 뒤라야 "같은 레인의 다음 막대"를 알 수 있음
 */
function renderWidths(
  boxes: { left: number; trueWidth: number }[],
  lanes: number[],
): number[] {
  return boxes.map(({ left, trueWidth }, i) => {
    const next = boxes.findIndex((_, j) => j > i && lanes[j] === lanes[i]);
    const room = next === -1 ? Infinity : boxes[next].left - left;
    // 바로 옆에 다음 막대가 붙어 있으면 room 이 0 이라 폭도 0 이 됨.
    // 그러면 기간이 이상한 항목일수록 화면에서 사라져 확인할 길이 없어짐
    return Math.max(trueWidth, Math.min(MIN_WIDTH, room), 0.4);
  });
}

export default function TimelineBar({
  education,
  career,
}: {
  education: EducationItem[] | null | undefined;
  career: CareerItem[] | null | undefined;
}) {
  const { edu, car } = toSegments(education, career);
  const all = [...edu, ...car];

  // 날짜를 하나도 못 읽었으면 바를 그리지 않음 (아래 목록만 남음)
  if (all.length === 0) return null;

  // 축 시작 = 지원자별 가장 이른 날짜 / 축 끝 = 현재 시각.
  // 앞날의 졸업·계약 종료일은 축을 늘리지 않음. 늘리면 지원자마다 축 끝이 달라 비교가 안 됨
  const min = Math.min(...all.map((s) => s.start));
  const now = serverNow();
  const max = Math.max(now, ...all.map((s) => s.start));
  const span = Math.max(max - min, 365 * 24 * 60 * 60 * 1000);

  // 좌우 끝에 붙지 않도록 3% 여백
  const pos = (ms: number) => ((Math.min(ms, max) - min) / span) * 94 + 3;

  const years = tickYears(
    new Date(min).getFullYear(),
    new Date(min + span).getFullYear(),
  );

  // 지금 다니는 것: 종료일이 없거나 앞날. 학력은 종료일만 빈 휴학·중퇴가 있어 졸업구분이나 앞날 졸업일로만 봄
  const working = (s: Segment) => !s.badEnd && s.start <= now && (s.end === null || s.end > now);
  const studying = (s: Segment) => !!s.studying || (s.end !== null && s.end > now);

  /**
   * 클라이언트로 넘길 형태로 변환: 여기서 위치·폭·기간 문자열을 전부 확정함.
   * 클라이언트는 날짜를 모르고, 넘겨받은 %와 문자열만 그림
   */
  const toBarSegs = (segs: Segment[], kindOf: (s: Segment) => Kind, track: string): BarSeg[] => {
    // 겹침 판정은 실제 날짜로만 함. 화면 좌표는 그 뒤에 계산함
    const lanes = assignLanes(segs, max);
    warnIfLanesWrong(track, segs, lanes, max);

    const boxes = segs.map((s) => {
      const left = pos(s.start);
      // 역전 입력이면 폭이 음수가 되어 막대가 사라짐. 최소 폭 계산에 맡김
      return { left, trueWidth: Math.max(pos(Math.max(s.end ?? max, s.start)) - left, 0) };
    });
    const widths = renderWidths(boxes, lanes);

    return segs.map((s, i) => {
      // 종료일이 시작일보다 빠른 입력 오류. Math.max 로 눌러버리면 작은 막대가 되어
      // 마우스를 올리기 전까지 이상한 줄 모름. 그래서 tooltip 기간 옆에 표시함
      const reversed = (s.end !== null && s.end < s.start) || !!s.badEnd;
      const kind = kindOf(s);
      return {
        label: s.label,
        short: s.short,
        detail: s.detail,
        period:
          `${ymLabel(s.start)} ~ ${s.end === null ? "현재" : ymLabel(s.end)}` +
          (reversed ? " (기간 확인 필요)" : ""),
        left: boxes[i].left,
        width: widths[i],
        lane: lanes[i],
        fill: FILL[kind],
        ink: INK[kind],
        // 종료일만 빈 휴학·중퇴 학력은 지금 다니는 것이 아니라 끝을 흐리게만 함
        open: kind === "edu" && s.end === null,
      };
    });
  };

  const carBars = toBarSegs(car, (s) => (working(s) ? "job" : "car"), "경력");
  const eduBars = toBarSegs(edu, (s) => (studying(s) ? "study" : "edu"), "학력");

  // 숫자 칸
  const carMonths = monthsCovered(car.filter((s) => !s.badEnd), now);
  // 종료일만 빈 수료·휴학은 언제 끝났는지 몰라 학업 기간에 넣지 않음
  const eduKnown = edu.filter((s) => s.end !== null || studying(s));
  const eduMonths = monthsCovered(eduKnown, now);
  const lastEdu = edu[edu.length - 1];
  const current = car.filter(working).sort((a, b) => b.start - a.start)[0];
  const lastEnd = car.reduce<number | null>((m, s) => (s.end !== null && (m === null || s.end > m) ? s.end : m), null);
  const kpis: [string, string, string][] = [
    ["총 경력", carMonths ? lengthLabel(carMonths) : car.length ? "-" : "없음", car.length ? `${new Set(car.map((s) => s.org)).size}곳` : "기재된 경력 없음"],
    ["학업 기간", eduMonths ? lengthLabel(eduMonths) : "없음", eduKnown.length ? `${eduKnown.length}개 과정` : ""],
    [
      "최종 학력",
      lastEdu ? [lastEdu.short, lastEdu.status ?? (studying(lastEdu) ? "재학" : "")].filter(Boolean).join(" ") : "없음",
      lastEdu?.org ?? "",
    ],
    [
      "현재 소속",
      current ? current.org : "없음",
      current
        ? [current.short !== current.org && current.short, `${ymLabel(current.start)}부터`].filter(Boolean).join(" · ")
        : lastEnd !== null
          ? `마지막 경력 ${ymLabel(lastEnd)} 종료`
          : "기재된 경력 없음",
    ],
  ];

  return (
    <div className="mb-6">
      {/* 로딩 애니메이션 정의: 이 컴포넌트와 같은 파일에 둠.
          globals.css 에 넣으면 이 컴포넌트만 보고는 존재를 알 수 없고,
          빌드 파이프라인도 달라 반영 여부를 따로 확인해야 함 */}
      <style>{`
        @keyframes stepi-bar-grow {
          from { transform: scaleX(0); }
          to   { transform: scaleX(1); }
        }
        @media (prefers-reduced-motion: reduce) {
          .stepi-bar-grow { animation: none !important; }
        }
      `}</style>

      <div className="grid grid-cols-4 rounded-lg border border-[var(--line)] mb-5">
        {kpis.map(([k, v, sub], i) => (
          <div key={k} className={`min-w-0 px-4 py-3 ${i ? "border-l border-[var(--line)]" : ""}`}>
            <div className="text-[13px] text-[var(--ink-muted)]">{k}</div>
            <div className="mt-0.5 truncate text-[20px] font-bold tabular-nums text-[var(--p-900)]" title={v}>{v}</div>
            <div className="mt-0.5 truncate text-[12.5px] text-[var(--ink-muted)]" title={sub}>{sub || "\u00a0"}</div>
          </div>
        ))}
      </div>

      {/* 연도 눈금: 왼쪽은 줄 이름 칸(40px + 간격 10px) */}
      <div className="grid grid-cols-[40px_1fr] gap-x-2.5 mb-1.5">
        <div />
        <div className="relative h-[18px]">
          {years.map((y) => {
            const left = pos(new Date(y, 0, 1).getTime());
            if (left < 0 || left > 100) return null;
            return (
              <span
                key={y}
                className="absolute top-0 -translate-x-1/2 text-[12.5px] tabular-nums text-[var(--ink-muted)]"
                style={{ left: `${left}%` }}
              >
                {y}
              </span>
            );
          })}
        </div>
      </div>

      {/* 연도 세로 격자는 막대 칸에만. 세그먼트 레이어는 clip 하지 않음(tooltip 이 밖으로 나와야 함) */}
      <div className="relative">
        <div className="absolute top-0 bottom-0 left-[50px] right-0 overflow-hidden pointer-events-none">
          {years.map((y) => {
            const left = pos(new Date(y, 0, 1).getTime());
            if (left < 0 || left > 100) return null;
            return <div key={y} className="absolute top-0 bottom-0 w-px bg-[var(--line)]" style={{ left: `${left}%` }} />;
          })}
        </div>
        <TimelineTrack career={carBars} education={eduBars} />
      </div>

      {/* 범례 */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-3">
        {car.some((s) => !working(s)) && <Legend label="경력" fill={FILL.car} />}
        {car.some(working) && <Legend label="재직" fill={FILL.job} />}
        {edu.some((s) => !studying(s)) && <Legend label="학력" fill={FILL.edu} />}
        {edu.some(studying) && <Legend label="재학" fill={FILL.study} />}
        {edu.some((s) => s.end === null && !studying(s)) && (
          <span className="text-[13px] text-[var(--ink-soft)]">흐리게 표시된 끝부분은 종료일이 기재되지 않은 학력입니다.</span>
        )}
      </div>
    </div>
  );
}

function Legend({ label, fill }: { label: string; fill: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] text-[var(--ink-muted)]">
      <span className="h-2.5 w-3.5 rounded-[2px]" style={{ background: fill }} />
      {label}
    </span>
  );
}
