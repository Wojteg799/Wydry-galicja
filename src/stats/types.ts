import type { Discipline, EventFormat, FinishStatus, UUID } from "@/domain/types";

export type DistanceBucket = "all" | "short" | "medium" | "long" | "ultra";

export interface StatsFilter {
  scope: "athlete" | "team" | "compare";
  userId?: UUID;
  year: "all" | number;
  dateFrom?: string;
  dateTo?: string;
  discipline: "all" | Discipline;
  format: "all" | EventFormat;
  distanceBucket: DistanceBucket;
  voivodeship: "all" | string;
  seriesName: "all" | string;
  referenceTodayIso?: string;
}

export interface NormalizedParticipationEntry {
  key: string;
  eventId: UUID;
  eventName: string;
  edition?: string;
  startDate: string;
  seasonYear: number;
  discipline: Discipline;
  format: EventFormat;
  isTeamRecord: boolean;
  userId?: UUID; // dla wyników indywidualnych
  memberUserIds: UUID[]; // kto faktycznie biegł/maszerował (1 osoba dla ind., 1-3 dla druż.)
  status: FinishStatus;
  timeSeconds: number | null;
  distanceMeters: number | null;
  isActualDistance: boolean;
  elevationGainMeters: number | null;
  place: number | null;
  totalParticipants: number | null;
  classificationLabel: "OPEN" | "Drużynowa";
  relativeBeatenPct: number | null;
  pointsEarned: number | null;
  penaltyPoints: number | null;
  locality: string;
  voivodeship?: string;
  country: string;
  latitude?: number | null;
  longitude?: number | null;
  seriesName?: string;
}

export interface SummaryKpis {
  uniqueEventsCount: number;
  startsCount: number;
  teamStartsCount: number;
  finishedCount: number;
  notFinishedCount: number;
  completionRatePct: number | null;
  winsCount: number;
  secondPlacesCount: number;
  thirdPlacesCount: number;
  podiumCount: number;
  podiumRatePct: number | null;
  top5Count: number;
  top10Count: number;
  teamRouteDistanceMeters: number;
  personDistanceMeters: number;
  totalTimeSeconds: number;
  totalElevationMeters: number;
  avgDistanceMeters: number | null;
  medianDistanceMeters: number | null;
  avgSpeedKmh: number | null;
  avgPaceSecPerKm: number | null;
  avgPlace: number | null;
  bestPlace: number | null;
  medianPlace: number | null;
  totalPointsEarned: number | null;
  totalPenaltyPoints: number | null;
  observations: {
    distance: number;
    speedPace: number;
    elevation: number;
    time: number;
    place: number;
    points: number;
  };
}

export interface MonthlyPoint {
  monthKey: string; // YYYY-MM
  label: string;
  starts: number;
  distanceKm: number;
  cumulativeStarts: number;
  cumulativeDistanceKm: number;
}

export interface YearlyPoint {
  year: number;
  starts: number;
  distanceKm: number;
  elevationM: number;
  yoyDistanceDiffKm: number | null;
}

export interface WeekdayPoint {
  weekdayIndex: number; // 0=Pon .. 6=Nd
  label: string;
  starts: number;
}

export interface TimeActivityStats {
  monthly: MonthlyPoint[];
  yearly: YearlyPoint[];
  weekdays: WeekdayPoint[];
  heatmapDays: Array<{ date: string; count: number; distanceKm: number }>;
  mostActiveMonth: { monthKey: string; starts: number; distanceKm: number } | null;
  longestGapDays: { days: number; fromDate: string; toDate: string } | null;
}

export interface SportingResultsStats {
  placeHistory: Array<{
    eventId: UUID;
    eventName: string;
    date: string;
    place: number;
    total: number | null;
    beatenPct: number | null;
  }>;
  placeBuckets: Array<{ label: string; count: number }>;
  byDiscipline: Array<{
    discipline: string;
    starts: number;
    finished: number;
    podiums: number;
    distanceKm: number;
  }>;
  byDistanceBucket: Array<{
    bucket: string;
    starts: number;
    avgSpeedKmh: number | null;
    podiums: number;
  }>;
  avgBeatenPct: number | null;
  beatenObservations: number;
  distanceVsPace: Array<{
    eventName: string;
    distanceKm: number;
    paceMinPerKm: number;
  }>;
  elevationVsTime: Array<{
    eventName: string;
    elevationM: number;
    timeHours: number;
  }>;
}

export interface HeadToHeadPair {
  userAId: UUID;
  userAName: string;
  userBId: UUID;
  userBName: string;
  sharedEvents: number;
  comparableDuels: number;
  winsA: number;
  winsB: number;
  ties: number;
  avgTimeDiffSeconds: number | null; // ujemne = A szybszy średnio
}

export interface AthleteComparisonStats {
  perAthlete: Array<{
    userId: UUID;
    name: string;
    color: string;
    starts: number;
    finished: number;
    podiums: number;
    wins: number;
    distanceKm: number;
    elevationM: number;
    timeSeconds: number;
    avgSpeedKmh: number | null;
  }>;
  sharedAllThreeCount: number;
  headToHead: HeadToHeadPair[];
}

export interface RecordItem {
  id: string;
  label: string;
  valueLabel: string;
  eventId?: UUID;
  eventName?: string;
  date?: string;
  athleteName?: string;
  extra?: string;
}

export interface GeographyStats {
  uniqueLocalities: number;
  uniqueVoivodeships: number;
  uniqueCountries: number;
  byVoivodeship: Array<{ voivodeship: string; eventsCount: number }>;
  topLocalities: Array<{ locality: string; voivodeship?: string; eventsCount: number }>;
  byCountry: Array<{ country: string; eventsCount: number }>;
  farthestTrip: {
    eventId: UUID;
    eventName: string;
    locality: string;
    date: string;
    distanceKmFromBase: number;
  } | null;
}

export interface MilestoneItem {
  id: string;
  title: string;
  description: string;
  achieved: boolean;
  progressLabel: string;
  achievedDate?: string;
}

export interface FullStatsBundle {
  summary: SummaryKpis;
  timeActivity: TimeActivityStats;
  sporting: SportingResultsStats;
  comparison: AthleteComparisonStats;
  records: RecordItem[];
  geography: GeographyStats;
  milestones: MilestoneItem[];
  funFacts: string[];
}
