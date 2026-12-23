import { Search } from "lucide-react";

/** 목록 위 상태 필터와 이름 검색. 검토 현황·분석 현황이 같이 씀 */
export default function ListFilter<K extends string>({
  filters,
  value,
  onPick,
  q,
  onQ,
  placeholder,
}: {
  filters: { id: K; label: string; n: number }[];
  value: string;
  onPick: (id: K) => void;
  q: string;
  onQ: (q: string) => void;
  placeholder: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <div role="group" aria-label="상태 필터" className="flex gap-0.5 rounded-md border border-[var(--line-strong)] p-[3px]">
        {filters.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={f.id === value}
            onClick={() => onPick(f.id)}
            className={`min-h-8 rounded px-3 py-1.5 text-[13.5px] whitespace-nowrap transition ${
              f.id === value ? "bg-[var(--primary)] text-white" : "text-[var(--ink-muted)] hover:bg-[var(--bg-2)]"
            }`}
          >
            {f.label} <span className="tabular-nums opacity-75">{f.n}</span>
          </button>
        ))}
      </div>
      <label className="flex h-10 w-[240px] items-center gap-2 rounded-md border border-[var(--line-strong)] px-3 text-[var(--ink-muted)] focus-within:border-[var(--primary)]">
        <Search size={15} aria-hidden />
        <input
          type="search"
          aria-label={placeholder}
          placeholder={placeholder}
          value={q}
          onChange={(e) => onQ(e.target.value)}
          className="w-full bg-transparent text-[14.5px] text-[var(--ink)] outline-none"
        />
      </label>
    </div>
  );
}
