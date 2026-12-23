const norm = (s: string | null) => (s ?? "").replace(/\s+/g, "");
// 근거 칸 강조를 지우기까지(ms, 12/7 김준영 "5초쯤")
const HIT_MS = 5000;
let hitTimer: ReturnType<typeof setTimeout> | undefined;
let talentAsk: { quote: string; at: number } | null = null;

/** 인재상 근거의 인용을 한 번 가져감. 인재상 칸이 판정을 불러온 뒤 그 문항의 창을 여는 데 씀 */
export function takeTalentAsk(): string | null {
  const t = talentAsk;
  talentAsk = null;
  return t && Date.now() - t.at < HIT_MS ? t.quote : null;
}

/** 상세 화면 칸(data-ask)으로 탭을 옮기고 스크롤해 강조함(분석 결과 질문, 리뷰 모아 보기). 같은 칸이 여럿이면 quote 가 든 칸, 화면에 없으면 missing 을 부름 */
export function showSource(section: string, quote: string | null, missing: () => void) {
  // 기본 정보(머리 카드)는 탭 밖이라 탭을 옮기지 않음
  if (section !== "profile")
    window.dispatchEvent(
      new CustomEvent("detail-tab", {
        detail: section === "talent" ? "talent" : section === "research_summary" ? "paper" : "essay",
      }),
    );
  // 인재상 칸이 이미 판정을 불러왔으면 바로, 아니면 불러온 뒤 가져감
  talentAsk = section === "talent" && quote ? { quote, at: Date.now() } : null;
  if (talentAsk) window.dispatchEvent(new Event("talent-ask"));
  // 누른 단추가 숨은 탭에 남으면 찾은 칸으로 초점을 옮김(키보드로 이어 가게)
  const from = document.activeElement as HTMLElement | null;
  const q = norm(quote);
  let tries = 0;
  const go = () => {
    // 앞 근거 강조는 새 칸을 찾지 못해도 지움
    document.querySelectorAll(".ask-hit").forEach((e) => e.classList.remove("ask-hit"));
    clearTimeout(hitTimer);
    const els = [...document.querySelectorAll<HTMLElement>(`[data-ask="${CSS.escape(section)}"]`)];
    const el = els.find((e) => norm(e.textContent).includes(q)) ?? els[0];
    // 탭을 옮긴 화면이 그려질 때까지 기다림(숨은 탭 안 칸은 offsetParent 가 없음)
    if (!el?.offsetParent) {
      if (++tries < 20) setTimeout(go, 50);
      else missing();
      return;
    }
    el.classList.add("ask-hit");
    hitTimer = setTimeout(() => el.classList.remove("ask-hit"), HIT_MS);
    if (from && from !== document.body && !from.offsetParent) {
      el.tabIndex = -1;
      el.focus({ preventScroll: true });
    }
    // 카드가 화면 아래쪽을 차지하므로 강조 칸을 위쪽(140px)에 둠
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: window.scrollY + el.getBoundingClientRect().top - 140, behavior: calm ? "auto" : "smooth" });
  };
  setTimeout(go, 0);
}
