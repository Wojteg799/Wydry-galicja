import Dexie, { type Table } from "dexie";
import { analyzeGpsTrack } from "@/gps/analyzer";
import { parseGpxString } from "@/gps/parsers";
import type { AnalyzedTrack } from "@/gps/types";
import type { Checkpoint, GPSActivity, UUID } from "@/domain/types";

export interface StoredGpsRecord {
  id: UUID;
  meta: GPSActivity;
  analyzed: AnalyzedTrack;
  originalFileBase64?: string;
}

class WydryGpsDexieDb extends Dexie {
  tracks!: Table<StoredGpsRecord, string>;

  constructor() {
    super("WydryGalicjaGpsDB");
    this.version(1).stores({
      tracks: "id, meta.eventId, meta.userId",
    });
  }
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function base64ToBlob(base64: string, mime = "application/octet-stream"): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

function buildSyntheticGpx(
  name: string,
  startIso: string,
  paceMultiplier: number,
  variantLonOffset: number,
  hrBase: number,
): string {
  // Realistyczna pętla ok. 8 km w okolicach Krynicy-Zdroju / Jaworzyny (dla testów nałożenia 3 tras)
  const startMs = Date.parse(startIso);
  const waypoints = [
    [49.4222, 20.9594, 580],
    [49.4285, 20.9460, 690],
    [49.4355, 20.9310 + variantLonOffset, 860],
    [49.4410, 20.9220 + variantLonOffset, 1020],
    [49.4380, 20.9080, 1090],
    [49.4305, 20.9160 - variantLonOffset, 880],
    [49.4240, 20.9350, 720],
    [49.4222, 20.9594, 580],
  ];

  const lines: string[] = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<gpx version="1.1" creator="WydryGalicjaDemo"><metadata><name>${name}</name></metadata><trk><name>${name}</name><trkseg>`,
  ];

  const stepsPerSegment = 14;
  let elapsedSec = 0;

  for (let s = 0; s < waypoints.length - 1; s++) {
    const [lat1, lon1, ele1] = waypoints[s];
    const [lat2, lon2, ele2] = waypoints[s + 1];

    for (let k = 0; k < stepsPerSegment; k++) {
      const t = k / stepsPerSegment;
      const lat = lat1 + (lat2 - lat1) * t + Math.sin(t * Math.PI) * 0.0007;
      const lon = lon1 + (lon2 - lon1) * t + Math.cos(t * Math.PI) * 0.0005;
      const ele = Math.round(ele1 + (ele2 - ele1) * t + Math.sin(k) * 3);
      const hr = Math.round(hrBase + (ele - 580) * 0.06 + (k % 3));
      const iso = new Date(startMs + elapsedSec * 1000).toISOString();

      lines.push(
        `<trkpt lat="${lat.toFixed(6)}" lon="${lon.toFixed(6)}"><ele>${ele}</ele><time>${iso}</time><extensions><hr>${hr}</hr></extensions></trkpt>`,
      );

      // Symulowany krótki postój na szczycie (segment 4)
      if (s === 4 && k === 2) {
        elapsedSec += 45;
        const pauseIso = new Date(startMs + elapsedSec * 1000).toISOString();
        lines.push(
          `<trkpt lat="${lat.toFixed(6)}" lon="${lon.toFixed(6)}"><ele>${ele}</ele><time>${pauseIso}</time><extensions><hr>${hr - 18}</hr></extensions></trkpt>`,
        );
      }

      elapsedSec += Math.round(35 * paceMultiplier);
    }
  }

  lines.push(`</trkseg></trk></gpx>`);
  return lines.join("");
}

export class LocalGpsStore {
  private db: WydryGpsDexieDb | null = null;

  private getDb(): WydryGpsDexieDb {
    if (!this.db) {
      this.db = new WydryGpsDexieDb();
    }
    return this.db;
  }

  async listAll(): Promise<StoredGpsRecord[]> {
    return this.getDb().tracks.toArray();
  }

  async listByEvent(eventId: UUID): Promise<StoredGpsRecord[]> {
    return this.getDb().tracks.where("meta.eventId").equals(eventId).toArray();
  }

  async saveTrack(params: {
    eventId: UUID;
    userId: UUID;
    fileName: string;
    analyzed: AnalyzedTrack;
    rawBuffer?: ArrayBuffer;
    sharedWithTeam?: boolean;
    existingId?: UUID;
  }): Promise<StoredGpsRecord> {
    const now = new Date().toISOString();
    const id = params.existingId ?? crypto.randomUUID();
    const meta: GPSActivity = {
      id,
      eventId: params.eventId,
      userId: params.userId,
      fileName: params.fileName,
      format: params.analyzed.format,
      distanceMeters: params.analyzed.metrics.distanceMeters,
      totalTimeSeconds: params.analyzed.metrics.totalTimeSeconds,
      movingTimeSeconds: params.analyzed.metrics.movingTimeSeconds,
      elevationGainMeters: params.analyzed.metrics.elevationGainMeters,
      elevationLossMeters: params.analyzed.metrics.elevationLossMeters,
      avgHeartRate: params.analyzed.metrics.avgHeartRate,
      maxHeartRate: params.analyzed.metrics.maxHeartRate,
      sharedWithTeam: params.sharedWithTeam ?? false,
      checkpoints: params.analyzed.checkpoints,
      createdAt: now,
      updatedAt: now,
      createdBy: params.userId,
      updatedBy: params.userId,
      version: 1,
      deletedAt: null,
    };

    const record: StoredGpsRecord = {
      id,
      meta,
      analyzed: params.analyzed,
      originalFileBase64: params.rawBuffer ? arrayBufferToBase64(params.rawBuffer) : undefined,
    };

    await this.getDb().tracks.put(record);
    return record;
  }

  async addManualCheckpoint(trackId: UUID, checkpoint: Checkpoint): Promise<StoredGpsRecord | null> {
    const db = this.getDb();
    const existing = await db.tracks.get(trackId);
    if (!existing) return null;
    const nextCheckpoints = [...existing.analyzed.checkpoints, checkpoint];
    const updated: StoredGpsRecord = {
      ...existing,
      meta: {
        ...existing.meta,
        checkpoints: nextCheckpoints,
        updatedAt: new Date().toISOString(),
      },
      analyzed: {
        ...existing.analyzed,
        checkpoints: nextCheckpoints,
      },
    };
    await db.tracks.put(updated);
    return updated;
  }

  async toggleShare(trackId: UUID, shared: boolean): Promise<void> {
    const db = this.getDb();
    const existing = await db.tracks.get(trackId);
    if (!existing) return;
    await db.tracks.put({
      ...existing,
      meta: {
        ...existing.meta,
        sharedWithTeam: shared,
        updatedAt: new Date().toISOString(),
      },
    });
  }

  async deleteTrack(trackId: UUID): Promise<void> {
    await this.getDb().tracks.delete(trackId);
  }

  /**
   * Zasiewa 3 przykładowe trasy GPX dla Wieśka, Marka i Zbyszka, jeśli baza GPS jest pusta,
   * żeby od razu można było przetestować nakładanie śladów i odtwarzacz aktywności.
   */
  async seedDemoTracksIfEmpty(targetEventId: UUID): Promise<StoredGpsRecord[]> {
    const current = await this.listAll();
    if (current.length > 0) return current;

    const specs = [
      {
        id: "demo-gps-wiesiek",
        userId: "usr-wiesiek",
        fileName: "wiesiek-krynica-demo.gpx",
        startIso: "2026-10-17T08:00:00.000Z",
        paceMultiplier: 1.0,
        variantOffset: 0.0025,
        hrBase: 142,
      },
      {
        id: "demo-gps-marek",
        userId: "usr-marek",
        fileName: "marek-krynica-demo.gpx",
        startIso: "2026-10-17T08:02:00.000Z",
        paceMultiplier: 0.93,
        variantOffset: -0.002,
        hrBase: 149,
      },
      {
        id: "demo-gps-zbyszek",
        userId: "usr-zbyszek",
        fileName: "zbyszek-krynica-demo.gpx",
        startIso: "2026-10-17T08:00:30.000Z",
        paceMultiplier: 1.08,
        variantOffset: 0.0008,
        hrBase: 136,
      },
    ];

    const seeded: StoredGpsRecord[] = [];
    for (const s of specs) {
      const gpxText = buildSyntheticGpx(
        s.fileName,
        s.startIso,
        s.paceMultiplier,
        s.variantOffset,
        s.hrBase,
      );
      const analyzed = analyzeGpsTrack(parseGpxString(gpxText));
      const buffer = new TextEncoder().encode(gpxText).buffer;
      const rec = await this.saveTrack({
        existingId: s.id,
        eventId: targetEventId,
        userId: s.userId,
        fileName: s.fileName,
        analyzed,
        rawBuffer: buffer,
        sharedWithTeam: true,
      });
      seeded.push(rec);
    }

    return seeded;
  }
}
