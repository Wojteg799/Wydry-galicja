import type {
  AppSettings,
  AppSnapshot,
  Event,
  IndividualResult,
  Participation,
  ParticipationStatus,
  TeamResult,
  User,
  UUID,
} from "@/domain/types";
import type { z } from "zod";
import type {
  eventInputSchema,
  individualResultInputSchema,
  teamResultInputSchema,
} from "@/domain/schemas";

export type EventInput = z.infer<typeof eventInputSchema>;
export type IndividualResultInput = z.infer<typeof individualResultInputSchema>;
export type TeamResultInput = z.infer<typeof teamResultInputSchema>;

export interface DataRepository {
  loadSnapshot(): Promise<AppSnapshot>;
  saveEvent(input: EventInput, actorUserId: UUID, existingId?: UUID): Promise<Event>;
  duplicateEventAsNextEdition(eventId: UUID, actorUserId: UUID): Promise<Event>;
  softDeleteEvent(eventId: UUID, actorUserId: UUID): Promise<void>;
  restoreEvent(eventId: UUID, actorUserId: UUID): Promise<void>;
  setParticipation(
    eventId: UUID,
    userId: UUID,
    status: ParticipationStatus,
    actorUserId: UUID,
  ): Promise<Participation>;
  upsertIndividualResult(
    input: IndividualResultInput,
    actorUserId: UUID,
    existingId?: UUID,
  ): Promise<IndividualResult>;
  deleteIndividualResult(resultId: UUID, actorUserId: UUID): Promise<void>;
  upsertTeamResult(
    input: TeamResultInput,
    actorUserId: UUID,
    existingId?: UUID,
  ): Promise<TeamResult>;
  deleteTeamResult(resultId: UUID, actorUserId: UUID): Promise<void>;
  updateUserProfile(
    userId: UUID,
    patch: Partial<Pick<User, "firstName" | "nickname" | "color" | "gpsTrackColor" | "description" | "preferences">>,
  ): Promise<User>;
  updateSettings(patch: Partial<Pick<AppSettings, "teamName" | "baseLocality">>): Promise<AppSettings>;
  resetToDemoData(): Promise<AppSnapshot>;
  clearToEmptyData(): Promise<AppSnapshot>;
  exportSnapshot(): Promise<AppSnapshot>;
  importSnapshot(raw: unknown): Promise<AppSnapshot>;
}
