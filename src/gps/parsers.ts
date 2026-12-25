import FitParser from "fit-file-parser";
import type { Checkpoint, GPSPoint } from "@/domain/types";
import type { GpsFileFormat, RawGpsParseResult } from "./types";

function extractTagValue(block: string, tagName: string): string | null {
  const re = new RegExp(`<(?:[a-zA-Z0-9_-]+:)?${tagName}[^>]*>([\\s\\S]*?)<\\/(?:[a-zA-Z0-9_-]+:)?${tagName}>`, "i");
  const match = re.exec(block);
  return match ? match[1].trim() : null;
}

function extractAttr(tag: string, attrName: string): string | null {
  const re = new RegExp(`${attrName}\\s*=\\s*["']([^"']+)["']`, "i");
  const match = re.exec(tag);
  return match ? match[1].trim() : null;
}

function parseOptionalNumber(raw: string | null): number | null {
  if (!raw) return null;
  const n = Number.parseFloat(raw);
  return Number.isFinite(n) ? n : null;
}

/**
 * Czysty parser GPX działający zarówno w przeglądarce, Web Workerze, jak i Node.js (testy).
 */
export function parseGpxString(xmlText: string): RawGpsParseResult {
  const trackName = extractTagValue(xmlText, "name") ?? undefined;
  const segments: GPSPoint[][] = [];
  const waypoints: Checkpoint[] = [];

  // Punkty trasy (wpt) jako punkty kontrolne
  const wptRegex = /<wpt\b([^>]*)>([\s\S]*?)<\/wpt>/gi;
  let wptMatch: RegExpExecArray | null;
  let wptIndex = 1;
  while ((wptMatch = wptRegex.exec(xmlText)) !== null) {
    const attrs = wptMatch[1];
    const body = wptMatch[2];
    const lat = parseOptionalNumber(extractAttr(attrs, "lat"));
    const lon = parseOptionalNumber(extractAttr(attrs, "lon"));
    if (lat !== null && lon !== null) {
      waypoints.push({
        id: `wpt-${wptIndex++}`,
        name: extractTagValue(body, "name") ?? `Punkt ${wptIndex - 1}`,
        lat,
        lon,
        passedAt: extractTagValue(body, "time"),
      });
    }
  }

  // Segmenty trasy <trkseg>
  const segRegex = /<trkseg\b[^>]*>([\s\S]*?)<\/trkseg>/gi;
  let segMatch: RegExpExecArray | null;
  while ((segMatch = segRegex.exec(xmlText)) !== null) {
    const segPoints = extractGpxPoints(segMatch[1], "trkpt");
    if (segPoints.length > 0) {
      segments.push(segPoints);
    }
  }

  // Jeśli brak <trkseg>, spróbuj bezpośrednio <trkpt> albo <rtept>
  if (segments.length === 0) {
    const directTrk = extractGpxPoints(xmlText, "trkpt");
    if (directTrk.length > 0) {
      segments.push(directTrk);
    } else {
      const rte = extractGpxPoints(xmlText, "rtept");
      if (rte.length > 0) segments.push(rte);
    }
  }

  if (segments.length === 0) {
    throw new Error("Plik GPX nie zawiera żadnych punktów trasy (<trkpt> lub <rtept>).");
  }

  return {
    format: "GPX",
    trackName,
    segments,
    waypoints,
  };
}

function extractGpxPoints(xmlChunk: string, tagName: "trkpt" | "rtept"): GPSPoint[] {
  const pts: GPSPoint[] = [];
  const ptWithBodyRe = new RegExp(`<${tagName}\\b([^>]*?)(?:\\/>|>([\\s\\S]*?)<\\/${tagName}>)`, "gi");
  let match: RegExpExecArray | null;
  while ((match = ptWithBodyRe.exec(xmlChunk)) !== null) {
    const attrs = match[1];
    const body = match[2] ?? "";
    const lat = parseOptionalNumber(extractAttr(attrs, "lat"));
    const lon = parseOptionalNumber(extractAttr(attrs, "lon"));
    if (lat === null || lon === null) continue;

    const ele = parseOptionalNumber(extractTagValue(body, "ele"));
    const time = extractTagValue(body, "time");
    const hr = parseOptionalNumber(extractTagValue(body, "hr"));
    pts.push({ lat, lon, ele, time, hr });
  }
  return pts;
}

/**
 * Czysty parser TCX (Garmin Training Center XML).
 */
export function parseTcxString(xmlText: string): RawGpsParseResult {
  const trackName = extractTagValue(xmlText, "Id") ?? undefined;
  const segments: GPSPoint[][] = [];

  const trackRegex = /<Track\b[^>]*>([\s\S]*?)<\/Track>/gi;
  let trackMatch: RegExpExecArray | null;

  const parseTrackpoints = (chunk: string): GPSPoint[] => {
    const pts: GPSPoint[] = [];
    const tpRe = /<Trackpoint\b[^>]*>([\s\S]*?)<\/Trackpoint>/gi;
    let m: RegExpExecArray | null;
    while ((m = tpRe.exec(chunk)) !== null) {
      const body = m[1];
      const lat = parseOptionalNumber(extractTagValue(body, "LatitudeDegrees"));
      const lon = parseOptionalNumber(extractTagValue(body, "LongitudeDegrees"));
      if (lat === null || lon === null) continue;

      const ele = parseOptionalNumber(extractTagValue(body, "AltitudeMeters"));
      const time = extractTagValue(body, "Time");
      const hrBlock = extractTagValue(body, "HeartRateBpm");
      const hr = hrBlock ? parseOptionalNumber(extractTagValue(hrBlock, "Value")) : null;
      pts.push({ lat, lon, ele, time, hr });
    }
    return pts;
  };

  while ((trackMatch = trackRegex.exec(xmlText)) !== null) {
    const pts = parseTrackpoints(trackMatch[1]);
    if (pts.length > 0) segments.push(pts);
  }

  if (segments.length === 0) {
    const pts = parseTrackpoints(xmlText);
    if (pts.length > 0) segments.push(pts);
  }

  if (segments.length === 0) {
    throw new Error("Plik TCX nie zawiera punktów GPS (<LatitudeDegrees> / <LongitudeDegrees>).");
  }

  return {
    format: "TCX",
    trackName,
    segments,
    waypoints: [],
  };
}

interface FitParsedData {
  records?: Array<{
    position_lat?: number;
    position_long?: number;
    enhanced_altitude?: number;
    altitude?: number;
    timestamp?: Date | string;
    heart_rate?: number;
  }>;
  sessions?: Array<{
    total_distance?: number;
    total_elapsed_time?: number;
    total_ascent?: number;
  }>;
}

export async function parseFitBuffer(buffer: ArrayBuffer): Promise<RawGpsParseResult> {
  const parser = new FitParser({
    force: true,
    speedUnit: "km/h",
    lengthUnit: "m",
    temperatureUnit: "celsius",
    elapsedRecordField: true,
    mode: "list",
  });

  const data = await new Promise<FitParsedData>((resolve, reject) => {
    parser.parse(buffer, (error: unknown, parsed: unknown) => {
      if (error) {
        reject(error instanceof Error ? error : new Error(String(error)));
        return;
      }
      resolve(parsed as FitParsedData);
    });
  });

  const pts: GPSPoint[] = [];
  for (const rec of data.records ?? []) {
    if (
      typeof rec.position_lat !== "number" ||
      typeof rec.position_long !== "number" ||
      !Number.isFinite(rec.position_lat) ||
      !Number.isFinite(rec.position_long)
    ) {
      continue;
    }
    // fit-file-parser zwraca stopnie albo semicircles w zależności od opcji; przy trybie default konwertuje do stopni
    const lat = Math.abs(rec.position_lat) > 90 ? rec.position_lat * (180 / 2 ** 31) : rec.position_lat;
    const lon = Math.abs(rec.position_long) > 180 ? rec.position_long * (180 / 2 ** 31) : rec.position_long;

    const ele =
      typeof rec.enhanced_altitude === "number"
        ? rec.enhanced_altitude
        : typeof rec.altitude === "number"
          ? rec.altitude
          : null;

    const time =
      rec.timestamp instanceof Date
        ? rec.timestamp.toISOString()
        : typeof rec.timestamp === "string"
          ? rec.timestamp
          : null;

    pts.push({
      lat,
      lon,
      ele,
      time,
      hr: typeof rec.heart_rate === "number" ? rec.heart_rate : null,
    });
  }

  if (pts.length === 0) {
    throw new Error("Plik FIT nie zawiera współrzędnych GPS.");
  }

  const session = data.sessions?.[0];
  return {
    format: "FIT",
    segments: [pts],
    waypoints: [],
    deviceReported: session
      ? {
          distanceMeters: session.total_distance ?? null,
          totalTimeSeconds: session.total_elapsed_time ?? null,
          elevationGainMeters: session.total_ascent ?? null,
        }
      : undefined,
  };
}

export function detectGpsFormat(fileName: string): GpsFileFormat {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".fit")) return "FIT";
  if (lower.endsWith(".tcx")) return "TCX";
  return "GPX";
}
