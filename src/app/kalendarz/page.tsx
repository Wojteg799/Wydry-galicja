import { Suspense } from "react";
import { LightweightCalendar } from "@/components/calendar/LightweightCalendar";

export default function CalendarPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-10 w-64 animate-pulse rounded-xl bg-black/10 dark:bg-white/10" />
          <div className="h-96 animate-pulse rounded-2xl bg-black/10 dark:bg-white/10" />
        </div>
      }
    >
      <LightweightCalendar />
    </Suspense>
  );
}
