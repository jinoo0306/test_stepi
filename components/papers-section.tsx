"use client";

import { useCallback, useEffect, useState } from "react";
import { Upload } from "lucide-react";
import { failReason, failText, api, type PaperDetail, type PaperFile, type PaperStatus } from "@/lib/api";
import PaperCard from "@/components/paper-card";
import { Bar, Skeleton } from "@/components/page-skeleton";

const PENDING: PaperStatus[] = ["uploaded", "extracted", "extract_partial"];

/** readOnly: 리뷰어(ACCT-002). 논문 첨부·삭제·원문 PDF 없이 목록만 */
export default function PapersSection({
  jobId,
  applicantId,
  readOnly = false,
}: {
  jobId: string;
  applicantId: string;
  readOnly?: boolean;
}) {
  // null 이면 목록을 한 번도 받지 못한 것. 빈 배열(이력 없음)과 구별함
  const [files, setFiles] = useState<PaperFile[] | null>(null);
  const [details, setDetails] = useState<Record<number, PaperDetail | null>>({});
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const list = await api.listPapers(jobId, applicantId);
      // 분석 완료된 파일은 detail 미리 가져오기 (카드 렌더용). meta_only 는 file_id null 이라 제외
      // 실패해 null 로 둔 것은 다시 부르지 않음. details 가 바뀔 때마다 refresh 가 돌아 끝없이 요청하게 됨
      const needDetail = list.filter(
        (f): f is PaperFile & { file_id: number } =>
          f.file_id != null && f.status === "analyzed" && details[f.file_id] === undefined,
      );
      if (needDetail.length > 0) {
        const fetched = await Promise.all(
          needDetail.map((f) =>
            api.getPaperDetail(jobId, applicantId, f.file_id).catch(() => null),
          ),
        );
        setDetails((prev) => {
          const next = { ...prev };
          needDetail.forEach((f, i) => {
            next[f.file_id] = fetched[i];
          });
          return next;
        });
      }
      // 상세를 받은 뒤에 목록을 바꿔야 카드가 상세 조회 전 상태를 실패로 그리지 않음
      setFiles(list);
      setListError(null);
    } catch (e) {
      setListError(failReason(e));
    } finally {
      setLoading(false);
    }
  }, [jobId, applicantId, details]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // 처리중 파일 있으면 3초 폴링
  useEffect(() => {
    const hasPending = (files ?? []).some((f) => PENDING.includes(f.status));
    if (!hasPending) return;
    const timer = setInterval(refresh, 3000);
    return () => clearInterval(timer);
  }, [files, refresh]);

  const onUpload = async (file: File) => {
    setUploading(true);
    setError(null);
    try {
      await api.uploadPaper(jobId, applicantId, file);
      await refresh();
    } catch (e) {
      setError(failText(e, "논문 업로드에 실패하였습니다."));
    } finally {
      setUploading(false);
    }
  };

  const onDelete = async (fileId: number, name: string | null) => {
    if (!confirm(`${name ? `"${name}"\n` : ""}첨부한 논문을 삭제하시겠습니까?`)) return;
    try {
      await api.deletePaper(jobId, applicantId, fileId);
      setDetails((prev) => {
        const next = { ...prev };
        delete next[fileId];
        return next;
      });
      await refresh();
    } catch (e) {
      setError(failText(e, "논문 삭제에 실패하였습니다."));
    }
  };

  return (
    <div className="space-y-8">
      {/* 업로드 영역. 처음 불러오는 동안은 같은 크기 막대 */}
      {readOnly ? null : files === null && loading ? (
        <Bar className="h-[70px] w-full" />
      ) : (
      <label
        className="flex items-center justify-center gap-2 border border-dashed border-[var(--line-strong)] py-6 cursor-pointer hover:bg-[var(--bg-2)] transition has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--ink)]"
      >
        <Upload size={14} className="text-[var(--ink-muted)]" />
        <span className="text-[13px] text-[var(--ink-muted)]">
          {uploading ? "업로드 중" : "PDF 논문 첨부 (파일 1개당 최대 50MB)"}
        </span>
        <input
          type="file"
          accept="application/pdf,.pdf"
          className="sr-only"
          disabled={uploading || loading}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onUpload(f);
            e.target.value = "";
          }}
        />
      </label>
      )}

      {error && (
        <div className="text-[12px] text-red-600 border border-red-200 px-3 py-2">
          {error}
        </div>
      )}

      {listError && (
        <div className="text-[12px] text-red-600 border border-red-200 px-3 py-2">
          {files === null
            ? "학술지 게재 이력을 불러오지 못하였습니다. 잠시 후 새로고침해 주십시오."
            : "학술지 게재 이력을 다시 불러오지 못해 이전 목록을 표시합니다."}
          <div className="mt-1 break-all">{listError}</div>
        </div>
      )}

      {files === null ? (
        loading && (
          <Skeleton label="학술지 게재 이력을 불러오는 중입니다" className="space-y-10">
            {[0, 1].map((i) => (
              <div key={i}>
                <Bar className="h-6 w-[min(560px,90%)]" />
                <Bar className="mt-3 h-4 w-[min(320px,60%)]" />
                <Bar className="mt-5 h-4 w-full" />
                <Bar className="mt-2 h-4 w-[min(640px,85%)]" />
              </div>
            ))}
          </Skeleton>
        )
      ) : files.length === 0 ? (
        <p className="text-[13px] text-[var(--ink-muted)]">
          학술지 게재 이력이 없습니다. 지원정보 엑셀 또는 논문 PDF를 업로드하면 등록됩니다.
        </p>
      ) : (
        <div className="space-y-10">
          {files.map((f) => (
            <PaperCard
              key={f.file_id ?? `meta-${f.paper_id}`}
              file={f}
              detail={f.file_id != null ? (details[f.file_id] ?? null) : null}
              jobId={jobId}
              applicantId={applicantId}
              onDelete={readOnly ? undefined : () => f.file_id != null && onDelete(f.file_id, f.original_filename)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
