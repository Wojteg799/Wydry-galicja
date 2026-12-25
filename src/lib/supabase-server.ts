import { TEAM_USERS } from "@/domain/demo-seed";
import type { CompactGpsTrackPayload } from "@/gps/compact";
import {
  CURRENT_SCHEMA_VERSION,
  type AppSettings,
  type AppSnapshot,
  type Event,
  type GPSActivity,
  type IndividualResult,
  type Participation,
  type TeamResult,
  type User,
} from "@/domain/types";

export class ConflictError extends Error {
  constructor(message = "Rekord został w międzyczasie zmieniony przez innego zawodnika.") {
    super(message);
    this.name = "ConflictError";
  }
}

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.SUPABASE_URL?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim(),
  );
}

function getConfig(): { url: string; key: string } {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) {
    throw new Error("Brak konfiguracji SUPABASE_URL lub SUPABASE_SERVICE_ROLE_KEY na serwerze.");
  }
  return { url, key };
}

export async function supabaseRest<T>(
  pathWithQuery: string,
  init: RequestInit & { prefer?: string } = {},
): Promise<T> {
  const { url, key } = getConfig();
  const headers = new Headers(init.headers);
  headers.set("apikey", key);
  // Nowe klucze Supabase (sb_secret_...) przekazuje się wyłącznie w nagłówku apikey;
  // starsze klucze JWT (eyJ...) wymagają również Authorization: Bearer.
  if (!key.startsWith("sb_secret_") && !key.startsWith("sb_publishable_")) {
    headers.set("Authorization", `Bearer ${key}`);
  }
  headers.set("Content-Type", "application/json");
  if (init.prefer) {
    headers.set("Prefer", init.prefer);
  }

  const res = await fetch(`${url}/rest/v1/${pathWithQuery}`, {
    ...init,
    headers,
    cache: "no-store",
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Supabase REST (${res.status}): ${text}`);
  }

  if (res.status === 204) {
    return undefined as T;
  }
  const text = await res.text();
  if (!text.trim()) {
    return undefined as T;
  }
  return JSON.parse(text) as T;
}

// --- Mapowanie wierszy SQL <-> Domain ---

export interface DbUserRow {
  id: string;
  first_name: string;
  nickname: string;
  color: string;
  gps_track_color: string;
  description: string | null;
  joined_date: string | null;
  avatar_url: string | null;
  preferences: User["preferences"];
  created_at: string;
  updated_at: string;
  created_by: string;
  updated_by: string;
  version: number;
  deleted_at: string | null;
}

export interface DbEventRow {
  id: string;
  name: string;
  edition: string | null;
  start_date: string;
  end_date: string | null;
  start_time: string | null;
  date_precision: Event["datePrecision"];
  season_year: number;
  discipline: Event["discipline"];
  format: Event["format"];
  status: Event["status"];
  organizer: string | null;
  series_id: string | null;
  series_name: string | null;
  description: string | null;
  location: Event["location"];
  categories: Event["categories"];
  stages: Event["stages"];
  nominal_distance_meters: number | null;
  elevation_gain_meters: number | null;
  checkpoints_count: number | null;
  time_limit_seconds: number | null;
  participants_total: number | null;
  teams_total: number | null;
  weather: string | null;
  temperature_c: number | null;
  terrain_type: string | null;
  website_url: string | null;
  results_url: string | null;
  rules_url: string | null;
  notes: string | null;
  rating: number | null;
  logistics: Event["logistics"] | null;
  created_at: string;
  updated_at: string;
  created_by: string;
  updated_by: string;
  version: number;
  deleted_at: string | null;
}

export interface DbParticipationRow {
  id: string;
  event_id: string;
  user_id: string;
  status: Participation["status"];
  category_id: string | null;
  note: string | null;
  created_at: string;
  updated_at: string;
  created_by: string;
  updated_by: string;
  version: number;
  deleted_at: string | null;
}

export interface DbIndividualResultRow {
  id: string;
  event_id: string;
  user_id: string;
  category_id: string | null;
  stage_id: string | null;
  bib_number: string | null;
  status: IndividualResult["status"];
  gross_time_seconds: number | null;
  net_time_seconds: number | null;
  official_time_seconds: number | null;
  actual_distance_meters: number | null;
  place_open: number | null;
  total_classified_open: number | null;
  place_category: number | null;
  total_in_category: number | null;
  points_earned: number | null;
  penalty_points: number | null;
  checkpoints_found: number | null;
  checkpoints_missed: number | null;
  over_time_limit: boolean | null;
  elevation_gain_meters: number | null;
  avg_heart_rate: number | null;
  max_heart_rate: number | null;
  notes: string | null;
  gps_activity_id: string | null;
  created_at: string;
  updated_at: string;
  created_by: string;
  updated_by: string;
  version: number;
  deleted_at: string | null;
}

export interface DbTeamResultRow {
  id: string;
  event_id: string;
  category_id: string | null;
  stage_id: string | null;
  member_user_ids: string[];
  team_name: string | null;
  status: TeamResult["status"];
  official_time_seconds: number | null;
  actual_distance_meters: number | null;
  elevation_gain_meters: number | null;
  place_team: number | null;
  total_teams: number | null;
  points_earned: number | null;
  penalty_points: number | null;
  checkpoints_found: number | null;
  checkpoints_missed: number | null;
  over_time_limit: boolean | null;
  notes: string | null;
  gps_activity_id: string | null;
  created_at: string;
  updated_at: string;
  created_by: string;
  updated_by: string;
  version: number;
  deleted_at: string | null;
}

export interface DbSettingsRow {
  id: "global";
  team_name: string;
  base_locality: string;
  base_latitude: number | null;
  base_longitude: number | null;
  schema_version: number;
  updated_at: string;
}

export function mapUserFromDb(r: DbUserRow): User {
  return {
    id: r.id,
    firstName: r.first_name,
    nickname: r.nickname,
    color: r.color,
    gpsTrackColor: r.gps_track_color,
    description: r.description ?? undefined,
    joinedDate: r.joined_date ?? undefined,
    avatarUrl: r.avatar_url ?? undefined,
    preferences: r.preferences,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    createdBy: r.created_by,
    updatedBy: r.updated_by,
    version: r.version,
    deletedAt: r.deleted_at,
  };
}

export function mapEventFromDb(r: DbEventRow): Event {
  return {
    id: r.id,
    name: r.name,
    edition: r.edition ?? undefined,
    startDate: r.start_date,
    endDate: r.end_date,
    startTime: r.start_time ?? undefined,
    datePrecision: r.date_precision,
    seasonYear: r.season_year,
    discipline: r.discipline,
    format: r.format,
    status: r.status,
    organizer: r.organizer ?? undefined,
    seriesId: r.series_id,
    seriesName: r.series_name ?? undefined,
    description: r.description ?? undefined,
    location: r.location,
    categories: r.categories ?? [],
    stages: r.stages ?? [],
    nominalDistanceMeters: r.nominal_distance_meters,
    elevationGainMeters: r.elevation_gain_meters,
    checkpointsCount: r.checkpoints_count,
    timeLimitSeconds: r.time_limit_seconds,
    participantsTotal: r.participants_total,
    teamsTotal: r.teams_total,
    weather: r.weather ?? undefined,
    temperatureC: r.temperature_c,
    terrainType: r.terrain_type ?? undefined,
    websiteUrl: r.website_url ?? undefined,
    resultsUrl: r.results_url ?? undefined,
    rulesUrl: r.rules_url ?? undefined,
    notes: r.notes ?? undefined,
    rating: r.rating,
    logistics: r.logistics ?? undefined,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    createdBy: r.created_by,
    updatedBy: r.updated_by,
    version: r.version,
    deletedAt: r.deleted_at,
  };
}

export function mapEventToDb(e: Event): DbEventRow {
  return {
    id: e.id,
    name: e.name,
    edition: e.edition ?? null,
    start_date: e.startDate,
    end_date: e.endDate ?? null,
    start_time: e.startTime ?? null,
    date_precision: e.datePrecision,
    season_year: e.seasonYear,
    discipline: e.discipline,
    format: e.format,
    status: e.status,
    organizer: e.organizer ?? null,
    series_id: e.seriesId ?? null,
    series_name: e.seriesName ?? null,
    description: e.description ?? null,
    location: e.location,
    categories: e.categories,
    stages: e.stages,
    nominal_distance_meters: e.nominalDistanceMeters ?? null,
    elevation_gain_meters:
      e.elevationGainMeters !== null && e.elevationGainMeters !== undefined
        ? Math.round(e.elevationGainMeters)
        : null,
    checkpoints_count: e.checkpointsCount ?? null,
    time_limit_seconds: e.timeLimitSeconds ?? null,
    participants_total: e.participantsTotal ?? null,
    teams_total: e.teamsTotal ?? null,
    weather: e.weather ?? null,
    temperature_c: e.temperatureC ?? null,
    terrain_type: e.terrainType ?? null,
    website_url: e.websiteUrl ?? null,
    results_url: e.resultsUrl ?? null,
    rules_url: e.rulesUrl ?? null,
    notes: e.notes ?? null,
    rating: e.rating ?? null,
    logistics: e.logistics ?? null,
    created_at: e.createdAt,
    updated_at: e.updatedAt,
    created_by: e.createdBy,
    updated_by: e.updatedBy,
    version: e.version,
    deleted_at: e.deletedAt,
  };
}

export function mapParticipationFromDb(r: DbParticipationRow): Participation {
  return {
    id: r.id,
    eventId: r.event_id,
    userId: r.user_id,
    status: r.status,
    categoryId: r.category_id,
    note: r.note ?? undefined,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    createdBy: r.created_by,
    updatedBy: r.updated_by,
    version: r.version,
    deletedAt: r.deleted_at,
  };
}

export function mapParticipationToDb(p: Participation): DbParticipationRow {
  return {
    id: p.id,
    event_id: p.eventId,
    user_id: p.userId,
    status: p.status,
    category_id: p.categoryId ?? null,
    note: p.note ?? null,
    created_at: p.createdAt,
    updated_at: p.updatedAt,
    created_by: p.createdBy,
    updated_by: p.updatedBy,
    version: p.version,
    deleted_at: p.deletedAt,
  };
}

export function mapIndividualResultFromDb(r: DbIndividualResultRow): IndividualResult {
  return {
    id: r.id,
    eventId: r.event_id,
    userId: r.user_id,
    categoryId: r.category_id,
    stageId: r.stage_id,
    bibNumber: r.bib_number ?? undefined,
    status: r.status,
    grossTimeSeconds: r.gross_time_seconds,
    netTimeSeconds: r.net_time_seconds,
    officialTimeSeconds: r.official_time_seconds,
    actualDistanceMeters: r.actual_distance_meters,
    placeOpen: r.place_open,
    totalClassifiedOpen: r.total_classified_open,
    placeCategory: r.place_category,
    totalInCategory: r.total_in_category,
    pointsEarned: r.points_earned,
    penaltyPoints: r.penalty_points,
    checkpointsFound: r.checkpoints_found,
    checkpointsMissed: r.checkpoints_missed,
    overTimeLimit: r.over_time_limit ?? undefined,
    elevationGainMeters: r.elevation_gain_meters,
    avgHeartRate: r.avg_heart_rate,
    maxHeartRate: r.max_heart_rate,
    notes: r.notes ?? undefined,
    gpsActivityId: r.gps_activity_id,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    createdBy: r.created_by,
    updatedBy: r.updated_by,
    version: r.version,
    deletedAt: r.deleted_at,
  };
}

export function mapIndividualResultToDb(r: IndividualResult): DbIndividualResultRow {
  return {
    id: r.id,
    event_id: r.eventId,
    user_id: r.userId,
    category_id: r.categoryId ?? null,
    stage_id: r.stageId ?? null,
    bib_number: r.bibNumber ?? null,
    status: r.status,
    gross_time_seconds: r.grossTimeSeconds ?? null,
    net_time_seconds: r.netTimeSeconds ?? null,
    official_time_seconds: r.officialTimeSeconds ?? null,
    actual_distance_meters: r.actualDistanceMeters ?? null,
    place_open: r.placeOpen ?? null,
    total_classified_open: r.totalClassifiedOpen ?? null,
    place_category: r.placeCategory ?? null,
    total_in_category: r.totalInCategory ?? null,
    points_earned: r.pointsEarned ?? null,
    penalty_points: r.penaltyPoints ?? null,
    checkpoints_found: r.checkpointsFound ?? null,
    checkpoints_missed: r.checkpointsMissed ?? null,
    over_time_limit: r.overTimeLimit ?? null,
    elevation_gain_meters:
      r.elevationGainMeters !== null && r.elevationGainMeters !== undefined
        ? Math.round(r.elevationGainMeters)
        : null,
    avg_heart_rate: r.avgHeartRate ?? null,
    max_heart_rate: r.maxHeartRate ?? null,
    notes: r.notes ?? null,
    gps_activity_id: r.gpsActivityId ?? null,
    created_at: r.createdAt,
    updated_at: r.updatedAt,
    created_by: r.createdBy,
    updated_by: r.updatedBy,
    version: r.version,
    deleted_at: r.deletedAt,
  };
}

export function mapTeamResultFromDb(r: DbTeamResultRow): TeamResult {
  return {
    id: r.id,
    eventId: r.event_id,
    categoryId: r.category_id,
    stageId: r.stage_id,
    memberUserIds: r.member_user_ids ?? [],
    teamName: r.team_name ?? undefined,
    status: r.status,
    officialTimeSeconds: r.official_time_seconds,
    actualDistanceMeters: r.actual_distance_meters,
    elevationGainMeters: r.elevation_gain_meters,
    placeTeam: r.place_team,
    totalTeams: r.total_teams,
    pointsEarned: r.points_earned,
    penaltyPoints: r.penalty_points,
    checkpointsFound: r.checkpoints_found,
    checkpointsMissed: r.checkpoints_missed,
    overTimeLimit: r.over_time_limit ?? undefined,
    notes: r.notes ?? undefined,
    gpsActivityId: r.gps_activity_id,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    createdBy: r.created_by,
    updatedBy: r.updated_by,
    version: r.version,
    deletedAt: r.deleted_at,
  };
}

export function mapTeamResultToDb(r: TeamResult): DbTeamResultRow {
  return {
    id: r.id,
    event_id: r.eventId,
    category_id: r.categoryId ?? null,
    stage_id: r.stageId ?? null,
    member_user_ids: r.memberUserIds,
    team_name: r.teamName ?? null,
    status: r.status,
    official_time_seconds: r.officialTimeSeconds ?? null,
    actual_distance_meters: r.actualDistanceMeters ?? null,
    elevation_gain_meters:
      r.elevationGainMeters !== null && r.elevationGainMeters !== undefined
        ? Math.round(r.elevationGainMeters)
        : null,
    place_team: r.placeTeam ?? null,
    total_teams: r.totalTeams ?? null,
    points_earned: r.pointsEarned ?? null,
    penalty_points: r.penaltyPoints ?? null,
    checkpoints_found: r.checkpointsFound ?? null,
    checkpoints_missed: r.checkpointsMissed ?? null,
    over_time_limit: r.overTimeLimit ?? null,
    notes: r.notes ?? null,
    gps_activity_id: r.gpsActivityId ?? null,
    created_at: r.createdAt,
    updated_at: r.updatedAt,
    created_by: r.createdBy,
    updated_by: r.updatedBy,
    version: r.version,
    deleted_at: r.deletedAt,
  };
}

export async function fetchSupabaseSnapshot(): Promise<AppSnapshot> {
  const [usersRows, eventsRows, partsRows, indRows, teamRows, settingsRows] = await Promise.all([
    supabaseRest<DbUserRow[]>("wydry_users?select=*&deleted_at=is.null&order=id.asc"),
    supabaseRest<DbEventRow[]>("wydry_events?select=*&order=start_date.desc"),
    supabaseRest<DbParticipationRow[]>("wydry_participations?select=*"),
    supabaseRest<DbIndividualResultRow[]>("wydry_individual_results?select=*"),
    supabaseRest<DbTeamResultRow[]>("wydry_team_results?select=*"),
    supabaseRest<DbSettingsRow[]>("wydry_settings?select=*&id=eq.global"),
  ]);

  const users = usersRows.length > 0 ? usersRows.map(mapUserFromDb) : TEAM_USERS;
  const sRow = settingsRows[0];
  const settings: AppSettings = sRow
    ? {
        id: "global",
        teamName: sRow.team_name,
        baseLocality: sRow.base_locality,
        baseLatitude: sRow.base_latitude,
        baseLongitude: sRow.base_longitude,
        schemaVersion: sRow.schema_version,
        updatedAt: sRow.updated_at,
      }
    : {
        id: "global",
        teamName: "Wydry Galicja",
        baseLocality: "Krosno",
        baseLatitude: 49.6887,
        baseLongitude: 21.7706,
        schemaVersion: CURRENT_SCHEMA_VERSION,
        updatedAt: new Date().toISOString(),
      };

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    isDemoData: false,
    users,
    events: eventsRows.map(mapEventFromDb),
    participations: partsRows.map(mapParticipationFromDb),
    individualResults: indRows.map(mapIndividualResultFromDb),
    teamResults: teamRows.map(mapTeamResultFromDb),
    gpsActivities: [],
    settings,
  };
}

export interface DbGpsActivityRow {
  id: string;
  event_id: string;
  user_id: string;
  file_name: string;
  format: GPSActivity["format"];
  shared_with_team: boolean;
  distance_meters: number | null;
  total_time_seconds: number | null;
  moving_time_seconds: number | null;
  elevation_gain_meters: number | null;
  elevation_loss_meters: number | null;
  avg_heart_rate: number | null;
  max_heart_rate: number | null;
  compact_payload: CompactGpsTrackPayload;
  created_at: string;
  updated_at: string;
  created_by: string;
  updated_by: string;
  version: number;
  deleted_at: string | null;
}

export function mapGpsMetaFromDb(r: DbGpsActivityRow): GPSActivity {
  return {
    id: r.id,
    eventId: r.event_id,
    userId: r.user_id,
    fileName: r.file_name,
    format: r.format,
    distanceMeters: r.distance_meters,
    totalTimeSeconds: r.total_time_seconds,
    movingTimeSeconds: r.moving_time_seconds,
    elevationGainMeters: r.elevation_gain_meters,
    elevationLossMeters: r.elevation_loss_meters,
    avgHeartRate: r.avg_heart_rate,
    maxHeartRate: r.max_heart_rate,
    sharedWithTeam: r.shared_with_team,
    checkpoints: r.compact_payload?.checkpoints ?? [],
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    createdBy: r.created_by,
    updatedBy: r.updated_by,
    version: r.version,
    deletedAt: r.deleted_at,
  };
}
