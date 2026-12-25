"use client";

import dynamic from "next/dynamic";
import type { LeafletGpsMapProps } from "./LeafletGpsMap";

const DynamicLeafletGpsMap = dynamic(
  () => import("./LeafletGpsMap").then((mod) => mod.LeafletGpsMap),
  {
    ssr: false,
    loading: () => (
      <div
        className="flex h-[460px] w-full items-center justify-center rounded-2xl border text-sm"
        style={{
          backgroundColor: "var(--bg-surface-muted)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-muted)",
        }}
      >
        Ładowanie mapy śladów GPS...
      </div>
    ),
  },
);

export function LazyGpsMap(props: LeafletGpsMapProps) {
  return <DynamicLeafletGpsMap {...props} />;
}
