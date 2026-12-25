import { Suspense } from "react";
import { DashboardView } from "@/components/dashboard/DashboardView";

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-10 w-80 animate-pulse rounded-xl bg-black/10 dark:bg-white/10" />
          <div className="h-44 animate-pulse rounded-2xl bg-black/10 dark:bg-white/10" />
          <div className="grid grid-cols-3 gap-4">
            <div className="h-28 animate-pulse rounded-2xl bg-black/10 dark:bg-white/10" />
            <div className="h-28 animate-pulse rounded-2xl bg-black/10 dark:bg-white/10" />
            <div className="h-28 animate-pulse rounded-2xl bg-black/10 dark:bg-white/10" />
          </div>
        </div>
      }
    >
      <DashboardView />
    </Suspense>
  );
}
