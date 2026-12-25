import { differenceInCalendarDays, format, parseISO } from "date-fns";
import { pl } from "date-fns/locale";
import { formatDistanceKm, formatDurationSeconds, formatPaceMinPerKm } from "@/domain/time";
import type { AppSnapshot, Event, User } from "@/domain/types";
import type {
  AthleteComparisonStats,
  DistanceBucket,
  FullStatsBundle,
  GeographyStats,
  HeadToHeadPair,
  MilestoneItem,
  NormalizedParticipationEntry,
  RecordItem,
  SportingResultsStats,
  StatsFilter,
  SummaryKpis,
  TimeActivityStats,
} from "./types";

const WEEKDAY_LABELS = ["Pon", "Wt", "Śr", "Czw", "Pt", "Sob", "Nd"];

export function calculateBeatenPercentage(
  place: number | null | undefined,
  total: number | null | undefined,
): number | null {
  if (
    place === null ||
    place === undefined ||
    total === null ||
    total === undefined ||
    total <= 1 ||
    place <= 0 ||
    place > total
  ) {
    return null;
  }
  return ((total - place) / (total - 1)) * 100;
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[mid - 1] + sorted[mid]) / 2;
  }
  return sorted[mid];
}

export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.min(
    1,
    Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2,
  );
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function matchesDistanceBucket(
  distanceMeters: number | null | undefined,
  bucket: DistanceBucket,
): boolean {
  if (bucket === "all") return true;
  if (distanceMeters === null || distanceMeters === undefined) return false;
  const km = distanceMeters / 1000;
  if (bucket === "short") return km < 15;
  if (bucket === "medium") return km >= 15 && km < 35;
  if (bucket === "long") return km >= 35 && km <= 60;
  return km > 60;
}

function getDistanceBucketLabel(distanceMeters: number | null | undefined): string {
  if (distanceMeters === null || distanceMeters === undefined) return "Nieznany";
  const km = distanceMeters / 1000;
  if (km < 15) return "< 15 km";
  if (km < 35) return "15–35 km";
  if (km <= 60) return "35–60 km";
  return "> 60 km";
}

function resolveEventDistance(
  actual: number | null | undefined,
  nominal: number | null | undefined,
): { meters: number | null; isActual: boolean } {
  if (actual !== null && actual !== undefined) {
    return { meters: actual, isActual: true };
  }
  if (nominal !== null && nominal !== undefined) {
    return { meters: nominal, isActual: false };
  }
  return { meters: null, isActual: false };
}

function isHistoricalStartedEvent(ev: Event, todayIso: string): boolean {
  if (ev.deletedAt) return false;
  if (ev.status === "odwołane") return false;
  // Nie licz przyszłych zawodów do statystyk historycznych
  if (ev.startDate > todayIso) return false;
  if (ev.status === "planowane" || ev.status === "potwierdzone" || ev.status === "przełożone") {
    return false;
  }
  return true;
}

function filterEventsByCriteria(events: Event[], filter: StatsFilter, todayIso: string): Event[] {
  return events.filter((ev) => {
    if (!isHistoricalStartedEvent(ev, todayIso)) return false;
    if (filter.year !== "all" && ev.seasonYear !== filter.year) return false;
    if (filter.dateFrom && ev.startDate < filter.dateFrom) return false;
    if (filter.dateTo && ev.startDate > filter.dateTo) return false;
    if (filter.discipline !== "all" && ev.discipline !== filter.discipline) return false;
    if (filter.format !== "all" && ev.format !== filter.format) return false;
    if (
      filter.voivodeship !== "all" &&
      (ev.location.voivodeship ?? "").toLowerCase() !== filter.voivodeship.toLowerCase()
    ) {
      return false;
    }
    if (filter.seriesName !== "all" && (ev.seriesName ?? "") !== filter.seriesName) {
      return false;
    }
    return true;
  });
}

function collectNormalizedEntries(
  snapshot: AppSnapshot,
  filteredEvents: Event[],
  filter: StatsFilter,
): NormalizedParticipationEntry[] {
  const eventMap = new Map(filteredEvents.map((e) => [e.id, e]));
  const entries: NormalizedParticipationEntry[] = [];

  for (const r of snapshot.individualResults) {
    if (r.deletedAt) continue;
    const ev = eventMap.get(r.eventId);
    if (!ev) continue;
    // Nie licz DNS, UNKNOWN i PENDING jako rzeczywistego startu
    if (r.status === "DNS" || r.status === "UNKNOWN" || r.status === "PENDING") continue;
    if (filter.scope === "athlete" && filter.userId && r.userId !== filter.userId) continue;

    const { meters, isActual } = resolveEventDistance(
      r.actualDistanceMeters,
      ev.nominalDistanceMeters,
    );
    if (!matchesDistanceBucket(meters, filter.distanceBucket)) continue;

    const timeSec =
      r.officialTimeSeconds ?? r.netTimeSeconds ?? r.grossTimeSeconds ?? null;

    entries.push({
      key: `ind-${r.id}`,
      eventId: ev.id,
      eventName: ev.name,
      edition: ev.edition,
      startDate: ev.startDate,
      seasonYear: ev.seasonYear,
      discipline: ev.discipline,
      format: ev.format,
      isTeamRecord: false,
      userId: r.userId,
      memberUserIds: [r.userId],
      status: r.status,
      timeSeconds: timeSec,
      distanceMeters: meters,
      isActualDistance: isActual,
      elevationGainMeters: r.elevationGainMeters ?? ev.elevationGainMeters ?? null,
      place: r.placeOpen ?? null,
      totalParticipants: r.totalClassifiedOpen ?? ev.participantsTotal ?? null,
      classificationLabel: "OPEN",
      relativeBeatenPct: calculateBeatenPercentage(
        r.placeOpen,
        r.totalClassifiedOpen ?? ev.participantsTotal,
      ),
      pointsEarned: r.pointsEarned ?? null,
      penaltyPoints: r.penaltyPoints ?? null,
      locality: ev.location.locality,
      voivodeship: ev.location.voivodeship,
      country: ev.location.country,
      latitude: ev.location.latitude,
      longitude: ev.location.longitude,
      seriesName: ev.seriesName,
    });
  }

  for (const tr of snapshot.teamResults) {
    if (tr.deletedAt) continue;
    const ev = eventMap.get(tr.eventId);
    if (!ev) continue;
    if (tr.status === "DNS" || tr.status === "UNKNOWN" || tr.status === "PENDING") continue;
    if (
      filter.scope === "athlete" &&
      filter.userId &&
      !tr.memberUserIds.includes(filter.userId)
    ) {
      continue;
    }

    const { meters, isActual } = resolveEventDistance(
      tr.actualDistanceMeters,
      ev.nominalDistanceMeters,
    );
    if (!matchesDistanceBucket(meters, filter.distanceBucket)) continue;

    entries.push({
      key: `team-${tr.id}`,
      eventId: ev.id,
      eventName: ev.name,
      edition: ev.edition,
      startDate: ev.startDate,
      seasonYear: ev.seasonYear,
      discipline: ev.discipline,
      format: ev.format,
      isTeamRecord: true,
      memberUserIds: tr.memberUserIds,
      status: tr.status,
      timeSeconds: tr.officialTimeSeconds ?? null,
      distanceMeters: meters,
      isActualDistance: isActual,
      elevationGainMeters: tr.elevationGainMeters ?? ev.elevationGainMeters ?? null,
      place: tr.placeTeam ?? null,
      totalParticipants: tr.totalTeams ?? ev.teamsTotal ?? null,
      classificationLabel: "Drużynowa",
      relativeBeatenPct: calculateBeatenPercentage(
        tr.placeTeam,
        tr.totalTeams ?? ev.teamsTotal,
      ),
      pointsEarned: tr.pointsEarned ?? null,
      penaltyPoints: tr.penaltyPoints ?? null,
      locality: ev.location.locality,
      voivodeship: ev.location.voivodeship,
      country: ev.location.country,
      latitude: ev.location.latitude,
      longitude: ev.location.longitude,
      seriesName: ev.seriesName,
    });
  }

  return entries.sort((a, b) => a.startDate.localeCompare(b.startDate));
}

export function computeSummaryKpis(
  entries: NormalizedParticipationEntry[],
  scope: StatsFilter["scope"],
): SummaryKpis {
  const uniqueEventIds = new Set(entries.map((e) => e.eventId));
  const teamStartsCount = entries.filter((e) => e.isTeamRecord).length;
  const finishedCount = entries.filter((e) => e.status === "FIN").length;
  const notFinishedCount = entries.filter((e) => e.status === "DNF" || e.status === "DSQ").length;
  const startsCount = entries.length;

  const places = entries
    .filter((e) => e.status === "FIN" && e.place !== null && e.place > 0)
    .map((e) => e.place as number);

  const winsCount = places.filter((p) => p === 1).length;
  const secondPlacesCount = places.filter((p) => p === 2).length;
  const thirdPlacesCount = places.filter((p) => p === 3).length;
  const podiumCount = winsCount + secondPlacesCount + thirdPlacesCount;
  const top5Count = places.filter((p) => p <= 5).length;
  const top10Count = places.filter((p) => p <= 10).length;

  // Rozróżnienie: dystans trasy wspólnej vs osobokilometry
  // Dla wydarzenia, gdzie kilku zawodników szło osobno tę samą trasę drużynowo lub indywidualnie:
  // teamRouteDistanceMeters bierze maksymalny dystans dla każdego unikalnego eventId raz;
  // personDistanceMeters sumuje dystans dla każdego uczestniczącego zawodnika (w trybie team: pomnożony przez liczbę członków w teamResult).
  const maxDistPerEvent = new Map<string, number>();
  let personDistanceMeters = 0;

  for (const e of entries) {
    if (e.distanceMeters !== null) {
      const prev = maxDistPerEvent.get(e.eventId) ?? 0;
      if (e.distanceMeters > prev) {
        maxDistPerEvent.set(e.eventId, e.distanceMeters);
      }
      const multiplier = scope === "athlete" ? 1 : e.memberUserIds.length;
      personDistanceMeters += e.distanceMeters * multiplier;
    }
  }

  const teamRouteDistanceMeters = [...maxDistPerEvent.values()].reduce((a, b) => a + b, 0);

  const distances = entries
    .map((e) => e.distanceMeters)
    .filter((d): d is number => d !== null);
  const elevations = entries
    .map((e) => e.elevationGainMeters)
    .filter((el): el is number => el !== null);
  const times = entries
    .map((e) => e.timeSeconds)
    .filter((t): t is number => t !== null);

  // Średnia prędkość łączna = suma dystansów / suma odpowiadających im czasów (tylko pary z obiema danymi)
  let pairedDistanceMeters = 0;
  let pairedTimeSeconds = 0;
  let speedPaceCount = 0;
  for (const e of entries) {
    if (e.distanceMeters && e.timeSeconds && e.distanceMeters > 0 && e.timeSeconds > 0) {
      pairedDistanceMeters += e.distanceMeters;
      pairedTimeSeconds += e.timeSeconds;
      speedPaceCount += 1;
    }
  }

  const avgSpeedKmh =
    pairedTimeSeconds > 0 ? pairedDistanceMeters / 1000 / (pairedTimeSeconds / 3600) : null;
  const avgPaceSecPerKm =
    pairedDistanceMeters > 0 ? pairedTimeSeconds / (pairedDistanceMeters / 1000) : null;

  const earnedPoints = entries
    .map((e) => e.pointsEarned)
    .filter((p): p is number => p !== null);
  const penaltyPoints = entries
    .map((e) => e.penaltyPoints)
    .filter((p): p is number => p !== null);

  return {
    uniqueEventsCount: uniqueEventIds.size,
    startsCount,
    teamStartsCount,
    finishedCount,
    notFinishedCount,
    completionRatePct: startsCount > 0 ? (finishedCount / startsCount) * 100 : null,
    winsCount,
    secondPlacesCount,
    thirdPlacesCount,
    podiumCount,
    podiumRatePct: startsCount > 0 ? (podiumCount / startsCount) * 100 : null,
    top5Count,
    top10Count,
    teamRouteDistanceMeters,
    personDistanceMeters,
    totalTimeSeconds: times.reduce((a, b) => a + b, 0),
    totalElevationMeters: elevations.reduce((a, b) => a + b, 0),
    avgDistanceMeters:
      distances.length > 0 ? distances.reduce((a, b) => a + b, 0) / distances.length : null,
    medianDistanceMeters: median(distances),
    avgSpeedKmh,
    avgPaceSecPerKm,
    avgPlace: places.length > 0 ? places.reduce((a, b) => a + b, 0) / places.length : null,
    bestPlace: places.length > 0 ? Math.min(...places) : null,
    medianPlace: median(places),
    totalPointsEarned:
      earnedPoints.length > 0 ? earnedPoints.reduce((a, b) => a + b, 0) : null,
    totalPenaltyPoints:
      penaltyPoints.length > 0 ? penaltyPoints.reduce((a, b) => a + b, 0) : null,
    observations: {
      distance: distances.length,
      speedPace: speedPaceCount,
      elevation: elevations.length,
      time: times.length,
      place: places.length,
      points: earnedPoints.length + penaltyPoints.length,
    },
  };
}

function computeTimeActivity(entries: NormalizedParticipationEntry[]): TimeActivityStats {
  const monthMap = new Map<string, { starts: number; distanceMeters: number }>();
  const yearMap = new Map<number, { starts: number; distanceMeters: number; elevationM: number }>();
  const weekdayCounts = new Array<number>(7).fill(0);
  const dayMap = new Map<string, { count: number; distanceMeters: number }>();

  // Grupujemy po unikalnych wydarzeniach w widoku drużynowym dla dystansu trasy lub po wpisach
  const seenEventForDay = new Set<string>();

  for (const e of entries) {
    const monthKey = e.startDate.slice(0, 7);
    const mEntry = monthMap.get(monthKey) ?? { starts: 0, distanceMeters: 0 };
    mEntry.starts += 1;
    mEntry.distanceMeters += e.distanceMeters ?? 0;
    monthMap.set(monthKey, mEntry);

    const yEntry = yearMap.get(e.seasonYear) ?? { starts: 0, distanceMeters: 0, elevationM: 0 };
    yEntry.starts += 1;
    yEntry.distanceMeters += e.distanceMeters ?? 0;
    yEntry.elevationM += e.elevationGainMeters ?? 0;
    yearMap.set(e.seasonYear, yEntry);

    if (!seenEventForDay.has(e.eventId)) {
      seenEventForDay.add(e.eventId);
      const dt = parseISO(e.startDate);
      const jsDay = dt.getDay(); // 0=Nd..6=Sob
      const monIdx = jsDay === 0 ? 6 : jsDay - 1;
      weekdayCounts[monIdx] += 1;

      const dEntry = dayMap.get(e.startDate) ?? { count: 0, distanceMeters: 0 };
      dEntry.count += 1;
      dEntry.distanceMeters += e.distanceMeters ?? 0;
      dayMap.set(e.startDate, dEntry);
    }
  }

  let cumStarts = 0;
  let cumDistKm = 0;
  const monthly = [...monthMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([monthKey, val]) => {
      const distKm = Number((val.distanceMeters / 1000).toFixed(1));
      cumStarts += val.starts;
      cumDistKm = Number((cumDistKm + distKm).toFixed(1));
      return {
        monthKey,
        label: format(parseISO(`${monthKey}-01`), "LLL yy", { locale: pl }),
        starts: val.starts,
        distanceKm: distKm,
        cumulativeStarts: cumStarts,
        cumulativeDistanceKm: cumDistKm,
      };
    });

  const sortedYears = [...yearMap.entries()].sort(([a], [b]) => a - b);
  const yearly = sortedYears.map(([year, val], idx) => {
    const distKm = Number((val.distanceMeters / 1000).toFixed(1));
    const prevKm = idx > 0 ? Number((sortedYears[idx - 1][1].distanceMeters / 1000).toFixed(1)) : null;
    return {
      year,
      starts: val.starts,
      distanceKm: distKm,
      elevationM: val.elevationM,
      yoyDistanceDiffKm: prevKm !== null ? Number((distKm - prevKm).toFixed(1)) : null,
    };
  });

  const mostActiveMonth =
    monthly.length > 0
      ? [...monthly].sort((a, b) => b.starts - a.starts || b.distanceKm - a.distanceKm)[0]
      : null;

  const uniqueDates = [...dayMap.keys()].sort();
  let longestGapDays: TimeActivityStats["longestGapDays"] = null;
  for (let i = 1; i < uniqueDates.length; i++) {
    const diff = differenceInCalendarDays(parseISO(uniqueDates[i]), parseISO(uniqueDates[i - 1]));
    if (!longestGapDays || diff > longestGapDays.days) {
      longestGapDays = {
        days: diff,
        fromDate: uniqueDates[i - 1],
        toDate: uniqueDates[i],
      };
    }
  }

  return {
    monthly,
    yearly,
    weekdays: WEEKDAY_LABELS.map((label, idx) => ({
      weekdayIndex: idx,
      label,
      starts: weekdayCounts[idx],
    })),
    heatmapDays: [...dayMap.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, val]) => ({
        date,
        count: val.count,
        distanceKm: Number((val.distanceMeters / 1000).toFixed(1)),
      })),
    mostActiveMonth: mostActiveMonth
      ? {
          monthKey: mostActiveMonth.monthKey,
          starts: mostActiveMonth.starts,
          distanceKm: mostActiveMonth.distanceKm,
        }
      : null,
    longestGapDays,
  };
}

function computeSportingResults(entries: NormalizedParticipationEntry[]): SportingResultsStats {
  const placeHistory = entries
    .filter((e) => e.status === "FIN" && e.place !== null)
    .map((e) => ({
      eventId: e.eventId,
      eventName: e.eventName,
      date: e.startDate,
      place: e.place as number,
      total: e.totalParticipants,
      beatenPct: e.relativeBeatenPct,
    }));

  const bucketCounts = {
    "1. miejsce": 0,
    "2–3. miejsce": 0,
    "4–10. miejsce": 0,
    "11–25. miejsce": 0,
    "26+ miejsce": 0,
  };

  for (const h of placeHistory) {
    if (h.place === 1) bucketCounts["1. miejsce"] += 1;
    else if (h.place <= 3) bucketCounts["2–3. miejsce"] += 1;
    else if (h.place <= 10) bucketCounts["4–10. miejsce"] += 1;
    else if (h.place <= 25) bucketCounts["11–25. miejsce"] += 1;
    else bucketCounts["26+ miejsce"] += 1;
  }

  const discMap = new Map<
    string,
    { starts: number; finished: number; podiums: number; distanceMeters: number }
  >();
  const distBucketMap = new Map<
    string,
    { starts: number; podiums: number; distSum: number; timeSum: number }
  >();

  for (const e of entries) {
    const d = discMap.get(e.discipline) ?? {
      starts: 0,
      finished: 0,
      podiums: 0,
      distanceMeters: 0,
    };
    d.starts += 1;
    if (e.status === "FIN") d.finished += 1;
    if (e.status === "FIN" && e.place !== null && e.place <= 3) d.podiums += 1;
    d.distanceMeters += e.distanceMeters ?? 0;
    discMap.set(e.discipline, d);

    const bLabel = getDistanceBucketLabel(e.distanceMeters);
    const b = distBucketMap.get(bLabel) ?? { starts: 0, podiums: 0, distSum: 0, timeSum: 0 };
    b.starts += 1;
    if (e.status === "FIN" && e.place !== null && e.place <= 3) b.podiums += 1;
    if (e.distanceMeters && e.timeSeconds && e.timeSeconds > 0) {
      b.distSum += e.distanceMeters;
      b.timeSum += e.timeSeconds;
    }
    distBucketMap.set(bLabel, b);
  }

  const beatenValues = entries
    .map((e) => e.relativeBeatenPct)
    .filter((v): v is number => v !== null);

  const distanceVsPace = entries
    .filter((e) => e.distanceMeters && e.timeSeconds && e.distanceMeters > 0 && e.timeSeconds > 0)
    .map((e) => ({
      eventName: e.eventName,
      distanceKm: Number(((e.distanceMeters as number) / 1000).toFixed(1)),
      paceMinPerKm: Number(
        ((e.timeSeconds as number) / 60 / ((e.distanceMeters as number) / 1000)).toFixed(2),
      ),
    }));

  const elevationVsTime = entries
    .filter(
      (e) =>
        e.elevationGainMeters !== null &&
        e.elevationGainMeters > 0 &&
        e.timeSeconds !== null &&
        e.timeSeconds > 0,
    )
    .map((e) => ({
      eventName: e.eventName,
      elevationM: e.elevationGainMeters as number,
      timeHours: Number(((e.timeSeconds as number) / 3600).toFixed(2)),
    }));

  return {
    placeHistory,
    placeBuckets: Object.entries(bucketCounts).map(([label, count]) => ({ label, count })),
    byDiscipline: [...discMap.entries()].map(([discipline, val]) => ({
      discipline,
      starts: val.starts,
      finished: val.finished,
      podiums: val.podiums,
      distanceKm: Number((val.distanceMeters / 1000).toFixed(1)),
    })),
    byDistanceBucket: [...distBucketMap.entries()].map(([bucket, val]) => ({
      bucket,
      starts: val.starts,
      podiums: val.podiums,
      avgSpeedKmh:
        val.timeSum > 0 ? Number((val.distSum / 1000 / (val.timeSum / 3600)).toFixed(2)) : null,
    })),
    avgBeatenPct:
      beatenValues.length > 0
        ? beatenValues.reduce((a, b) => a + b, 0) / beatenValues.length
        : null,
    beatenObservations: beatenValues.length,
    distanceVsPace,
    elevationVsTime,
  };
}

function computeComparison(
  snapshot: AppSnapshot,
  filteredEvents: Event[],
  filter: StatsFilter,
): AthleteComparisonStats {
  const users: User[] = snapshot.users;
  const eventMap = new Map(filteredEvents.map((e) => [e.id, e]));

  const validInd = snapshot.individualResults.filter((r) => {
    if (r.deletedAt || r.status === "DNS" || r.status === "UNKNOWN" || r.status === "PENDING") {
      return false;
    }
    const ev = eventMap.get(r.eventId);
    if (!ev) return false;
    const { meters } = resolveEventDistance(r.actualDistanceMeters, ev.nominalDistanceMeters);
    return matchesDistanceBucket(meters, filter.distanceBucket);
  });

  const validTeam = snapshot.teamResults.filter((tr) => {
    if (tr.deletedAt || tr.status === "DNS" || tr.status === "UNKNOWN" || tr.status === "PENDING") {
      return false;
    }
    const ev = eventMap.get(tr.eventId);
    if (!ev) return false;
    const { meters } = resolveEventDistance(tr.actualDistanceMeters, ev.nominalDistanceMeters);
    return matchesDistanceBucket(meters, filter.distanceBucket);
  });

  const perAthlete = users.map((u) => {
    const ind = validInd.filter((r) => r.userId === u.id);
    const team = validTeam.filter((tr) => tr.memberUserIds.includes(u.id));

    let starts = 0;
    let finished = 0;
    let podiums = 0;
    let wins = 0;
    let distM = 0;
    let elevM = 0;
    let timeSec = 0;
    let pairedDist = 0;
    let pairedTime = 0;

    for (const r of ind) {
      const ev = eventMap.get(r.eventId)!;
      starts += 1;
      if (r.status === "FIN") finished += 1;
      if (r.status === "FIN" && r.placeOpen && r.placeOpen <= 3) podiums += 1;
      if (r.status === "FIN" && r.placeOpen === 1) wins += 1;
      const d = r.actualDistanceMeters ?? ev.nominalDistanceMeters ?? 0;
      const t = r.officialTimeSeconds ?? 0;
      distM += d;
      elevM += r.elevationGainMeters ?? ev.elevationGainMeters ?? 0;
      timeSec += t;
      if (d > 0 && t > 0) {
        pairedDist += d;
        pairedTime += t;
      }
    }

    for (const tr of team) {
      const ev = eventMap.get(tr.eventId)!;
      starts += 1;
      if (tr.status === "FIN") finished += 1;
      if (tr.status === "FIN" && tr.placeTeam && tr.placeTeam <= 3) podiums += 1;
      if (tr.status === "FIN" && tr.placeTeam === 1) wins += 1;
      const d = tr.actualDistanceMeters ?? ev.nominalDistanceMeters ?? 0;
      const t = tr.officialTimeSeconds ?? 0;
      distM += d;
      elevM += tr.elevationGainMeters ?? ev.elevationGainMeters ?? 0;
      timeSec += t;
      if (d > 0 && t > 0) {
        pairedDist += d;
        pairedTime += t;
      }
    }

    return {
      userId: u.id,
      name: u.firstName,
      color: u.color,
      starts,
      finished,
      podiums,
      wins,
      distanceKm: Number((distM / 1000).toFixed(1)),
      elevationM: elevM,
      timeSeconds: timeSec,
      avgSpeedKmh:
        pairedTime > 0 ? Number((pairedDist / 1000 / (pairedTime / 3600)).toFixed(2)) : null,
    };
  });

  // Liczenie wspólnych startów całej trójki
  let sharedAllThreeCount = 0;
  for (const ev of filteredEvents) {
    const indUsers = new Set(validInd.filter((r) => r.eventId === ev.id).map((r) => r.userId));
    const teamHasAll = validTeam.some(
      (tr) => tr.eventId === ev.id && users.every((u) => tr.memberUserIds.includes(u.id)),
    );
    if (teamHasAll || users.every((u) => indUsers.has(u.id))) {
      sharedAllThreeCount += 1;
    }
  }

  // Pojedynki H2H: porównujemy wyłącznie porównywalne starty indywidualne w tych samych zawodach (taki sam eventId i kategoria, obaj FIN)
  const headToHead: HeadToHeadPair[] = [];
  for (let i = 0; i < users.length; i++) {
    for (let j = i + 1; j < users.length; j++) {
      const uA = users[i];
      const uB = users[j];
      let sharedEvents = 0;
      let comparableDuels = 0;
      let winsA = 0;
      let winsB = 0;
      let ties = 0;
      let timeDiffSum = 0;
      let timeDiffCount = 0;

      for (const ev of filteredEvents) {
        const resA = validInd.find((r) => r.eventId === ev.id && r.userId === uA.id);
        const resB = validInd.find((r) => r.eventId === ev.id && r.userId === uB.id);
        const bothTeam = validTeam.some(
          (tr) =>
            tr.eventId === ev.id &&
            tr.memberUserIds.includes(uA.id) &&
            tr.memberUserIds.includes(uB.id),
        );

        if ((resA && resB) || bothTeam) {
          sharedEvents += 1;
        }

        // Bezpośredni pojedynek wyłącznie gdy obaj mają wynik indywidualny w tej samej kategorii i obaj FIN
        if (
          resA &&
          resB &&
          resA.status === "FIN" &&
          resB.status === "FIN" &&
          (resA.categoryId ?? null) === (resB.categoryId ?? null)
        ) {
          if (resA.officialTimeSeconds && resB.officialTimeSeconds) {
            comparableDuels += 1;
            const diff = resA.officialTimeSeconds - resB.officialTimeSeconds;
            timeDiffSum += diff;
            timeDiffCount += 1;
            if (diff < 0) winsA += 1;
            else if (diff > 0) winsB += 1;
            else ties += 1;
          } else if (resA.placeOpen && resB.placeOpen) {
            comparableDuels += 1;
            if (resA.placeOpen < resB.placeOpen) winsA += 1;
            else if (resA.placeOpen > resB.placeOpen) winsB += 1;
            else ties += 1;
          }
        }
      }

      headToHead.push({
        userAId: uA.id,
        userAName: uA.firstName,
        userBId: uB.id,
        userBName: uB.firstName,
        sharedEvents,
        comparableDuels,
        winsA,
        winsB,
        ties,
        avgTimeDiffSeconds: timeDiffCount > 0 ? Math.round(timeDiffSum / timeDiffCount) : null,
      });
    }
  }

  return { perAthlete, sharedAllThreeCount, headToHead };
}

function computeRecords(
  entries: NormalizedParticipationEntry[],
  users: User[],
  comparison: AthleteComparisonStats,
): RecordItem[] {
  const userName = (e: NormalizedParticipationEntry) =>
    e.isTeamRecord
      ? "Drużyna"
      : (users.find((u) => u.id === e.userId)?.firstName ?? "Zawodnik");

  const withDistance = entries.filter((e) => e.distanceMeters !== null && e.distanceMeters > 0);
  const withTime = entries.filter((e) => e.timeSeconds !== null && e.timeSeconds > 0);
  const withElev = entries.filter(
    (e) => e.elevationGainMeters !== null && e.elevationGainMeters > 0,
  );
  const withSpeed = entries.filter(
    (e) => e.distanceMeters && e.timeSeconds && e.distanceMeters > 0 && e.timeSeconds > 0,
  );
  const withPlace = entries.filter((e) => e.status === "FIN" && e.place !== null && e.place > 0);
  const withBeaten = entries.filter((e) => e.relativeBeatenPct !== null);

  const longest = [...withDistance].sort((a, b) => b.distanceMeters! - a.distanceMeters!)[0];
  const shortest = [...withDistance].sort((a, b) => a.distanceMeters! - b.distanceMeters!)[0];
  const longestTime = [...withTime].sort((a, b) => b.timeSeconds! - a.timeSeconds!)[0];
  const highestElev = [...withElev].sort(
    (a, b) => b.elevationGainMeters! - a.elevationGainMeters!,
  )[0];
  const fastestSpeed = [...withSpeed].sort(
    (a, b) => b.distanceMeters! / b.timeSeconds! - a.distanceMeters! / a.timeSeconds!,
  )[0];
  const bestPlace = [...withPlace].sort((a, b) => a.place! - b.place!)[0];
  const bestRelative = [...withBeaten].sort(
    (a, b) => b.relativeBeatenPct! - a.relativeBeatenPct!,
  )[0];

  const byMonth = new Map<string, number>();
  const byYear = new Map<number, number>();
  const podiumsByYear = new Map<number, number>();
  for (const e of entries) {
    const mk = e.startDate.slice(0, 7);
    byMonth.set(mk, (byMonth.get(mk) ?? 0) + 1);
    byYear.set(e.seasonYear, (byYear.get(e.seasonYear) ?? 0) + 1);
    if (e.status === "FIN" && e.place && e.place <= 3) {
      podiumsByYear.set(e.seasonYear, (podiumsByYear.get(e.seasonYear) ?? 0) + 1);
    }
  }

  const bestMonth = [...byMonth.entries()].sort((a, b) => b[1] - a[1])[0];
  const bestYear = [...byYear.entries()].sort((a, b) => b[1] - a[1])[0];
  const bestMedalYear = [...podiumsByYear.entries()].sort((a, b) => b[1] - a[1])[0];

  const items: RecordItem[] = [];
  if (longest) {
    items.push({
      id: "rec-longest-dist",
      label: "Najdłuższy dystans",
      valueLabel: formatDistanceKm(longest.distanceMeters, 1),
      eventId: longest.eventId,
      eventName: longest.eventName,
      date: longest.startDate,
      athleteName: userName(longest),
    });
  }
  if (shortest) {
    items.push({
      id: "rec-shortest-dist",
      label: "Najkrótszy dystans",
      valueLabel: formatDistanceKm(shortest.distanceMeters, 1),
      eventId: shortest.eventId,
      eventName: shortest.eventName,
      date: shortest.startDate,
      athleteName: userName(shortest),
    });
  }
  if (longestTime) {
    items.push({
      id: "rec-longest-time",
      label: "Najdłuższy czas aktywności",
      valueLabel: formatDurationSeconds(longestTime.timeSeconds),
      eventId: longestTime.eventId,
      eventName: longestTime.eventName,
      date: longestTime.startDate,
      athleteName: userName(longestTime),
    });
  }
  if (highestElev) {
    items.push({
      id: "rec-max-elev",
      label: "Największe przewyższenie",
      valueLabel: `${highestElev.elevationGainMeters} m`,
      eventId: highestElev.eventId,
      eventName: highestElev.eventName,
      date: highestElev.startDate,
      athleteName: userName(highestElev),
    });
  }
  if (fastestSpeed) {
    const kmh = fastestSpeed.distanceMeters! / 1000 / (fastestSpeed.timeSeconds! / 3600);
    items.push({
      id: "rec-max-speed",
      label: "Najwyższa średnia prędkość / najlepsze tempo",
      valueLabel: `${kmh.toFixed(2).replace(".", ",")} km/h (${formatPaceMinPerKm(fastestSpeed.distanceMeters, fastestSpeed.timeSeconds)})`,
      eventId: fastestSpeed.eventId,
      eventName: fastestSpeed.eventName,
      date: fastestSpeed.startDate,
      athleteName: userName(fastestSpeed),
    });
  }
  if (bestPlace) {
    items.push({
      id: "rec-best-place",
      label: "Najlepsze miejsce",
      valueLabel: `${bestPlace.place}. miejsce`,
      eventId: bestPlace.eventId,
      eventName: bestPlace.eventName,
      date: bestPlace.startDate,
      athleteName: userName(bestPlace),
    });
  }
  if (bestRelative) {
    items.push({
      id: "rec-best-rel",
      label: "Najlepszy wynik względny",
      valueLabel: `Pokonano ${bestRelative.relativeBeatenPct!.toFixed(1).replace(".", ",")}% stawki`,
      eventId: bestRelative.eventId,
      eventName: bestRelative.eventName,
      date: bestRelative.startDate,
      athleteName: userName(bestRelative),
    });
  }
  if (bestMonth) {
    items.push({
      id: "rec-month-starts",
      label: "Najwięcej startów w miesiącu",
      valueLabel: `${bestMonth[1]} starty (${bestMonth[0]})`,
    });
  }
  if (bestYear) {
    items.push({
      id: "rec-year-starts",
      label: "Najwięcej startów w roku",
      valueLabel: `${bestYear[1]} startów (rok ${bestYear[0]})`,
    });
  }
  if (bestMedalYear) {
    items.push({
      id: "rec-season-medals",
      label: "Najwięcej miejsc na podium w sezonie",
      valueLabel: `${bestMedalYear[1]} podium (sezon ${bestMedalYear[0]})`,
    });
  }
  items.push({
    id: "rec-shared-all",
    label: "Wspólne starty całej trójki",
    valueLabel: `${comparison.sharedAllThreeCount} razy razem`,
  });

  return items;
}

function computeGeography(
  entries: NormalizedParticipationEntry[],
  snapshot: AppSnapshot,
): GeographyStats {
  const uniqueEventsMap = new Map<string, NormalizedParticipationEntry>();
  for (const e of entries) {
    if (!uniqueEventsMap.has(e.eventId)) uniqueEventsMap.set(e.eventId, e);
  }
  const uniqueEvents = [...uniqueEventsMap.values()];

  const voivMap = new Map<string, number>();
  const locMap = new Map<string, { voivodeship?: string; count: number }>();
  const countryMap = new Map<string, number>();

  const baseLat = snapshot.settings.baseLatitude;
  const baseLon = snapshot.settings.baseLongitude;
  let farthestTrip: GeographyStats["farthestTrip"] = null;

  for (const ev of uniqueEvents) {
    if (ev.voivodeship) {
      voivMap.set(ev.voivodeship, (voivMap.get(ev.voivodeship) ?? 0) + 1);
    }
    if (ev.locality) {
      const prev = locMap.get(ev.locality) ?? { voivodeship: ev.voivodeship, count: 0 };
      prev.count += 1;
      locMap.set(ev.locality, prev);
    }
    countryMap.set(ev.country || "Polska", (countryMap.get(ev.country || "Polska") ?? 0) + 1);

    if (
      baseLat !== null &&
      baseLat !== undefined &&
      baseLon !== null &&
      baseLon !== undefined &&
      ev.latitude !== null &&
      ev.latitude !== undefined &&
      ev.longitude !== null &&
      ev.longitude !== undefined
    ) {
      const distKm = haversineDistanceKm(baseLat, baseLon, ev.latitude, ev.longitude);
      if (!farthestTrip || distKm > farthestTrip.distanceKmFromBase) {
        farthestTrip = {
          eventId: ev.eventId,
          eventName: ev.eventName,
          locality: ev.locality,
          date: ev.startDate,
          distanceKmFromBase: Math.round(distKm),
        };
      }
    }
  }

  return {
    uniqueLocalities: locMap.size,
    uniqueVoivodeships: voivMap.size,
    uniqueCountries: countryMap.size,
    byVoivodeship: [...voivMap.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([voivodeship, eventsCount]) => ({ voivodeship, eventsCount })),
    topLocalities: [...locMap.entries()]
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, 8)
      .map(([locality, v]) => ({ locality, voivodeship: v.voivodeship, eventsCount: v.count })),
    byCountry: [...countryMap.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([country, eventsCount]) => ({ country, eventsCount })),
    farthestTrip,
  };
}

function computeMilestonesAndFacts(
  entries: NormalizedParticipationEntry[],
  summary: SummaryKpis,
  comparison: AthleteComparisonStats,
  geography: GeographyStats,
  timeActivity: TimeActivityStats,
): { milestones: MilestoneItem[]; funFacts: string[] } {
  const milestones: MilestoneItem[] = [];
  const startThresholds = [10, 25, 50, 100, 250];
  for (const t of startThresholds) {
    milestones.push({
      id: `ms-starts-${t}`,
      title: `${t} startów`,
      description: `Osiągnięcie progu ${t} oficjalnych startów (bez DNS).`,
      achieved: summary.startsCount >= t,
      progressLabel: `${Math.min(summary.startsCount, t)} / ${t}`,
      achievedDate: entries[t - 1]?.startDate,
    });
  }

  const kmTotal = summary.teamRouteDistanceMeters / 1000;
  const kmThresholds = [100, 500, 1000, 2500, 5000];
  for (const t of kmThresholds) {
    milestones.push({
      id: `ms-km-${t}`,
      title: `${t} km na trasach`,
      description: `Łączny dystans pokonany na zawodach osiąga ${t} km.`,
      achieved: kmTotal >= t,
      progressLabel: `${Math.min(Math.round(kmTotal), t)} / ${t} km`,
    });
  }

  const firstPodium = entries.find((e) => e.status === "FIN" && e.place && e.place <= 3);
  const firstWin = entries.find((e) => e.status === "FIN" && e.place === 1);

  milestones.push({
    id: "ms-first-podium",
    title: "Pierwsze podium",
    description: firstPodium
      ? `${firstPodium.eventName} (${firstPodium.place}. miejsce)`
      : "Jeszcze przed nami!",
    achieved: Boolean(firstPodium),
    progressLabel: firstPodium ? "Zdobyte" : "0 / 1",
    achievedDate: firstPodium?.startDate,
  });

  milestones.push({
    id: "ms-first-win",
    title: "Pierwsze zwycięstwo",
    description: firstWin ? `${firstWin.eventName}` : "Cel do zrealizowania.",
    achieved: Boolean(firstWin),
    progressLabel: firstWin ? "Zdobyte" : "0 / 1",
    achievedDate: firstWin?.startDate,
  });

  milestones.push({
    id: "ms-all-three",
    title: "Wspólny start całej trójki",
    description: "Wiesiek, Marek i Zbyszek na tej samej imprezie sportowej.",
    achieved: comparison.sharedAllThreeCount > 0,
    progressLabel: `${comparison.sharedAllThreeCount} razy`,
  });

  const funFacts: string[] = [
    `Łączny dystans wspólnych tras wynosi ${formatDistanceKm(summary.teamRouteDistanceMeters, 1)}, co przekłada się na ${formatDistanceKm(summary.personDistanceMeters, 1)} osobo-kilometrów.`,
    `Wiesiek, Marek i Zbyszek wystartowali wspólnie w ${comparison.sharedAllThreeCount} wydarzeniach.`,
  ];

  if (timeActivity.mostActiveMonth) {
    funFacts.push(
      `Najbardziej intensywny miesiąc w wybranym zakresie to ${timeActivity.mostActiveMonth.monthKey} (${timeActivity.mostActiveMonth.starts} startów, ${timeActivity.mostActiveMonth.distanceKm} km).`,
    );
  }
  if (geography.farthestTrip) {
    funFacts.push(
      `Najdalszy wyjazd z bazy: ${geography.farthestTrip.locality} (${geography.farthestTrip.distanceKmFromBase} km w linii prostej — ${geography.farthestTrip.eventName}).`,
    );
  }
  if (entries.length > 0) {
    const firstDate = entries[0].startDate;
    const daysSinceFirst = differenceInCalendarDays(new Date(), parseISO(firstDate));
    funFacts.push(
      `Od pierwszego zarejestrowanego startu w tym zestawie (${firstDate}) minęło ${Math.max(0, daysSinceFirst)} dni.`,
    );
  }

  return { milestones, funFacts };
}

export function computeFullStatistics(
  snapshot: AppSnapshot,
  filter: StatsFilter,
): FullStatsBundle {
  const todayIso = filter.referenceTodayIso ?? format(new Date(), "yyyy-MM-dd");
  const filteredEvents = filterEventsByCriteria(snapshot.events, filter, todayIso);
  const entries = collectNormalizedEntries(snapshot, filteredEvents, filter);

  const summary = computeSummaryKpis(entries, filter.scope);
  const timeActivity = computeTimeActivity(entries);
  const sporting = computeSportingResults(entries);
  const comparison = computeComparison(snapshot, filteredEvents, filter);
  const records = computeRecords(entries, snapshot.users, comparison);
  const geography = computeGeography(entries, snapshot);
  const { milestones, funFacts } = computeMilestonesAndFacts(
    entries,
    summary,
    comparison,
    geography,
    timeActivity,
  );

  return {
    summary,
    timeActivity,
    sporting,
    comparison,
    records,
    geography,
    milestones,
    funFacts,
  };
}
