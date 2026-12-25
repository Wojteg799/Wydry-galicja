"use client";

import React, { useMemo } from "react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
} from "recharts";
import type { AnalyzedTrack } from "@/gps/types";

interface ChartPoint {
  distanceKm: number;
  elevationM: number;
  lat: number;
  lon: number;
  elapsedSec: number | null;
}

export function ElevationProfileChart({
  track,
  color,
  athleteName,
  onHoverPoint,
}: {
  track: AnalyzedTrack;
  color: string;
  athleteName: string;
  onHoverPoint: (pt: { lat: number; lon: number; label: string } | null) => void;
}) {
  const data = useMemo<ChartPoint[]>(() => {
    const pts = track.points.filter((p) => p.smoothedEle !== null && p.smoothedEle !== undefined);
    if (pts.length === 0) return [];

    // Downsampling do maks. ~250 punktów dla płynnej responsywności
    const step = Math.max(1, Math.floor(pts.length / 250));
    const sampled: ChartPoint[] = [];
    for (let i = 0; i < pts.length; i += step) {
      const p = pts[i];
      sampled.push({
        distanceKm: Number((p.cumulativeDistanceMeters / 1000).toFixed(2)),
        elevationM: Math.round(p.smoothedEle as number),
        lat: p.lat,
        lon: p.lon,
        elapsedSec: p.elapsedSeconds,
      });
    }
    return sampled;
  }, [track]);

  if (data.length === 0) {
    return (
      <div
        className="rounded-2xl border p-5 text-sm"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-muted)",
        }}
      >
        Plik trasy ({athleteName}) nie zawiera danych wysokościowych — profil wysokościowy jest
        niedostępny.
      </div>
    );
  }

  return (
    <section
      className="rounded-2xl border p-5"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h3 className="font-bold">Profil wysokościowy — {athleteName}</h3>
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>
            Najedź kursorem na wykres, aby zobaczyć odpowiadające miejsce na mapie.
          </p>
        </div>
        <span className="text-xs font-semibold" style={{ color }}>
          Min {track.metrics.minElevationMeters ?? "—"} m • Max{" "}
          {track.metrics.maxElevationMeters ?? "—"} m
        </span>
      </div>

      <div onMouseLeave={() => onHoverPoint(null)}>
        <ResponsiveContainer width="100%" height={220}>
          <AreaChart
            data={data}
            onMouseMove={(state) => {
              const rawIdx = state?.activeTooltipIndex;
              const idx =
                typeof rawIdx === "number"
                  ? rawIdx
                  : typeof rawIdx === "string"
                    ? Number.parseInt(rawIdx, 10)
                    : -1;
              const pt = Number.isFinite(idx) && idx >= 0 ? data[idx] : undefined;
              if (pt) {
                onHoverPoint({
                  lat: pt.lat,
                  lon: pt.lon,
                  label: `${athleteName}: ${pt.distanceKm} km • ${pt.elevationM} m n.p.m.`,
                });
              }
            }}
          >
            <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
            <XAxis dataKey="distanceKm" unit=" km" tick={{ fontSize: 11 }} />
            <YAxis domain={["auto", "auto"]} unit=" m" tick={{ fontSize: 11 }} />
            <RechartsTooltip
              formatter={(value) => [`${String(value)} m n.p.m.`, "Wysokość"]}
              labelFormatter={(label) => `Dystans: ${String(label)} km`}
            />
            <Area
              type="monotone"
              dataKey="elevationM"
              stroke={color}
              fill={color}
              fillOpacity={0.2}
              strokeWidth={2}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
