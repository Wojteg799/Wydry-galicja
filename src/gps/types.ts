import type { Checkpoint, GPSPoint } from "@/domain/types";

export type GpsFileFormat = "GPX" | "TCX" | "FIT";

export interface EnrichedGpsPoint extends GPSPoint {
  segmentIndex: number;
  cumulativeDistanceMeters: number;
  elapsedSeconds: number | null;
  smoothedEle?: number | null;
  speedKmh?: number | null;
}

export interface KmSplit {
  kmIndex: number;
  distanceMeters: number;
  splitTimeSeconds: number | null;
  paceSecPerKm: number | null;
  elevationGainMeters: number | null;
  avgHeartRate: number | null;
}

export interface StopSegment {
  lat: number;
  lon: number;
  startElapsedSeconds: number;
  durationSeconds: number;
}

export interface TrackMetrics {
  distanceMeters: number;
  totalTimeSeconds: number | null;
  movingTimeSeconds: number | null;
  stoppedTimeSeconds: number | null;
  avgSpeedKmh: number | null;
  maxSpeedKmh: number | null;
  avgPaceSecPerKm: number | null;
  elevationGainMeters: number | null;
  elevationLossMeters: number | null;
  minElevationMeters: number | null;
  maxElevationMeters: number | null;
  avgHeartRate: number | null;
  maxHeartRate: number | null;
  hasTimestamps: boolean;
  hasElevation: boolean;
  hasHeartRate: boolean;
  filteredJumpCount: number;
  segmentCount: number;
  estimatedMetricsNote: string;
  kmSplits: KmSplit[];
  stops: StopSegment[];
}

export interface AnalyzedTrack {
  format: GpsFileFormat;
  trackName?: string;
  startedAt: string | null;
  points: EnrichedGpsPoint[];
  simplifiedMapPoints: Array<{ lat: number; lon: number; segmentIndex: number }>;
  checkpoints: Checkpoint[];
  metrics: TrackMetrics;
}

export interface RawGpsParseResult {
  format: GpsFileFormat;
  trackName?: string;
  segments: GPSPoint[][];
  waypoints: Checkpoint[];
  deviceReported?: {
    distanceMeters?: number | null;
    totalTimeSeconds?: number | null;
    elevationGainMeters?: number | null;
  };
}
