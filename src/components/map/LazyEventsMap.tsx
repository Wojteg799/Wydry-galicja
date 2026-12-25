"use client";

import dynamic from "next/dynamic";
import type { LeafletEventsMapProps } from "./LeafletEventsMap";

const DynamicLeafletEventsMap = dynamic(
  () => import("./LeafletEventsMap").then((mod) => mod.LeafletEventsMap),
  {
    ssr: false,
    loading: () => (
      <div
        className="flex h-[540px] w-full items-center justify-center rounded-2xl border text-sm"
        style={{
          backgroundColor: "var(--bg-surface-muted)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-muted)",
        }}
      >
        Ładowanie mapy OpenStreetMap...
      </div>
    ),
  },
);

export function LazyEventsMap(props: LeafletEventsMapProps) {
  return <DynamicLeafletEventsMap {...props} />;
}

export type { MapMarkerItem } from "./LeafletEventsMap";
