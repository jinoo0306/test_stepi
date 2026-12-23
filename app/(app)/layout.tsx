import { Suspense } from "react";
import DeniedNotice from "@/components/denied-notice";
import SessionTimer from "@/components/session-timer";
import Sidebar from "@/components/sidebar";
import { viewerIsReviewer } from "@/lib/api";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[var(--bg)]">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 btn-primary">
        본문 바로가기
      </a>
      <Sidebar reviewer={await viewerIsReviewer()} />
      <main id="main" tabIndex={-1} className="flex-1 min-w-0 bg-[var(--bg)] outline-none">
        <div className="relative">
          <SessionTimer />
        </div>
        <Suspense fallback={null}>
          <DeniedNotice />
        </Suspense>
        {children}
      </main>
    </div>
  );
}
