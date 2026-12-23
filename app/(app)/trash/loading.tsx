import { SkeletonTable } from "@/components/page-skeleton";
import { TrashHeader } from "./trash-head";

export default function Loading() {
  return (
    <div className="px-6 lg:px-10 py-9 max-w-[1480px] mx-auto">
      <TrashHeader />
      <section className="mt-8">
        <SkeletonTable />
      </section>
    </div>
  );
}
