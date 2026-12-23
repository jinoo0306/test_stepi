"use client";

export default function Error({ unstable_retry }: { unstable_retry: () => void }) {
  return (
    <div className="px-8 lg:px-12 py-9 max-w-3xl mx-auto">
      <div className="mt-10 panel text-center py-16" role="alert">
        <h2 className="text-[22px] font-bold mb-2">화면을 불러오지 못하였습니다.</h2>
        <p className="text-[14px] text-[var(--ink-muted)] mb-6">잠시 후 다시 시도해 주십시오.</p>
        <button type="button" className="btn-primary" onClick={() => unstable_retry()}>
          다시 시도
        </button>
      </div>
    </div>
  );
}
