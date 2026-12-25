import { haversineDistanceKm } from "@/stats/engine";
import type { Checkpoint } from "@/domain/types";
import type { AnalyzedTrack, EnrichedGpsPoint, GpsFileFormat, TrackMetrics } from "./types";

/**
 * Zwarty zapis punktu GPS jako krotka:
 * [lat5, lon5, eleRoundedOrNull, elapsedSecOrNull, hrOrNull, segmentIndex]
 * Brak powtarzanych nazw kluczy zmniejsza rozmiar JSON o ~65–75%.
 */
export type CompactGpsTuple = [
  number,
  number,
  number | null,
  number | null,
  number | null,
  number,
];

export interface CompactGpsTrackPayload {
  v: 1;
  format: GpsFileFormat;
  trackName?: string;
  startedAt: string | null;
  rawPointCount: number;
  checkpoints: Checkpoint[];
  metrics: TrackMetrics;
  pts: CompactGpsTuple[];
}

function roundCoord(val: number): number {
  return Math.round(val * 100000) / 100000; // ~1.1 m dokładności
}

/**
 * Przekształca pełną przeanalizowaną trasę na mały, odchudzony obiekt JSON
 * gotowy do zapisania w bazie PostgreSQL / JSONB (zwykle 20–120 KB zamiast kilku MB).
 */
export function compactAnalyzedTrack(
  analyzed: AnalyzedTrack,
  maxPoints = 1200,
): CompactGpsTrackPayload {
  const source = analyzed.points;
  const rawPointCount = source.length;

  let selectedIndices: number[];
  if (source.length <= maxPoints) {
    selectedIndices = source.map((_, idx) => idx);
  } else {
    const chosen = new Set<number>();
    chosen.add(0);
    chosen.add(source.length - 1);

    // Zachowaj granice segmentów oraz postoje
    for (let i = 1; i < source.length; i++) {
      if (source[i].segmentIndex !== source[i - 1].segmentIndex) {
        chosen.add(i - 1);
        chosen.add(i);
      }
    }

    // Równomierne próbkowanie pozostałych punktów do limitu maxPoints
    const safeMax = Math.max(2, maxPoints);
    const step = (source.length - 1) / (safeMax - 1);
    for (let k = 0; k < safeMax; k++) {
      chosen.add(Math.min(source.length - 1, Math.round(k * step)));
    }

    selectedIndices = [...chosen].sort((a, b) => a - b);
  }

  const pts: CompactGpsTuple[] = selectedIndices.map((idx) => {
    const p = source[idx];
    const ele =
      p.smoothedEle !== null && p.smoothedEle !== undefined
        ? Math.round(p.smoothedEle)
        : p.ele !== null && p.ele !== undefined
          ? Math.round(p.ele)
          : null;
    const hr = p.hr !== null && p.hr !== undefined ? Math.round(p.hr) : null;
    return [
      roundCoord(p.lat),
      roundCoord(p.lon),
      ele,
      p.elapsedSeconds,
      hr,
      p.segmentIndex,
    ];
  });

  return {
    v: 1,
    format: analyzed.format,
    trackName: analyzed.trackName,
    startedAt: analyzed.startedAt,
    rawPointCount,
    checkpoints: analyzed.checkpoints,
    metrics: analyzed.metrics,
    pts,
  };
}

/**
 * Odtwarza pełny obiekt AnalyzedTrack z lekkiego payloadu JSON z bazy.
 */
export function expandCompactTrack(compact: CompactGpsTrackPayload): AnalyzedTrack {
  const parsedStart = compact.startedAt ? Date.parse(compact.startedAt) : NaN;
  const startedMs = Number.isFinite(parsedStart) ? parsedStart : null;
  const points: EnrichedGpsPoint[] = [];
  const simplifiedMapPoints: Array<{ lat: number; lon: number; segmentIndex: number }> = [];

  let cumulativeDistanceMeters = 0;

  for (let i = 0; i < compact.pts.length; i++) {
    const [lat, lon, ele, elapsedSeconds, hr, segmentIndex] = compact.pts[i];
    let speedKmh: number | null = null;

    if (i > 0) {
      const prev = compact.pts[i - 1];
      const sameSeg = prev[5] === segmentIndex;
      const stepDistM = sameSeg ? haversineDistanceKm(prev[0], prev[1], lat, lon) * 1000 : 0;
      cumulativeDistanceMeters += stepDistM;

      const prevElapsed = prev[3];
      if (sameSeg && elapsedSeconds !== null && prevElapsed !== null && elapsedSeconds > prevElapsed) {
        const dtSec = elapsedSeconds - prevElapsed;
        speedKmh = stepDistM / 1000 / (dtSec / 3600);
      }
    }

    const timeIso =
      startedMs !== null && elapsedSeconds !== null
        ? new Date(startedMs + elapsedSeconds * 1000).toISOString()
        : null;

    points.push({
      lat,
      lon,
      ele,
      smoothedEle: ele,
      time: timeIso,
      hr,
      segmentIndex,
      cumulativeDistanceMeters,
      elapsedSeconds,
      speedKmh,
    });

    simplifiedMapPoints.push({ lat, lon, segmentIndex });
  }

  return {
    format: compact.format,
    trackName: compact.trackName,
    startedAt: compact.startedAt,
    points,
    simplifiedMapPoints,
    checkpoints: compact.checkpoints ?? [],
    metrics: compact.metrics,
  };
}

export function estimateJsonByteSize(obj: unknown): number {
  return new TextEncoder().encode(JSON.stringify(obj)).byteLength;
}
