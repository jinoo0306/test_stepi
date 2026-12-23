import UploadForm from "../../prelim/new/upload-form";

// 업로드 입구는 이 화면 하나(PRELIM-003 CHG-002). 논문은 첨부 실적 ZIP 에서 넘김(CHG-003)
export default async function NewJobPage({ searchParams }: { searchParams: Promise<{ from?: string | string[] }> }) {
  const fromPrelim = (await searchParams).from === "prelim";
  // 입구가 바뀌면 체크 기본값부터 다시 잡도록 새로 그림
  return <UploadForm key={String(fromPrelim)} fromPrelim={fromPrelim} />;
}
