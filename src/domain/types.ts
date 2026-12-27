export const CURRENT_SCHEMA_VERSION = 1 as const;

export type UUID = string;

export interface BaseEntity {
  id: UUID;
  createdAt: string; // ISO 8601
  updatedAt: string; // ISO 8601
  createdBy: UUID;
  updatedBy: UUID;
  version: number;
  deletedAt: string | null;
}

export const ALL_DISCIPLINES = [
  "Marsz na orientację",
  "Bieg na orientację",
  "Bieg górski",
  "Bieg terenowy",
  "Bieg uliczny",
  "Rajd pieszy",
  "Nordic Walking",
  "Kajakiem na orientację",
  "Rowerem na orientację",
  "Rowerem elektrycznym na orientację",
  "Kolarstwo górskie",
  "Narciarski bieg na orientację",
  "Inne",
] as const;

export type Discipline = (typeof ALL_DISCIPLINES)[number];

export type EventStatus = "planowane" | "potwierdzone" | "zakończone" | "odwołane" | "przełożone";
export type EventFormat = "indywidualne" | "drużynowe" | "mieszane" | "wieloetapowe";
export type DatePrecision = "day" | "month" | "year";

export type ParticipationStatus = "jade" | "nie_jade" | "nie_wiem";
export type FinishStatus = "FIN" | "DNF" | "DNS" | "DSQ" | "UNKNOWN" | "PENDING";
export type ClassificationType = "OPEN" | "AGE_CATEGORY" | "TEAM";

export interface UserPreferences {
  theme: "light" | "dark" | "system";
  accentColor: string;
  defaultCalendarView: "month" | "week" | "list" | "year";
  defaultStatsScope: "mine" | "team";
  defaultStatsPeriod: "current_year" | "all";
  units: "metric";
}

export interface User extends BaseEntity {
  firstName: string;
  nickname: string;
  color: string;
  gpsTrackColor: string;
  description?: string;
  joinedDate?: string;
  avatarUrl?: string;
  preferences: UserPreferences;
}

export interface Location extends BaseEntity {
  locality: string;
  commune?: string; // gmina
  county?: string; // powiat
  voivodeship?: string;
  country: string;
  address?: string;
  latitude?: number | null;
  longitude?: number | null;
  startPlace?: string;
  finishPlace?: string;
}

export interface EventSeries extends BaseEntity {
  name: string;
  organizer?: string;
  websiteUrl?: string;
  description?: string;
}

export interface EventCategory {
  id: UUID;
  name: string;
  nominalDistanceMeters?: number | null;
  elevationGainMeters?: number | null;
  checkpointsCount?: number | null;
  timeLimitSeconds?: number | null;
  difficulty?: string;
  classificationType: ClassificationType;
}

export interface EventStage {
  id: UUID;
  name: string;
  orderIndex: number;
  date?: string;
  nominalDistanceMeters?: number | null;
  elevationGainMeters?: number | null;
}

export interface EventLogistics {
  departureTime?: string;
  meetingPlace?: string;
  driverUserId?: UUID | null;
  transportNotes?: string;
  entryFeePln?: number | null;
  registrationDeadline?: string;
  reminderDate?: string;
  registrationUrl?: string;
  rulesUrl?: string;
}

export interface Event extends BaseEntity {
  name: string;
  edition?: string;
  startDate: string; // YYYY-MM-DD (przy precyzji "year" np. YYYY-01-01, "month" YYYY-MM-01)
  endDate?: string | null;
  startTime?: string;
  datePrecision: DatePrecision;
  seasonYear: number;
  discipline: Discipline;
  format: EventFormat;
  status: EventStatus;
  organizer?: string;
  seriesId?: UUID | null;
  seriesName?: string;
  description?: string;
  location: Omit<Location, keyof BaseEntity> & { id?: UUID };
  categories: EventCategory[];
  stages: EventStage[];
  // Domyślne parametry sportowe dla szybkiego wprowadzania
  nominalDistanceMeters?: number | null;
  elevationGainMeters?: number | null;
  checkpointsCount?: number | null;
  timeLimitSeconds?: number | null;
  participantsTotal?: number | null;
  teamsTotal?: number | null;
  weather?: string;
  temperatureC?: number | null;
  terrainType?: string;
  websiteUrl?: string;
  resultsUrl?: string;
  rulesUrl?: string;
  notes?: string;
  rating?: number | null; // 1-5
  logistics?: EventLogistics;
}

export interface Participation extends BaseEntity {
  eventId: UUID;
  userId: UUID;
  status: ParticipationStatus;
  categoryId?: UUID | null;
  note?: string;
}

export interface IndividualResult extends BaseEntity {
  eventId: UUID;
  userId: UUID;
  categoryId?: UUID | null;
  stageId?: UUID | null;
  bibNumber?: string;
  status: FinishStatus;
  grossTimeSeconds?: number | null;
  netTimeSeconds?: number | null;
  officialTimeSeconds?: number | null;
  actualDistanceMeters?: number | null;
  placeOpen?: number | null;
  totalClassifiedOpen?: number | null;
  placeCategory?: number | null;
  totalInCategory?: number | null;
  pointsEarned?: number | null;
  penaltyPoints?: number | null;
  checkpointsFound?: number | null;
  checkpointsMissed?: number | null;
  overTimeLimit?: boolean;
  elevationGainMeters?: number | null;
  avgHeartRate?: number | null;
  maxHeartRate?: number | null;
  notes?: string;
  gpsActivityId?: UUID | null;
}

export interface TeamResult extends BaseEntity {
  eventId: UUID;
  categoryId?: UUID | null;
  stageId?: UUID | null;
  memberUserIds: UUID[];
  teamName?: string;
  status: FinishStatus;
  officialTimeSeconds?: number | null;
  actualDistanceMeters?: number | null;
  elevationGainMeters?: number | null;
  placeTeam?: number | null;
  totalTeams?: number | null;
  pointsEarned?: number | null;
  penaltyPoints?: number | null;
  checkpointsFound?: number | null;
  checkpointsMissed?: number | null;
  overTimeLimit?: boolean;
  notes?: string;
  gpsActivityId?: UUID | null;
}

export interface GPSPoint {
  lat: number;
  lon: number;
  ele?: number | null;
  time?: string | null;
  hr?: number | null;
}

export interface Checkpoint {
  id: UUID;
  name: string;
  lat?: number | null;
  lon?: number | null;
  passedAt?: string | null;
}

export interface GPSActivity extends BaseEntity {
  eventId: UUID;
  userId: UUID;
  fileName: string;
  format: "GPX" | "FIT" | "TCX";
  distanceMeters?: number | null;
  totalTimeSeconds?: number | null;
  movingTimeSeconds?: number | null;
  elevationGainMeters?: number | null;
  elevationLossMeters?: number | null;
  avgHeartRate?: number | null;
  maxHeartRate?: number | null;
  sharedWithTeam: boolean;
  points?: GPSPoint[]; // Nie wysyłane do lekkiego syncu JSON
  checkpoints?: Checkpoint[];
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  achievedAt?: string;
  userId?: UUID;
}

export interface AppSettings {
  id: "global";
  teamName: string;
  baseLocality: string;
  baseLatitude?: number | null;
  baseLongitude?: number | null;
  schemaVersion: number;
  updatedAt: string;
}

export interface AppSnapshot {
  schemaVersion: number;
  exportedAt: string;
  isDemoData: boolean;
  users: User[];
  events: Event[];
  participations: Participation[];
  individualResults: IndividualResult[];
  teamResults: TeamResult[];
  gpsActivities: GPSActivity[];
  settings: AppSettings;
}
