import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Formatuje czas podany w sekundach jako HH:MM:SS (również powyżej 24 godzin).
 */
export function formatDurationSeconds(totalSeconds: number | null | undefined): string {
  if (totalSeconds === null || totalSeconds === undefined || Number.isNaN(totalSeconds)) {
    return "—";
  }
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return [
    String(hours).padStart(2, "0"),
    String(minutes).padStart(2, "0"),
    String(seconds).padStart(2, "0"),
  ].join(":");
}

/**
 * Formatuje dystans z metrów na kilometry z czytelnym separatorem dziesiętnym.
 */
export function formatDistanceKm(meters: number | null | undefined, decimals = 1): string {
  if (meters === null || meters === undefined || Number.isNaN(meters)) {
    return "—";
  }
  return `${(meters / 1000).toFixed(decimals).replace(".", ",")} km`;
}
