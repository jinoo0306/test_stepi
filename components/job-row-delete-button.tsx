"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { failText, api } from "@/lib/api";

export default function JobRowDeleteButton({
  jobId,
  label,
}: {
  jobId: string;
  label?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const onClick = (e: React.MouseEvent) => {
    // 행 자체가 <Link> 라서 navigation 막음
    e.preventDefault();
    e.stopPropagation();
    const name = label?.trim() || jobId;
    if (
      !confirm(
        `"${name}" 분석을 삭제 항목으로 이동합니다.\n진행 중인 분석은 자동으로 중단되며, 삭제 항목에서 복구할 수 있습니다. 계속하시겠습니까?`,
      )
    )
      return;
    startTransition(async () => {
      try {
        await api.softDeleteJob(jobId);
        router.refresh();
      } catch (err) {
        alert(failText(err, "삭제에 실패하였습니다."));
      }
    });
  };

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={pending}
      title="삭제 항목으로 이동"
      aria-label="삭제 항목으로 이동"
      className="shrink-0 grid place-items-center h-9 w-9 rounded-[2px] border border-transparent text-[var(--ink-muted)] hover:border-[var(--bad)] hover:bg-[var(--bad)] hover:text-white transition disabled:opacity-50"
    >
      <Trash2 size={17} strokeWidth={2} />
    </button>
  );
}
