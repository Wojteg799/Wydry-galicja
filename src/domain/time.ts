/**
 * Narzędzia do konwersji i formatowania czasów, dystansów oraz prędkości.
 * Czasy zawsze przechowujemy liczbowo w sekundach, dystanse i przewyższenia w metrach.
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
 * Parsuje tekst w formacie HH:MM:SS (również > 24h np. "25:30:10"), MM:SS albo same minuty/sekundy.
 * Zwraca null dla pustego ciągu; rzuca błąd przy niepoprawnym formacie.
 */
export function parseDurationToSeconds(input: string): number | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const parts = trimmed.split(":").map((p) => p.trim());
  if (parts.length < 2 || parts.length > 3) {
    throw new Error("Podaj czas w formacie GG:MM:SS (np. 04:15:30 lub 25:10:00) albo MM:SS.");
  }

  const nums = parts.map((p) => {
    if (!/^\d+$/.test(p)) {
      throw new Error("Czas może zawierać wyłącznie cyfry i dwukropki.");
    }
    return Number.parseInt(p, 10);
  });

  if (parts.length === 2) {
    const [minutes, seconds] = nums;
    if (seconds >= 60) {
      throw new Error("Liczba sekund musi być mniejsza niż 60.");
    }
    return minutes * 60 + seconds;
  }

  const [hours, minutes, seconds] = nums;
  if (minutes >= 60 || seconds >= 60) {
    throw new Error("Minuty i sekundy muszą być mniejsze niż 60.");
  }
  return hours * 3600 + minutes * 60 + seconds;
}

export function splitSecondsToHms(totalSeconds: number | null | undefined): {
  hours: string;
  minutes: string;
  seconds: string;
} {
  if (totalSeconds === null || totalSeconds === undefined || Number.isNaN(totalSeconds)) {
    return { hours: "", minutes: "", seconds: "" };
  }
  const safe = Math.max(0, Math.floor(totalSeconds));
  return {
    hours: String(Math.floor(safe / 3600)),
    minutes: String(Math.floor((safe % 3600) / 60)).padStart(2, "0"),
    seconds: String(safe % 60).padStart(2, "0"),
  };
}

export function formatDistanceKm(meters: number | null | undefined, decimals = 1): string {
  if (meters === null || meters === undefined || Number.isNaN(meters)) {
    return "—";
  }
  return `${(meters / 1000).toFixed(decimals).replace(".", ",")} km`;
}

export function formatPaceMinPerKm(
  distanceMeters: number | null | undefined,
  timeSeconds: number | null | undefined,
): string {
  if (!distanceMeters || !timeSeconds || distanceMeters <= 0 || timeSeconds <= 0) {
    return "—";
  }
  const secPerKm = timeSeconds / (distanceMeters / 1000);
  const mins = Math.floor(secPerKm / 60);
  const secs = Math.round(secPerKm % 60);
  if (secs === 60) {
    return `${mins + 1}:00 min/km`;
  }
  return `${mins}:${String(secs).padStart(2, "0")} min/km`;
}

export function formatSpeedKmh(
  distanceMeters: number | null | undefined,
  timeSeconds: number | null | undefined,
): string {
  if (!distanceMeters || !timeSeconds || distanceMeters <= 0 || timeSeconds <= 0) {
    return "—";
  }
  const kmh = distanceMeters / 1000 / (timeSeconds / 3600);
  return `${kmh.toFixed(2).replace(".", ",")} km/h`;
}
