import { z } from "zod";
import { CURRENT_SCHEMA_VERSION } from "./types";

export const disciplineSchema = z.enum([
  "Marsz na orientację",
  "Bieg na orientację",
  "Bieg górski",
  "Bieg terenowy",
  "Rajd pieszy",
  "Inne",
]);

export const eventStatusSchema = z.enum([
  "planowane",
  "potwierdzone",
  "zakończone",
  "odwołane",
  "przełożone",
]);

export const eventFormatSchema = z.enum([
  "indywidualne",
  "drużynowe",
  "mieszane",
  "wieloetapowe",
]);

export const datePrecisionSchema = z.enum(["day", "month", "year"]);

export const participationStatusSchema = z.enum(["jade", "nie_jade", "nie_wiem"]);

export const finishStatusSchema = z.enum([
  "FIN",
  "DNF",
  "DNS",
  "DSQ",
  "UNKNOWN",
  "PENDING",
]);

export const eventInputSchema = z.object({
  name: z.string().trim().min(1, "Podaj nazwę zawodów."),
  edition: z.string().trim().optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Podaj poprawną datę (RRRR-MM-DD)."),
  endDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Podaj poprawną datę zakończenia.")
    .nullable()
    .optional(),
  startTime: z.string().trim().optional(),
  datePrecision: datePrecisionSchema.default("day"),
  discipline: disciplineSchema.default("Marsz na orientację"),
  format: eventFormatSchema.default("indywidualne"),
  status: eventStatusSchema.default("planowane"),
  organizer: z.string().trim().optional(),
  seriesName: z.string().trim().optional(),
  description: z.string().trim().optional(),
  locality: z.string().trim().default(""),
  voivodeship: z.string().trim().optional(),
  country: z.string().trim().default("Polska"),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  nominalDistanceMeters: z.number().nonnegative().nullable().optional(),
  elevationGainMeters: z.number().nonnegative().nullable().optional(),
  checkpointsCount: z.number().int().nonnegative().nullable().optional(),
  timeLimitSeconds: z.number().int().nonnegative().nullable().optional(),
  participantsTotal: z.number().int().positive().nullable().optional(),
  teamsTotal: z.number().int().positive().nullable().optional(),
  websiteUrl: z.string().trim().optional(),
  resultsUrl: z.string().trim().optional(),
  rulesUrl: z.string().trim().optional(),
  notes: z.string().trim().optional(),
  rating: z.number().int().min(1).max(5).nullable().optional(),
  departureTime: z.string().trim().optional(),
  meetingPlace: z.string().trim().optional(),
  driverUserId: z.string().nullable().optional(),
  transportNotes: z.string().trim().optional(),
  entryFeePln: z.number().nonnegative().nullable().optional(),
});

export const individualResultInputSchema = z.object({
  eventId: z.string().min(1),
  userId: z.string().min(1),
  categoryId: z.string().trim().nullable().optional(),
  bibNumber: z.string().trim().optional(),
  status: finishStatusSchema,
  officialTimeSeconds: z.number().int().nonnegative().nullable().optional(),
  netTimeSeconds: z.number().int().nonnegative().nullable().optional(),
  grossTimeSeconds: z.number().int().nonnegative().nullable().optional(),
  actualDistanceMeters: z.number().nonnegative().nullable().optional(),
  elevationGainMeters: z.number().nonnegative().nullable().optional(),
  placeOpen: z.number().int().positive().nullable().optional(),
  totalClassifiedOpen: z.number().int().positive().nullable().optional(),
  placeCategory: z.number().int().positive().nullable().optional(),
  totalInCategory: z.number().int().positive().nullable().optional(),
  pointsEarned: z.number().nullable().optional(),
  penaltyPoints: z.number().nonnegative().nullable().optional(),
  checkpointsFound: z.number().int().nonnegative().nullable().optional(),
  checkpointsMissed: z.number().int().nonnegative().nullable().optional(),
  overTimeLimit: z.boolean().optional(),
  avgHeartRate: z.number().int().min(30).max(240).nullable().optional(),
  maxHeartRate: z.number().int().min(30).max(240).nullable().optional(),
  notes: z.string().trim().optional(),
});

export const teamResultInputSchema = z.object({
  eventId: z.string().min(1),
  categoryId: z.string().trim().nullable().optional(),
  memberUserIds: z.array(z.string().min(1)).min(1, "Wybierz co najmniej jednego zawodnika ze składu."),
  teamName: z.string().trim().optional(),
  status: finishStatusSchema,
  officialTimeSeconds: z.number().int().nonnegative().nullable().optional(),
  actualDistanceMeters: z.number().nonnegative().nullable().optional(),
  elevationGainMeters: z.number().nonnegative().nullable().optional(),
  placeTeam: z.number().int().positive().nullable().optional(),
  totalTeams: z.number().int().positive().nullable().optional(),
  pointsEarned: z.number().nullable().optional(),
  penaltyPoints: z.number().nonnegative().nullable().optional(),
  checkpointsFound: z.number().int().nonnegative().nullable().optional(),
  checkpointsMissed: z.number().int().nonnegative().nullable().optional(),
  overTimeLimit: z.boolean().optional(),
  notes: z.string().trim().optional(),
});

export const appSnapshotSchema = z.object({
  schemaVersion: z.number().int().positive().default(CURRENT_SCHEMA_VERSION),
  exportedAt: z.string(),
  isDemoData: z.boolean().default(false),
  users: z.array(z.any()),
  events: z.array(z.any()),
  participations: z.array(z.any()),
  individualResults: z.array(z.any()),
  teamResults: z.array(z.any()),
  gpsActivities: z.array(z.any()).default([]),
  settings: z.any(),
});
