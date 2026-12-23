import { redirect } from "next/navigation";

// 업로드 입구는 한 화면(PRELIM-003 CHG-002). 검토 현황에서 온 것은 분석 체크 기본값만 다름
export default function PrelimNewPage() {
  redirect("/jobs/new?from=prelim");
}
