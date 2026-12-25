import { haversineDistanceKm } from "@/stats/engine";
import type { GPSPoint } from "@/domain/types";
import type {
  AnalyzedTrack,
  EnrichedGpsPoint,
  KmSplit,
  RawGpsParseResult,
  StopSegment,
} from "./types";

const MAX_PLAUSIBLE_SPEED_KMH = 45; // Powyżej 45 km/h na pieszym/biegowym śladzie uznajemy za skok GPS
const STOP_SPEED_THRESHOLD_KMH = 0.8;
const MIN_STOP_DURATION_SECONDS = 20;
const ELEVATION_HYSTERESIS_METERS = 2.5;

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  return haversineDistanceKm(lat1, lon1, lat2, lon2) * 1000;
}

function parseTimeMs(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Wygładza wysokość średnią ruchomą o oknie 5 punktów (redukcja szumu GPS barometrycznego/wysokościowego).
 */
function smoothElevations(points: Array<number | null | undefined>): Array<number | null> {
  const result: Array<number | null> = [];
  for (let i = 0; i < points.length; i++) {
    const val = points[i];
    if (typeof val !== "number" || !Number.isFinite(val)) {
      result.push(null);
      continue;
    }
    let sum = 0;
    let count = 0;
    for (let j = Math.max(0, i - 2); j <= Math.min(points.length - 1, i + 2); j++) {
      const n = points[j];
      if (typeof n === "number" && Number.isFinite(n)) {
        sum += n;
        count += 1;
      }
    }
    result.push(count > 0 ? sum / count : null);
  }
  return result;
}

/**
 * Uproszczenie geometrii Ramer-Douglas-Peucker wyłącznie do szybkiego rysowania mapy.
 */
function simplifySegmentRdp(
  pts: Array<{ lat: number; lon: number; segmentIndex: number }>,
  epsilonDeg = 0.00008,
): Array<{ lat: number; lon: number; segmentIndex: number }> {
  if (pts.length <= 2) return pts;

  const first = pts[0];
  const last = pts[pts.length - 1];
  let maxDist = 0;
  let maxIdx = 0;

  const dx = last.lon - first.lon;
  const dy = last.lat - first.lat;
  const lenSq = dx * dx + dy * dy;

  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i];
    let dist = 0;
    if (lenSq === 0) {
      dist = Math.hypot(p.lon - first.lon, p.lat - first.lat);
    } else {
      const t = ((p.lon - first.lon) * dx + (p.lat - first.lat) * dy) / lenSq;
      const projX = first.lon + t * dx;
      const projY = first.lat + t * dy;
      dist = Math.hypot(p.lon - projX, p.lat - projY);
    }
    if (dist > maxDist) {
      maxDist = dist;
      maxIdx = i;
    }
  }

  if (maxDist > epsilonDeg) {
    const left = simplifySegmentRdp(pts.slice(0, maxIdx + 1), epsilonDeg);
    const right = simplifySegmentRdp(pts.slice(maxIdx), epsilonDeg);
    return [...left.slice(0, -1), ...right];
  }
  return [first, last];
}

export function analyzeGpsTrack(raw: RawGpsParseResult): AnalyzedTrack {
  const cleanedPoints: Array<{ pt: GPSPoint; segmentIndex: number }> = [];
  let filteredJumpCount = 0;

  // 1. Filtrowanie nierealistycznych skoków współrzędnych w ramach każdego segmentu
  raw.segments.forEach((seg, segmentIndex) => {
    let lastValid: GPSPoint | null = null;
    for (const pt of seg) {
      if (
        !Number.isFinite(pt.lat) ||
        !Number.isFinite(pt.lon) ||
        pt.lat < -90 ||
        pt.lat > 90 ||
        pt.lon < -180 ||
        pt.lon > 180
      ) {
        filteredJumpCount += 1;
        continue;
      }
      if (lastValid) {
        const distM = haversineMeters(lastValid.lat, lastValid.lon, pt.lat, pt.lon);
        const t1 = parseTimeMs(lastValid.time);
        const t2 = parseTimeMs(pt.time);
        if (t1 !== null && t2 !== null) {
          const dtSec = (t2 - t1) / 1000;
          if (dtSec > 0) {
            const speedKmh = distM / 1000 / (dtSec / 3600);
            if (speedKmh > MAX_PLAUSIBLE_SPEED_KMH && distM > 60) {
              filteredJumpCount += 1;
              continue;
            }
          }
        } else if (distM > 2000) {
          // Skok > 2 km między sąsiednimi punktami bez czasu
          filteredJumpCount += 1;
          continue;
        }
      }
      cleanedPoints.push({ pt, segmentIndex });
      lastValid = pt;
    }
  });

  if (cleanedPoints.length === 0) {
    throw new Error("Po odfiltrowaniu błędów GPS nie pozostały żadne prawidłowe punkty trasy.");
  }

  const firstTimeMs = cleanedPoints
    .map((x) => parseTimeMs(x.pt.time))
    .find((t): t is number => t !== null) ?? null;

  const hasTimestamps = firstTimeMs !== null;
  const smoothedEles = smoothElevations(cleanedPoints.map((x) => x.pt.ele));
  const hasElevation = smoothedEles.some((e) => e !== null);

  const enriched: EnrichedGpsPoint[] = [];
  let cumulativeDistanceMeters = 0;
  let movingTimeSeconds = 0;
  let stoppedTimeSeconds = 0;
  let maxSpeedKmh = 0;

  const stops: StopSegment[] = [];
  let currentStopStart: { lat: number; lon: number; elapsed: number } | null = null;
  let currentStopDuration = 0;

  for (let i = 0; i < cleanedPoints.length; i++) {
    const { pt, segmentIndex } = cleanedPoints[i];
    const tMs = parseTimeMs(pt.time);
    const elapsedSeconds =
      firstTimeMs !== null && tMs !== null ? Math.max(0, Math.round((tMs - firstTimeMs) / 1000)) : null;

    let speedKmh: number | null = null;

    if (i > 0) {
      const prev = cleanedPoints[i - 1];
      const sameSegment = prev.segmentIndex === segmentIndex;
      const prevEnriched = enriched[i - 1];
      const stepDistM = sameSegment
        ? haversineMeters(prev.pt.lat, prev.pt.lon, pt.lat, pt.lon)
        : 0;
      cumulativeDistanceMeters += stepDistM;

      const prevT = parseTimeMs(prev.pt.time);
      if (sameSegment && tMs !== null && prevT !== null && tMs > prevT) {
        const dtSec = (tMs - prevT) / 1000;
        // Przerwy powyżej 15 minut w zapisie uznajemy za pauzę/postój, nie ruch
        if (dtSec > 900) {
          stoppedTimeSeconds += dtSec;
          stops.push({
            lat: pt.lat,
            lon: pt.lon,
            startElapsedSeconds: prevEnriched.elapsedSeconds ?? 0,
            durationSeconds: Math.round(dtSec),
          });
        } else {
          speedKmh = stepDistM / 1000 / (dtSec / 3600);
          if (speedKmh > maxSpeedKmh && speedKmh <= MAX_PLAUSIBLE_SPEED_KMH) {
            maxSpeedKmh = speedKmh;
          }
          if (speedKmh < STOP_SPEED_THRESHOLD_KMH) {
            stoppedTimeSeconds += dtSec;
            if (!currentStopStart) {
              currentStopStart = {
                lat: pt.lat,
                lon: pt.lon,
                elapsed: prevEnriched.elapsedSeconds ?? 0,
              };
              currentStopDuration = dtSec;
            } else {
              currentStopDuration += dtSec;
            }
          } else {
            movingTimeSeconds += dtSec;
            if (currentStopStart && currentStopDuration >= MIN_STOP_DURATION_SECONDS) {
              stops.push({
                lat: currentStopStart.lat,
                lon: currentStopStart.lon,
                startElapsedSeconds: currentStopStart.elapsed,
                durationSeconds: Math.round(currentStopDuration),
              });
            }
            currentStopStart = null;
            currentStopDuration = 0;
          }
        }
      }
    }

    enriched.push({
      ...pt,
      segmentIndex,
      cumulativeDistanceMeters,
      elapsedSeconds,
      smoothedEle: smoothedEles[i],
      speedKmh,
    });
  }

  if (currentStopStart && currentStopDuration >= MIN_STOP_DURATION_SECONDS) {
    stops.push({
      lat: currentStopStart.lat,
      lon: currentStopStart.lon,
      startElapsedSeconds: currentStopStart.elapsed,
      durationSeconds: Math.round(currentStopDuration),
    });
  }

  // Suma podejść i zejść po wygładzeniu z progiem histerezy
  let elevationGainMeters: number | null = null;
  let elevationLossMeters: number | null = null;
  let minElevationMeters: number | null = null;
  let maxElevationMeters: number | null = null;

  if (hasElevation) {
    let gain = 0;
    let loss = 0;
    let anchor: number | null = null;
    let minE = Infinity;
    let maxE = -Infinity;

    for (const p of enriched) {
      const e = p.smoothedEle;
      if (e === null || e === undefined) continue;
      if (e < minE) minE = e;
      if (e > maxE) maxE = e;
      if (anchor === null) {
        anchor = e;
        continue;
      }
      const diff = e - anchor;
      if (diff >= ELEVATION_HYSTERESIS_METERS) {
        gain += diff;
        anchor = e;
      } else if (diff <= -ELEVATION_HYSTERESIS_METERS) {
        loss += Math.abs(diff);
        anchor = e;
      }
    }
    elevationGainMeters = Math.round(gain);
    elevationLossMeters = Math.round(loss);
    minElevationMeters = Number.isFinite(minE) ? Math.round(minE) : null;
    maxElevationMeters = Number.isFinite(maxE) ? Math.round(maxE) : null;
  }

  // Tętno
  const hrValues = enriched
    .map((p) => p.hr)
    .filter((h): h is number => typeof h === "number" && Number.isFinite(h) && h > 20);
  const hasHeartRate = hrValues.length > 0;
  const avgHeartRate = hasHeartRate
    ? Math.round(hrValues.reduce((a, b) => a + b, 0) / hrValues.length)
    : null;
  let maxHeartRate: number | null = null;
  if (hasHeartRate) {
    let m = -Infinity;
    for (const h of hrValues) {
      if (h > m) m = h;
    }
    maxHeartRate = m;
  }

  // Czas całkowity i prędkość
  const lastElapsed = [...enriched]
    .reverse()
    .map((p) => p.elapsedSeconds)
    .find((t): t is number => t !== null);
  const totalTimeSeconds = hasTimestamps && lastElapsed !== undefined ? lastElapsed : null;

  const avgSpeedKmh =
    totalTimeSeconds && totalTimeSeconds > 0
      ? Number((cumulativeDistanceMeters / 1000 / (totalTimeSeconds / 3600)).toFixed(2))
      : null;
  const avgPaceSecPerKm =
    totalTimeSeconds && cumulativeDistanceMeters > 0
      ? Math.round(totalTimeSeconds / (cumulativeDistanceMeters / 1000))
      : null;

  // Międzyczasy kilometrowe
  const kmSplits: KmSplit[] = [];
  let nextKmTarget = 1000;
  let splitStartIdx = 0;

  for (let i = 1; i < enriched.length; i++) {
    if (enriched[i].cumulativeDistanceMeters >= nextKmTarget || i === enriched.length - 1) {
      const startPt = enriched[splitStartIdx];
      const endPt = enriched[i];
      const splitDist = endPt.cumulativeDistanceMeters - startPt.cumulativeDistanceMeters;
      if (splitDist < 100 && i === enriched.length - 1 && kmSplits.length > 0) {
        break;
      }
      const splitTime =
        startPt.elapsedSeconds !== null && endPt.elapsedSeconds !== null
          ? Math.max(0, endPt.elapsedSeconds - startPt.elapsedSeconds)
          : null;

      let splitGain: number | null = null;
      if (hasElevation) {
        let g = 0;
        let lastEle = startPt.smoothedEle ?? null;
        for (let k = splitStartIdx + 1; k <= i; k++) {
          const cur = enriched[k].smoothedEle ?? null;
          if (cur !== null && lastEle !== null && cur > lastEle) {
            g += cur - lastEle;
          }
          if (cur !== null) lastEle = cur;
        }
        splitGain = Math.round(g);
      }

      const splitHrs = enriched
        .slice(splitStartIdx, i + 1)
        .map((p) => p.hr)
        .filter((h): h is number => typeof h === "number" && h > 20);

      kmSplits.push({
        kmIndex: kmSplits.length + 1,
        distanceMeters: Math.round(splitDist),
        splitTimeSeconds: splitTime,
        paceSecPerKm:
          splitTime !== null && splitDist > 0 ? Math.round(splitTime / (splitDist / 1000)) : null,
        elevationGainMeters: splitGain,
        avgHeartRate:
          splitHrs.length > 0
            ? Math.round(splitHrs.reduce((a, b) => a + b, 0) / splitHrs.length)
            : null,
      });

      splitStartIdx = i;
      nextKmTarget += 1000;
    }
  }

  // Uproszczona geometria do rysowania mapy (podzielona po segmentach)
  const simplifiedMapPoints: Array<{ lat: number; lon: number; segmentIndex: number }> = [];
  let maxSegmentIndex = 0;
  for (const p of enriched) {
    if (p.segmentIndex > maxSegmentIndex) maxSegmentIndex = p.segmentIndex;
  }
  const segCount = maxSegmentIndex + 1;
  for (let s = 0; s < segCount; s++) {
    const segPts = enriched
      .filter((p) => p.segmentIndex === s)
      .map((p) => ({ lat: p.lat, lon: p.lon, segmentIndex: s }));
    if (segPts.length > 0) {
      simplifiedMapPoints.push(...simplifySegmentRdp(segPts));
    }
  }

  const estimatedParts: string[] = [];
  if (raw.deviceReported?.distanceMeters) {
    estimatedParts.push(
      `Zegarek zapisał dystans ${(raw.deviceReported.distanceMeters / 1000).toFixed(2)} km`,
    );
  }
  estimatedParts.push(
    hasElevation
      ? "podejścia/zejścia oszacowane przez aplikację po wygładzeniu wysokości"
      : "brak danych wysokościowych w pliku",
  );
  if (!hasTimestamps) {
    estimatedParts.push("brak znaczników czasu (tylko geometria trasy)");
  }

  return {
    format: raw.format,
    trackName: raw.trackName,
    startedAt: firstTimeMs !== null ? new Date(firstTimeMs).toISOString() : null,
    points: enriched,
    simplifiedMapPoints,
    checkpoints: raw.waypoints,
    metrics: {
      distanceMeters: Math.round(cumulativeDistanceMeters),
      totalTimeSeconds,
      movingTimeSeconds: hasTimestamps ? Math.round(movingTimeSeconds) : null,
      stoppedTimeSeconds: hasTimestamps ? Math.round(stoppedTimeSeconds) : null,
      avgSpeedKmh,
      maxSpeedKmh: hasTimestamps && maxSpeedKmh > 0 ? Number(maxSpeedKmh.toFixed(2)) : null,
      avgPaceSecPerKm,
      elevationGainMeters,
      elevationLossMeters,
      minElevationMeters,
      maxElevationMeters,
      avgHeartRate,
      maxHeartRate,
      hasTimestamps,
      hasElevation,
      hasHeartRate,
      filteredJumpCount,
      segmentCount: raw.segments.length,
      estimatedMetricsNote: estimatedParts.join(" • "),
      kmSplits,
      stops,
    },
  };
}
