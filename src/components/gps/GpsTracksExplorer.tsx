"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  UploadCloud,
  Play,
  Pause,
  RotateCcw,
  Download,
  Trash2,
  Eye,
  EyeOff,
  Flag,
  Check,
  Share2,
  Lock,
} from "lucide-react";
import { useAppData } from "@/components/providers/AppDataProvider";
import { LazyGpsMap } from "@/components/gps/LazyGpsMap";
import type { PlaybackMarkerState, RenderedTrackLayer } from "@/components/gps/LeafletGpsMap";
import { ElevationProfileChart } from "@/components/gps/ElevationProfileChart";
import {
  compactAnalyzedTrack,
  estimateJsonByteSize,
  expandCompactTrack,
  type CompactGpsTrackPayload,
} from "@/gps/compact";
import { parseGpsFileInBrowser } from "@/gps/parse-file";
import type { AnalyzedTrack, EnrichedGpsPoint } from "@/gps/types";
import { formatDistanceKm, formatDurationSeconds } from "@/domain/time";
import { base64ToBlob, LocalGpsStore, type StoredGpsRecord } from "@/repositories/gps-store";
import type { GPSActivity, UUID } from "@/domain/types";

const SPEEDS = [1, 10, 50, 100, 500] as const;

function interpolatePointAtElapsed(
  points: EnrichedGpsPoint[],
  targetSec: number,
): EnrichedGpsPoint | null {
  if (points.length === 0) return null;
  const firstWithTime = points.find((p) => p.elapsedSeconds !== null);
  if (!firstWithTime) return points[0];

  let chosen = firstWithTime;
  for (let i = 0; i < points.length; i++) {
    const el = points[i].elapsedSeconds;
    if (el === null) continue;
    if (el <= targetSec) {
      chosen = points[i];
    } else {
      break;
    }
  }
  return chosen;
}

export function GpsTracksExplorer() {
  const searchParams = useSearchParams();
  const initialEventParam = searchParams.get("eventId");

  const { events, users, activeUserId, storageMode } = useAppData();
  const gpsStore = useMemo(() => new LocalGpsStore(), []);

  const [tracks, setTracks] = useState<StoredGpsRecord[]>([]);
  const [loadingTracks, setLoadingTracks] = useState(true);
  const [selectedEventId, setSelectedEventId] = useState<string>(initialEventParam ?? "all");
  const [hiddenTrackIds, setHiddenTrackIds] = useState<Set<UUID>>(new Set());
  const [primaryTrackId, setPrimaryTrackId] = useState<UUID | null>(null);

  // Opcje mapy
  const [showKmMarkers, setShowKmMarkers] = useState(true);
  const [showStops, setShowStops] = useState(true);
  const [showArrows, setShowArrows] = useState(true);
  const [addCheckpointMode, setAddCheckpointMode] = useState(false);
  const [hoverPoint, setHoverPoint] = useState<{ lat: number; lon: number; label: string } | null>(
    null,
  );

  // Import drag & drop + podgląd przed zapisem
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [parsingFile, setParsingFile] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [previewImport, setPreviewImport] = useState<{
    fileName: string;
    analyzed: AnalyzedTrack;
    compact: CompactGpsTrackPayload;
    compactBytes: number;
    rawBytes: number;
    rawBuffer: ArrayBuffer;
    eventId: UUID;
    userId: UUID;
    sharedWithTeam: boolean;
  } | null>(null);

  // Odtwarzacz aktywności (Replay)
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMultiplier, setSpeedMultiplier] = useState<number>(50);
  const [syncMode, setSyncMode] = useState<"relative_start" | "real_clock">("relative_start");
  const [playbackSec, setPlaybackSec] = useState(0);

  useEffect(() => {
    let active = true;
    const completed = events
      .filter((e) => e.status === "zakończone")
      .sort((a, b) => b.startDate.localeCompare(a.startDate));
    const fallbackEventId = completed[0]?.id ?? events[0]?.id;

    const fetchTracks = async (): Promise<StoredGpsRecord[]> => {
      if (storageMode === "supabase") {
        const res = await fetch("/api/gps");
        if (!res.ok) {
          throw new Error("Nie udało się pobrać tras GPS ze wspólnej bazy.");
        }
        const data = (await res.json()) as {
          tracks?: Array<{ id: string; meta: GPSActivity; compact: CompactGpsTrackPayload }>;
        };
        const localCache = await gpsStore.listAll().catch(() => []);
        const rawMap = new Map(localCache.map((r) => [r.id, r.originalFileBase64]));
        return (data.tracks ?? [])
          .filter((t) => t.meta.sharedWithTeam || t.meta.userId === activeUserId)
          .map((t) => ({
            id: t.id,
            meta: t.meta,
            analyzed: expandCompactTrack(t.compact),
            originalFileBase64: rawMap.get(t.id),
          }));
      }

      let loaded = await gpsStore.listAll();
      if (loaded.length === 0 && fallbackEventId) {
        loaded = await gpsStore.seedDemoTracksIfEmpty(fallbackEventId);
      }
      return loaded;
    };

    fetchTracks()
      .then((loaded) => {
        if (!active) return;
        setTracks(loaded);
        if (!initialEventParam && loaded[0]) {
          setSelectedEventId((prev) => (prev === "all" ? loaded[0].meta.eventId : prev));
        }
      })
      .catch((err) => {
        if (!active) return;
        setImportError(err instanceof Error ? err.message : "Nie udało się wczytać tras GPS.");
      })
      .finally(() => {
        if (active) setLoadingTracks(false);
      });

    return () => {
      active = false;
    };
  }, [events, gpsStore, initialEventParam, storageMode, activeUserId]);

  const filteredTracks = useMemo(() => {
    if (selectedEventId === "all") return tracks;
    return tracks.filter((t) => t.meta.eventId === selectedEventId);
  }, [tracks, selectedEventId]);

  const activePrimaryTrack = useMemo(() => {
    return (
      filteredTracks.find((t) => t.id === primaryTrackId) ??
      filteredTracks.find((t) => !hiddenTrackIds.has(t.id)) ??
      filteredTracks[0] ??
      null
    );
  }, [filteredTracks, primaryTrackId, hiddenTrackIds]);

  const renderedLayers: RenderedTrackLayer[] = useMemo(() => {
    return filteredTracks.map((t) => {
      const u = users.find((usr) => usr.id === t.meta.userId);
      return {
        id: t.id,
        label: `${u?.firstName ?? "Zawodnik"} (${t.meta.fileName})`,
        color: u?.gpsTrackColor ?? "#1b4332",
        visible: !hiddenTrackIds.has(t.id),
        analyzed: t.analyzed,
      };
    });
  }, [filteredTracks, users, hiddenTrackIds]);

  // Synchronizacja czasu odtwarzania
  const replayBounds = useMemo(() => {
    const visibleWithTime = filteredTracks.filter(
      (t) => !hiddenTrackIds.has(t.id) && t.analyzed.metrics.hasTimestamps,
    );
    if (visibleWithTime.length === 0) {
      return { minClockMs: 0, maxDurationSec: 0, enabled: false };
    }

    if (syncMode === "relative_start") {
      const maxDur = Math.max(
        ...visibleWithTime.map((t) => t.analyzed.metrics.totalTimeSeconds ?? 0),
      );
      return { minClockMs: 0, maxDurationSec: maxDur, enabled: maxDur > 0 };
    }

    const startTimes = visibleWithTime
      .map((t) => (t.analyzed.startedAt ? Date.parse(t.analyzed.startedAt) : null))
      .filter((ms): ms is number => ms !== null);
    const endTimes = visibleWithTime
      .map((t) => {
        if (!t.analyzed.startedAt || t.analyzed.metrics.totalTimeSeconds === null) return null;
        return Date.parse(t.analyzed.startedAt) + t.analyzed.metrics.totalTimeSeconds * 1000;
      })
      .filter((ms): ms is number => ms !== null);

    if (startTimes.length === 0 || endTimes.length === 0) {
      return { minClockMs: 0, maxDurationSec: 0, enabled: false };
    }
    const minClockMs = Math.min(...startTimes);
    const maxClockMs = Math.max(...endTimes);
    return {
      minClockMs,
      maxDurationSec: Math.max(0, Math.round((maxClockMs - minClockMs) / 1000)),
      enabled: maxClockMs > minClockMs,
    };
  }, [filteredTracks, hiddenTrackIds, syncMode]);

  useEffect(() => {
    if (!isPlaying || !replayBounds.enabled) return;
    const interval = setInterval(() => {
      setPlaybackSec((prev) => {
        const next = prev + speedMultiplier * 0.25;
        if (next >= replayBounds.maxDurationSec) {
          setIsPlaying(false);
          return replayBounds.maxDurationSec;
        }
        return next;
      });
    }, 250);
    return () => clearInterval(interval);
  }, [isPlaying, speedMultiplier, replayBounds]);

  const playbackStatePerTrack = useMemo(() => {
    return filteredTracks
      .filter((t) => !hiddenTrackIds.has(t.id) && t.analyzed.metrics.hasTimestamps)
      .map((t) => {
        const u = users.find((usr) => usr.id === t.meta.userId);
        let targetElapsed = playbackSec;
        if (syncMode === "real_clock" && t.analyzed.startedAt) {
          const offsetSec = (Date.parse(t.analyzed.startedAt) - replayBounds.minClockMs) / 1000;
          targetElapsed = playbackSec - offsetSec;
        }
        const pt =
          targetElapsed < 0
            ? t.analyzed.points[0]
            : interpolatePointAtElapsed(t.analyzed.points, targetElapsed);
        return {
          trackId: t.id,
          athleteName: u?.firstName ?? "Zawodnik",
          color: u?.gpsTrackColor ?? "#1b4332",
          point: pt,
          notStartedYet: targetElapsed < 0,
        };
      });
  }, [filteredTracks, hiddenTrackIds, users, playbackSec, syncMode, replayBounds.minClockMs]);

  const playbackMarkers: PlaybackMarkerState[] = useMemo(() => {
    return playbackStatePerTrack
      .filter((s) => s.point !== null)
      .map((s) => ({
        trackId: s.trackId,
        label: s.athleteName,
        color: s.color,
        lat: s.point!.lat,
        lon: s.point!.lon,
      }));
  }, [playbackStatePerTrack]);

  // Obsługa wgrania pliku
  const handleFileSelected = async (file: File) => {
    setImportError(null);
    setParsingFile(true);
    try {
      const { analyzed, rawBuffer } = await parseGpsFileInBrowser(file);
      const compact = compactAnalyzedTrack(analyzed);
      const compactBytes = estimateJsonByteSize(compact);
      const defaultEventId =
        selectedEventId !== "all"
          ? selectedEventId
          : (events.find((e) => e.status === "zakończone")?.id ?? events[0]?.id ?? "");

      setPreviewImport({
        fileName: file.name,
        analyzed,
        compact,
        compactBytes,
        rawBytes: rawBuffer.byteLength,
        rawBuffer,
        eventId: defaultEventId,
        userId: activeUserId,
        sharedWithTeam: storageMode === "supabase",
      });
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Nie udało się wczytać pliku GPS.");
    } finally {
      setParsingFile(false);
    }
  };

  const handleSavePreviewTrack = async () => {
    if (!previewImport) return;
    if (!previewImport.eventId) {
      setImportError("Wybierz wydarzenie, do którego przypisać trasę.");
      return;
    }
    const existingForSameUser = tracks.find(
      (t) => t.meta.eventId === previewImport.eventId && t.meta.userId === previewImport.userId,
    );

    if (storageMode === "supabase") {
      try {
        const res = await fetch("/api/gps", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            actorUserId: activeUserId,
            eventId: previewImport.eventId,
            userId: previewImport.userId,
            fileName: previewImport.fileName,
            sharedWithTeam: previewImport.sharedWithTeam,
            existingId: existingForSameUser?.id,
            compact: previewImport.compact,
          }),
        });
        const data = (await res.json()) as {
          track?: { id: string; meta: GPSActivity; compact: CompactGpsTrackPayload };
          error?: string;
        };
        if (!res.ok || !data.track) {
          throw new Error(data.error || "Błąd zapisu trasy do Supabase.");
        }
        const expanded = expandCompactTrack(data.track.compact);
        const savedLocal = await gpsStore.saveTrack({
          existingId: data.track.id,
          eventId: data.track.meta.eventId,
          userId: data.track.meta.userId,
          fileName: data.track.meta.fileName,
          analyzed: expanded,
          rawBuffer: previewImport.rawBuffer,
          sharedWithTeam: data.track.meta.sharedWithTeam,
        });
        setTracks((prev) => [
          savedLocal,
          ...prev.filter((t) => t.id !== savedLocal.id),
        ]);
        setSelectedEventId(savedLocal.meta.eventId);
        setPrimaryTrackId(savedLocal.id);
        setPreviewImport(null);
      } catch (err) {
        setImportError(err instanceof Error ? err.message : "Nie udało się zapisać trasy.");
      }
      return;
    }

    const saved = await gpsStore.saveTrack({
      eventId: previewImport.eventId,
      userId: previewImport.userId,
      fileName: previewImport.fileName,
      analyzed: previewImport.analyzed,
      rawBuffer: previewImport.rawBuffer,
      sharedWithTeam: previewImport.sharedWithTeam,
      existingId: existingForSameUser?.id,
    });
    const refreshed = await gpsStore.listAll();
    setTracks(refreshed);
    setSelectedEventId(saved.meta.eventId);
    setPrimaryTrackId(saved.id);
    setPreviewImport(null);
  };

  const handleAddCheckpoint = async (lat: number, lon: number) => {
    if (!activePrimaryTrack) return;
    const count = activePrimaryTrack.analyzed.checkpoints.length + 1;
    const cp = {
      id: `cp-${Date.now()}`,
      name: `PK ${count}`,
      lat,
      lon,
    };

    if (storageMode === "supabase") {
      const res = await fetch(`/api/gps/${activePrimaryTrack.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ actorUserId: activeUserId, addCheckpoint: cp }),
      });
      if (!res.ok) {
        setImportError("Nie udało się zapisać punktu kontrolnego na serwerze.");
        setAddCheckpointMode(false);
        return;
      }
      const data = (await res.json()) as {
        track: { id: string; meta: GPSActivity; compact: CompactGpsTrackPayload };
      };
      setTracks((prev) =>
        prev.map((t) =>
          t.id === data.track.id
            ? { ...t, meta: data.track.meta, analyzed: expandCompactTrack(data.track.compact) }
            : t,
        ),
      );
      setAddCheckpointMode(false);
      return;
    }

    await gpsStore.addManualCheckpoint(activePrimaryTrack.id, cp);
    const refreshed = await gpsStore.listAll();
    setTracks(refreshed);
    setAddCheckpointMode(false);
  };

  const handleToggleShare = async (rec: StoredGpsRecord) => {
    const nextShared = !rec.meta.sharedWithTeam;
    if (storageMode === "supabase") {
      const res = await fetch(`/api/gps/${rec.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ actorUserId: activeUserId, sharedWithTeam: nextShared }),
      });
      if (!res.ok) {
        setImportError("Nie udało się zmienić widoczności trasy w bazie.");
        return;
      }
      setTracks((prev) =>
        prev.map((t) =>
          t.id === rec.id ? { ...t, meta: { ...t.meta, sharedWithTeam: nextShared } } : t,
        ),
      );
      return;
    }
    await gpsStore.toggleShare(rec.id, nextShared);
    const refreshed = await gpsStore.listAll();
    setTracks(refreshed);
  };

  const handleDownloadOriginal = (rec: StoredGpsRecord) => {
    if (!rec.originalFileBase64) return;
    const blob = base64ToBlob(rec.originalFileBase64);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = rec.meta.fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDeleteTrack = async (trackId: UUID) => {
    if (storageMode === "supabase") {
      const res = await fetch(
        `/api/gps/${trackId}?actorUserId=${encodeURIComponent(activeUserId)}`,
        { method: "DELETE" },
      );
      if (!res.ok) {
        setImportError("Nie udało się usunąć trasy GPS z bazy.");
        return;
      }
      setTracks((prev) => prev.filter((t) => t.id !== trackId));
      await gpsStore.deleteTrack(trackId).catch(() => undefined);
      return;
    }
    await gpsStore.deleteTrack(trackId);
    const refreshed = await gpsStore.listAll();
    setTracks(refreshed);
  };

  const toggleTrackVisibility = (id: UUID) => {
    setHiddenTrackIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight">Trasy GPS</h1>
        </div>
      </div>

      {/* Strefa importu drag & drop */}
      <section
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          const f = e.dataTransfer.files?.[0];
          if (f) void handleFileSelected(f);
        }}
        className="rounded-2xl border-2 border-dashed p-5 transition"
        style={{
          borderColor: isDragging ? "var(--brand-accent)" : "var(--border-strong)",
          backgroundColor: isDragging ? "var(--brand-accent-soft)" : "var(--bg-surface)",
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <UploadCloud className="h-7 w-7" style={{ color: "var(--brand-forest)" }} />
            <div>
              <div className="font-semibold">
                {parsingFile
                  ? "Przetwarzanie pliku..."
                  : "Przeciągnij plik GPX, TCX lub FIT"}
              </div>
              <div className="text-xs" style={{ color: "var(--text-muted)" }}>
                Obsługuje formaty z zegarków sportowych
              </div>
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".gpx,.tcx,.fit"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleFileSelected(f);
              e.target.value = "";
            }}
            className="hidden"
          />
          <button
            type="button"
            disabled={parsingFile}
            onClick={() => fileInputRef.current?.click()}
            className="rounded-xl px-4 py-2 text-sm font-semibold text-white"
            style={{ backgroundColor: "var(--brand-forest)" }}
          >
            Wybierz plik z dysku
          </button>
        </div>

        {importError && (
          <div
            className="mt-3 rounded-lg px-3 py-2 text-sm font-medium"
            style={{
              backgroundColor: "var(--status-danger-soft)",
              color: "var(--status-danger)",
            }}
          >
            {importError}
          </div>
        )}

        {/* Podgląd zaimportowanej trasy przed zapisaniem */}
        {previewImport && (
          <div
            className="mt-4 space-y-4 rounded-xl border p-4"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--brand-forest)",
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold">
                Podgląd przed zapisem: {previewImport.fileName} ({previewImport.analyzed.format})
              </div>
              <span className="text-xs" style={{ color: "var(--text-muted)" }}>
                Lekki JSON:{" "}
                <strong>{(previewImport.compactBytes / 1024).toFixed(1)} KB</strong> (z{" "}
                {(previewImport.rawBytes / 1024).toFixed(0)} KB •{" "}
                {previewImport.compact.rawPointCount} → {previewImport.compact.pts.length} pkt)
                {previewImport.analyzed.metrics.filteredJumpCount > 0
                  ? ` • Odfiltrowano skoków: ${previewImport.analyzed.metrics.filteredJumpCount}`
                  : ""}
              </span>
            </div>

            <div className="grid grid-cols-6 gap-3 text-sm">
              <MiniMetric
                label="Dystans"
                value={formatDistanceKm(previewImport.analyzed.metrics.distanceMeters, 2)}
              />
              <MiniMetric
                label="Czas całkowity"
                value={formatDurationSeconds(previewImport.analyzed.metrics.totalTimeSeconds)}
              />
              <MiniMetric
                label="Czas w ruchu"
                value={formatDurationSeconds(previewImport.analyzed.metrics.movingTimeSeconds)}
              />
              <MiniMetric
                label="Czas postojów"
                value={formatDurationSeconds(previewImport.analyzed.metrics.stoppedTimeSeconds)}
              />
              <MiniMetric
                label="Podejścia / zejścia"
                value={
                  previewImport.analyzed.metrics.elevationGainMeters !== null
                    ? `+${previewImport.analyzed.metrics.elevationGainMeters} / -${previewImport.analyzed.metrics.elevationLossMeters ?? 0} m`
                    : "—"
                }
              />
              <MiniMetric
                label="Śr. / maks. tętno"
                value={
                  previewImport.analyzed.metrics.avgHeartRate
                    ? `${previewImport.analyzed.metrics.avgHeartRate} / ${previewImport.analyzed.metrics.maxHeartRate} bpm`
                    : "—"
                }
              />
            </div>

            <div className="grid grid-cols-3 items-end gap-4">
              <div>
                <label className="mb-1 block text-xs font-medium">Przypisz do zawodów</label>
                <select
                  value={previewImport.eventId}
                  onChange={(e) =>
                    setPreviewImport({ ...previewImport, eventId: e.target.value })
                  }
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-strong)",
                  }}
                >
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.startDate} — {ev.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium">Zawodnik</label>
                <select
                  value={previewImport.userId}
                  onChange={(e) =>
                    setPreviewImport({ ...previewImport, userId: e.target.value })
                  }
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-strong)",
                  }}
                >
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.firstName}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex cursor-pointer items-center gap-2 pb-2 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={previewImport.sharedWithTeam}
                  onChange={(e) =>
                    setPreviewImport({ ...previewImport, sharedWithTeam: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#1b4332]"
                />
                Zgoda na udostępnienie trasy drużynie (prywatnie)
              </label>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPreviewImport(null)}
                className="rounded-lg border px-3.5 py-2 text-xs font-semibold"
                style={{ borderColor: "var(--border-strong)" }}
              >
                Odrzuć
              </button>
              <button
                type="button"
                onClick={() => void handleSavePreviewTrack()}
                className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white"
                style={{ backgroundColor: "var(--brand-forest)" }}
              >
                <Check className="h-4 w-4" />
                Zapisz trasę do zawodów
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Pasek wyboru wydarzenia i warstw mapy */}
      <section
        className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-4"
        style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
      >
        <div className="flex items-center gap-3">
          <label htmlFor="gps-event-select" className="text-sm font-semibold">
            Zawody do analizy:
          </label>
          <select
            id="gps-event-select"
            value={selectedEventId}
            onChange={(e) => {
              setSelectedEventId(e.target.value);
              setIsPlaying(false);
              setPlaybackSec(0);
            }}
            className="rounded-lg border px-3 py-1.5 text-sm"
            style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-strong)" }}
          >
            <option value="all">Wszystkie zapisane trasy ({tracks.length})</option>
            {events.map((ev) => {
              const cnt = tracks.filter((t) => t.meta.eventId === ev.id).length;
              if (cnt === 0) return null;
              return (
                <option key={ev.id} value={ev.id}>
                  {ev.startDate} — {ev.name} ({cnt} tras)
                </option>
              );
            })}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs font-medium">
          <label className="flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={showKmMarkers}
              onChange={(e) => setShowKmMarkers(e.target.checked)}
              className="h-4 w-4 accent-[#1b4332]"
            />
            Znaczniki km
          </label>
          <label className="flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={showStops}
              onChange={(e) => setShowStops(e.target.checked)}
              className="h-4 w-4 accent-[#1b4332]"
            />
            Postoje
          </label>
          <label className="flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={showArrows}
              onChange={(e) => setShowArrows(e.target.checked)}
              className="h-4 w-4 accent-[#1b4332]"
            />
            Kierunek
          </label>
          {activePrimaryTrack && (
            <button
              type="button"
              onClick={() => setAddCheckpointMode((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-semibold"
              style={{
                borderColor: addCheckpointMode ? "var(--brand-accent)" : "var(--border-strong)",
                backgroundColor: addCheckpointMode ? "var(--brand-accent-soft)" : "transparent",
                color: addCheckpointMode ? "var(--status-warning)" : "var(--text-primary)",
              }}
            >
              <Flag className="h-3.5 w-3.5" />
              {addCheckpointMode ? "Kliknij mapę aby dodać PK..." : "+ Dodaj PK ręcznie"}
            </button>
          )}
        </div>
      </section>

      {loadingTracks ? (
        <div className="h-64 animate-pulse rounded-2xl bg-black/10 dark:bg-white/10" />
      ) : filteredTracks.length === 0 ? (
        <div
          className="rounded-2xl border p-8 text-center text-sm"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-muted)",
          }}
        >
          Brak wgranych tras GPS dla tego wyboru. Przeciągnij plik GPX/TCX/FIT powyżej, aby dodać
          ślad.
        </div>
      ) : (
        <>
          {/* Mapa + lista nałożonych tras */}
          <div className="grid grid-cols-12 gap-6">
            <div className="col-span-8 space-y-4">
              <LazyGpsMap
                tracks={renderedLayers}
                showKmMarkers={showKmMarkers}
                showStops={showStops}
                showDirectionArrows={showArrows}
                hoverPoint={hoverPoint}
                playbackMarkers={playbackMarkers}
                addCheckpointMode={addCheckpointMode}
                onAddCheckpoint={(lat, lon) => void handleAddCheckpoint(lat, lon)}
              />

              {/* Panel odtwarzania aktywności (x1 - x500) */}
              {replayBounds.enabled && (
                <section
                  className="space-y-3 rounded-2xl border p-4"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (playbackSec >= replayBounds.maxDurationSec) setPlaybackSec(0);
                          setIsPlaying((p) => !p);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-white"
                        style={{ backgroundColor: "var(--brand-forest)" }}
                      >
                        {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                        {isPlaying ? "Pauza" : "Odtwórz"}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setIsPlaying(false);
                          setPlaybackSec(0);
                        }}
                        className="rounded-lg border p-2"
                        style={{ borderColor: "var(--border-strong)" }}
                        title="Restart"
                      >
                        <RotateCcw className="h-4 w-4" />
                      </button>

                      <div className="ml-2 flex rounded-lg border p-0.5" style={{ borderColor: "var(--border-subtle)" }}>
                        {SPEEDS.map((sp) => (
                          <button
                            key={sp}
                            type="button"
                            onClick={() => setSpeedMultiplier(sp)}
                            className="rounded px-2 py-1 text-xs font-semibold"
                            style={{
                              backgroundColor:
                                speedMultiplier === sp ? "var(--brand-accent)" : "transparent",
                              color:
                                speedMultiplier === sp ? "#ffffff" : "var(--text-secondary)",
                            }}
                          >
                            x{sp}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 text-xs">
                      <span style={{ color: "var(--text-muted)" }}>Synchronizacja:</span>
                      <select
                        value={syncMode}
                        onChange={(e) => {
                          setSyncMode(e.target.value as "relative_start" | "real_clock");
                          setPlaybackSec(0);
                          setIsPlaying(false);
                        }}
                        className="rounded-lg border px-2.5 py-1 text-xs font-semibold"
                        style={{
                          backgroundColor: "var(--bg-app)",
                          borderColor: "var(--border-strong)",
                        }}
                      >
                        <option value="relative_start">Względem startu każdego</option>
                        <option value="real_clock">Czas rzeczywisty (zegar)</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs font-semibold">
                      {formatDurationSeconds(playbackSec)}
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={replayBounds.maxDurationSec}
                      value={playbackSec}
                      onChange={(e) => setPlaybackSec(Number(e.target.value))}
                      aria-label="Suwak czasu odtwarzania"
                      className="flex-1 accent-[#1b4332]"
                    />
                    <span className="font-mono text-xs" style={{ color: "var(--text-muted)" }}>
                      {formatDurationSeconds(replayBounds.maxDurationSec)}
                    </span>
                  </div>

                  {/* Telemetria na żywo dla widocznych zawodników */}
                  <div className="grid grid-cols-3 gap-3">
                    {playbackStatePerTrack.map((st) => (
                      <div
                        key={st.trackId}
                        className="rounded-xl border p-2.5 text-xs"
                        style={{
                          borderColor: st.color,
                          backgroundColor: "var(--bg-app)",
                        }}
                      >
                        <div className="font-bold" style={{ color: st.color }}>
                          {st.athleteName} {st.notStartedYet ? "(przed startem)" : ""}
                        </div>
                        {st.point && (
                          <div className="mt-1 space-y-0.5" style={{ color: "var(--text-secondary)" }}>
                            <div>
                              Dystans:{" "}
                              <strong>
                                {formatDistanceKm(st.point.cumulativeDistanceMeters, 2)}
                              </strong>
                            </div>
                            <div>
                              Wysokość:{" "}
                              <strong>
                                {st.point.smoothedEle !== null && st.point.smoothedEle !== undefined
                                  ? `${Math.round(st.point.smoothedEle)} m`
                                  : "—"}
                              </strong>{" "}
                              • Prędkość:{" "}
                              <strong>
                                {st.point.speedKmh !== null && st.point.speedKmh !== undefined
                                  ? `${st.point.speedKmh.toFixed(1)} km/h`
                                  : "—"}
                              </strong>
                            </div>
                            {st.point.hr && (
                              <div>
                                Tętno: <strong>{st.point.hr} bpm</strong>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>

            {/* Prawa kolumna: Warstwy zawodników + akcje */}
            <aside className="col-span-4 space-y-4">
              <div
                className="rounded-2xl border p-4"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <h2 className="mb-3 text-base font-bold">
                  Wgrane trasy ({filteredTracks.length})
                </h2>
                <div className="space-y-2.5">
                  {filteredTracks.map((t) => {
                    const u = users.find((usr) => usr.id === t.meta.userId);
                    const color = u?.gpsTrackColor ?? "#1b4332";
                    const visible = !hiddenTrackIds.has(t.id);
                    const isPrimary = activePrimaryTrack?.id === t.id;
                    return (
                      <div
                        key={t.id}
                        className="rounded-xl border p-3 text-xs"
                        style={{
                          borderColor: isPrimary ? color : "var(--border-subtle)",
                          backgroundColor: "var(--bg-app)",
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setPrimaryTrackId(t.id)}
                            className="flex items-center gap-2 text-left font-bold"
                          >
                            <span
                              className="inline-block h-3 w-3 rounded-full"
                              style={{ backgroundColor: color }}
                            />
                            {u?.firstName ?? "Zawodnik"} ({t.meta.format})
                          </button>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleToggleShare(t)}
                              className="rounded p-1 hover:opacity-80"
                              style={{
                                color: t.meta.sharedWithTeam
                                  ? "var(--brand-forest)"
                                  : "var(--text-muted)",
                              }}
                              title={
                                t.meta.sharedWithTeam
                                  ? "Udostępniona drużynie (kliknij, aby ukryć)"
                                  : "Prywatna (kliknij, aby udostępnić drużynie)"
                              }
                            >
                              {t.meta.sharedWithTeam ? (
                                <Share2 className="h-4 w-4" />
                              ) : (
                                <Lock className="h-4 w-4" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleTrackVisibility(t.id)}
                              className="rounded p-1 hover:opacity-80"
                              title={visible ? "Ukryj trasę" : "Pokaż trasę"}
                            >
                              {visible ? (
                                <Eye className="h-4 w-4" />
                              ) : (
                                <EyeOff className="h-4 w-4 opacity-50" />
                              )}
                            </button>
                            {t.originalFileBase64 && (
                              <button
                                type="button"
                                onClick={() => handleDownloadOriginal(t)}
                                className="rounded p-1 hover:opacity-80"
                                title="Pobierz oryginalny plik"
                              >
                                <Download className="h-4 w-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleDeleteTrack(t.id)}
                              className="rounded p-1 hover:opacity-80"
                              style={{ color: "var(--status-danger)" }}
                              title="Usuń trasę"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>

                        <div className="mt-1 truncate" style={{ color: "var(--text-muted)" }}>
                          {t.meta.fileName}
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-3 font-medium">
                          <span>{formatDistanceKm(t.analyzed.metrics.distanceMeters, 2)}</span>
                          <span>{formatDurationSeconds(t.analyzed.metrics.totalTimeSeconds)}</span>
                          <span>
                            {t.analyzed.metrics.elevationGainMeters !== null
                              ? `+${t.analyzed.metrics.elevationGainMeters} m`
                              : "brak wys."}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </aside>
          </div>

          {/* Profil wysokościowy powiązany z mapą */}
          {activePrimaryTrack && (
            <ElevationProfileChart
              track={activePrimaryTrack.analyzed}
              color={
                users.find((u) => u.id === activePrimaryTrack.meta.userId)?.gpsTrackColor ??
                "#1b4332"
              }
              athleteName={
                users.find((u) => u.id === activePrimaryTrack.meta.userId)?.firstName ??
                "Zawodnik"
              }
              onHoverPoint={setHoverPoint}
            />
          )}

          {/* Tabela porównawcza tras i międzyczasy */}
          <div className="grid grid-cols-12 gap-6">
            <section
              className="col-span-7 rounded-2xl border p-5"
              style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
            >
              <h3 className="mb-3 font-bold">Porównanie tras GPS</h3>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr
                    className="border-b uppercase"
                    style={{ borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}
                  >
                    <th className="pb-2">Zawodnik</th>
                    <th className="pb-2">Dystans</th>
                    <th className="pb-2">Czas całk.</th>
                    <th className="pb-2">W ruchu</th>
                    <th className="pb-2">Postoje</th>
                    <th className="pb-2">+ / - m</th>
                    <th className="pb-2">Śr. prędkość</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: "var(--border-subtle)" }}>
                  {filteredTracks.map((t) => {
                    const u = users.find((usr) => usr.id === t.meta.userId);
                    const m = t.analyzed.metrics;
                    return (
                      <tr key={t.id}>
                        <td className="py-2.5 font-bold">{u?.firstName ?? "Zawodnik"}</td>
                        <td className="py-2.5">{formatDistanceKm(m.distanceMeters, 2)}</td>
                        <td className="py-2.5 font-mono">
                          {formatDurationSeconds(m.totalTimeSeconds)}
                        </td>
                        <td className="py-2.5 font-mono">
                          {formatDurationSeconds(m.movingTimeSeconds)}
                        </td>
                        <td className="py-2.5 font-mono">
                          {formatDurationSeconds(m.stoppedTimeSeconds)} ({m.stops.length})
                        </td>
                        <td className="py-2.5">
                          {m.elevationGainMeters !== null
                            ? `+${m.elevationGainMeters} / -${m.elevationLossMeters ?? 0}`
                            : "—"}
                        </td>
                        <td className="py-2.5">
                          {m.avgSpeedKmh !== null ? `${m.avgSpeedKmh} km/h` : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>

            {activePrimaryTrack && (
              <section
                className="col-span-5 rounded-2xl border p-5"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <h3 className="mb-3 font-bold">
                  Międzyczasy kilometrowe —{" "}
                  {users.find((u) => u.id === activePrimaryTrack.meta.userId)?.firstName ??
                    "Zawodnik"}
                </h3>
                <div className="max-h-60 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr
                        className="border-b uppercase"
                        style={{
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-muted)",
                        }}
                      >
                        <th className="pb-2">KM</th>
                        <th className="pb-2">Czas odcinka</th>
                        <th className="pb-2">Tempo</th>
                        <th className="pb-2">Podejście</th>
                        <th className="pb-2">Tętno</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: "var(--border-subtle)" }}>
                      {activePrimaryTrack.analyzed.metrics.kmSplits.map((sp) => (
                        <tr key={sp.kmIndex}>
                          <td className="py-2 font-bold">{sp.kmIndex}</td>
                          <td className="py-2 font-mono">
                            {formatDurationSeconds(sp.splitTimeSeconds)}
                          </td>
                          <td className="py-2">
                            {sp.paceSecPerKm
                              ? `${Math.floor(sp.paceSecPerKm / 60)}:${String(sp.paceSecPerKm % 60).padStart(2, "0")} /km`
                              : "—"}
                          </td>
                          <td className="py-2">
                            {sp.elevationGainMeters !== null ? `+${sp.elevationGainMeters} m` : "—"}
                          </td>
                          <td className="py-2">
                            {sp.avgHeartRate ? `${sp.avgHeartRate} bpm` : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function MiniMetric({ label, value }: { label: string; value: string }) {
  return (
    <div
      className="rounded-lg border p-2.5"
      style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
    >
      <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
        {label}
      </div>
      <div className="mt-0.5 font-bold">{value}</div>
    </div>
  );
}
