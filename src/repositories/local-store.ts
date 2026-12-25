import Dexie, { type Table } from "dexie";
import { buildDemoSnapshot, TEAM_USERS } from "@/domain/demo-seed";
import {
  appSnapshotSchema,
  eventInputSchema,
  individualResultInputSchema,
  teamResultInputSchema,
} from "@/domain/schemas";
import {
  CURRENT_SCHEMA_VERSION,
  type AppSettings,
  type AppSnapshot,
  type Event,
  type IndividualResult,
  type Participation,
  type ParticipationStatus,
  type TeamResult,
  type User,
  type UUID,
} from "@/domain/types";
import type {
  DataRepository,
  EventInput,
  IndividualResultInput,
  TeamResultInput,
} from "./interfaces";

function createUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

class WydryDexieDb extends Dexie {
  snapshots!: Table<{ key: string; data: AppSnapshot }, string>;

  constructor() {
    super("WydryGalicjaDB");
    this.version(1).stores({
      snapshots: "key",
    });
  }
}

const SNAPSHOT_KEY = "primary";

export interface SnapshotStorageBackend {
  read(): Promise<AppSnapshot | null>;
  write(snapshot: AppSnapshot): Promise<void>;
}

export class IndexedDbSnapshotBackend implements SnapshotStorageBackend {
  private db: WydryDexieDb | null = null;

  private getDb(): WydryDexieDb {
    if (!this.db) {
      this.db = new WydryDexieDb();
    }
    return this.db;
  }

  async read(): Promise<AppSnapshot | null> {
    const row = await this.getDb().snapshots.get(SNAPSHOT_KEY);
    return row?.data ?? null;
  }

  async write(snapshot: AppSnapshot): Promise<void> {
    await this.getDb().snapshots.put({ key: SNAPSHOT_KEY, data: snapshot });
  }
}

export class MemorySnapshotBackend implements SnapshotStorageBackend {
  private data: AppSnapshot | null = null;

  constructor(initial?: AppSnapshot | null) {
    this.data = initial ?? null;
  }

  async read(): Promise<AppSnapshot | null> {
    return this.data ? structuredClone(this.data) : null;
  }

  async write(snapshot: AppSnapshot): Promise<void> {
    this.data = structuredClone(snapshot);
  }
}

export class LocalSnapshotRepository implements DataRepository {
  private backend: SnapshotStorageBackend;

  constructor(backend?: SnapshotStorageBackend) {
    this.backend =
      backend ??
      (typeof indexedDB !== "undefined"
        ? new IndexedDbSnapshotBackend()
        : new MemorySnapshotBackend());
  }

  async loadSnapshot(): Promise<AppSnapshot> {
    const existing = await this.backend.read();
    if (existing) return existing;
    const seeded = buildDemoSnapshot();
    await this.backend.write(seeded);
    return seeded;
  }

  private async persist(snapshot: AppSnapshot): Promise<AppSnapshot> {
    const updated: AppSnapshot = {
      ...snapshot,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
    };
    await this.backend.write(updated);
    return updated;
  }

  async saveEvent(input: EventInput, actorUserId: UUID, existingId?: UUID): Promise<Event> {
    const parsed = eventInputSchema.parse(input);
    const snapshot = await this.loadSnapshot();
    const now = new Date().toISOString();
    const seasonYear = Number.parseInt(parsed.startDate.slice(0, 4), 10) || new Date().getFullYear();

    if (existingId) {
      const idx = snapshot.events.findIndex((e) => e.id === existingId);
      if (idx === -1) {
        throw new Error("Nie znaleziono wydarzenia do edycji.");
      }
      const prev = snapshot.events[idx];
      const next: Event = {
        ...prev,
        name: parsed.name,
        edition: parsed.edition || undefined,
        startDate: parsed.startDate,
        endDate: parsed.endDate ?? null,
        startTime: parsed.startTime || undefined,
        datePrecision: parsed.datePrecision,
        seasonYear,
        discipline: parsed.discipline,
        format: parsed.format,
        status: parsed.status,
        organizer: parsed.organizer || undefined,
        seriesName: parsed.seriesName || undefined,
        description: parsed.description || undefined,
        location: {
          ...prev.location,
          locality: parsed.locality,
          voivodeship: parsed.voivodeship || undefined,
          country: parsed.country || "Polska",
          latitude:
            parsed.latitude !== undefined ? parsed.latitude : prev.location.latitude,
          longitude:
            parsed.longitude !== undefined ? parsed.longitude : prev.location.longitude,
        },
        nominalDistanceMeters: parsed.nominalDistanceMeters ?? null,
        elevationGainMeters: parsed.elevationGainMeters ?? null,
        checkpointsCount: parsed.checkpointsCount ?? null,
        timeLimitSeconds: parsed.timeLimitSeconds ?? null,
        participantsTotal: parsed.participantsTotal ?? null,
        teamsTotal: parsed.teamsTotal ?? null,
        websiteUrl: parsed.websiteUrl || undefined,
        resultsUrl: parsed.resultsUrl || undefined,
        rulesUrl: parsed.rulesUrl || undefined,
        notes: parsed.notes || undefined,
        rating: parsed.rating ?? null,
        logistics: {
          ...prev.logistics,
          departureTime: parsed.departureTime || undefined,
          meetingPlace: parsed.meetingPlace || undefined,
          driverUserId: parsed.driverUserId ?? null,
          transportNotes: parsed.transportNotes || undefined,
          entryFeePln: parsed.entryFeePln ?? null,
        },
        updatedAt: now,
        updatedBy: actorUserId,
        version: prev.version + 1,
      };
      snapshot.events[idx] = next;
      await this.persist({ ...snapshot, isDemoData: false });
      return next;
    }

    const created: Event = {
      id: createUuid(),
      name: parsed.name,
      edition: parsed.edition || undefined,
      startDate: parsed.startDate,
      endDate: parsed.endDate ?? null,
      startTime: parsed.startTime || undefined,
      datePrecision: parsed.datePrecision,
      seasonYear,
      discipline: parsed.discipline,
      format: parsed.format,
      status: parsed.status,
      organizer: parsed.organizer || undefined,
      seriesName: parsed.seriesName || undefined,
      description: parsed.description || undefined,
      location: {
        locality: parsed.locality,
        voivodeship: parsed.voivodeship || undefined,
        country: parsed.country || "Polska",
        latitude: parsed.latitude ?? null,
        longitude: parsed.longitude ?? null,
      },
      categories: [],
      stages: [],
      nominalDistanceMeters: parsed.nominalDistanceMeters ?? null,
      elevationGainMeters: parsed.elevationGainMeters ?? null,
      checkpointsCount: parsed.checkpointsCount ?? null,
      timeLimitSeconds: parsed.timeLimitSeconds ?? null,
      participantsTotal: parsed.participantsTotal ?? null,
      teamsTotal: parsed.teamsTotal ?? null,
      websiteUrl: parsed.websiteUrl || undefined,
      resultsUrl: parsed.resultsUrl || undefined,
      rulesUrl: parsed.rulesUrl || undefined,
      notes: parsed.notes || undefined,
      rating: parsed.rating ?? null,
      logistics: {
        departureTime: parsed.departureTime || undefined,
        meetingPlace: parsed.meetingPlace || undefined,
        driverUserId: parsed.driverUserId ?? null,
        transportNotes: parsed.transportNotes || undefined,
        entryFeePln: parsed.entryFeePln ?? null,
      },
      createdAt: now,
      updatedAt: now,
      createdBy: actorUserId,
      updatedBy: actorUserId,
      version: 1,
      deletedAt: null,
    };

    // Domyślne deklaracje dla pozostałych zawodników
    const newParticipations: Participation[] = snapshot.users.map((u) => ({
      id: createUuid(),
      eventId: created.id,
      userId: u.id,
      status: u.id === actorUserId && parsed.status !== "zakończone" ? "jade" : "nie_wiem",
      createdAt: now,
      updatedAt: now,
      createdBy: actorUserId,
      updatedBy: actorUserId,
      version: 1,
      deletedAt: null,
    }));

    await this.persist({
      ...snapshot,
      isDemoData: false,
      events: [created, ...snapshot.events],
      participations: [...snapshot.participations, ...newParticipations],
    });
    return created;
  }

  async duplicateEventAsNextEdition(eventId: UUID, actorUserId: UUID): Promise<Event> {
    const snapshot = await this.loadSnapshot();
    const source = snapshot.events.find((e) => e.id === eventId);
    if (!source) throw new Error("Nie znaleziono wydarzenia do zduplikowania.");

    const nextYear = source.seasonYear + 1;
    const shiftYear = (iso: string) => {
      const suffix = iso.slice(4);
      if (suffix === "-02-29") {
        const isLeap = (nextYear % 4 === 0 && nextYear % 100 !== 0) || nextYear % 400 === 0;
        if (!isLeap) return `${nextYear}-02-28`;
      }
      return `${nextYear}${suffix}`;
    };
    const nextDate = shiftYear(source.startDate);
    return this.saveEvent(
      {
        name: source.name,
        edition: String(nextYear),
        startDate: nextDate,
        endDate: source.endDate ? shiftYear(source.endDate) : null,
        startTime: source.startTime,
        datePrecision: source.datePrecision,
        discipline: source.discipline,
        format: source.format,
        status: "planowane",
        organizer: source.organizer,
        seriesName: source.seriesName,
        description: source.description,
        locality: source.location.locality,
        voivodeship: source.location.voivodeship,
        country: source.location.country,
        nominalDistanceMeters: source.nominalDistanceMeters ?? null,
        elevationGainMeters: source.elevationGainMeters ?? null,
        checkpointsCount: source.checkpointsCount ?? null,
        timeLimitSeconds: source.timeLimitSeconds ?? null,
        websiteUrl: source.websiteUrl,
        rulesUrl: source.rulesUrl,
      },
      actorUserId,
    );
  }

  async softDeleteEvent(eventId: UUID, actorUserId: UUID): Promise<void> {
    const snapshot = await this.loadSnapshot();
    const now = new Date().toISOString();
    const events = snapshot.events.map((e) =>
      e.id === eventId
        ? { ...e, deletedAt: now, updatedAt: now, updatedBy: actorUserId, version: e.version + 1 }
        : e,
    );
    await this.persist({ ...snapshot, events });
  }

  async restoreEvent(eventId: UUID, actorUserId: UUID): Promise<void> {
    const snapshot = await this.loadSnapshot();
    const now = new Date().toISOString();
    const events = snapshot.events.map((e) =>
      e.id === eventId
        ? { ...e, deletedAt: null, updatedAt: now, updatedBy: actorUserId, version: e.version + 1 }
        : e,
    );
    await this.persist({ ...snapshot, events });
  }

  async setParticipation(
    eventId: UUID,
    userId: UUID,
    status: ParticipationStatus,
    actorUserId: UUID,
  ): Promise<Participation> {
    const snapshot = await this.loadSnapshot();
    const now = new Date().toISOString();
    const idx = snapshot.participations.findIndex(
      (p) => p.eventId === eventId && p.userId === userId && !p.deletedAt,
    );

    if (idx >= 0) {
      const updated: Participation = {
        ...snapshot.participations[idx],
        status,
        updatedAt: now,
        updatedBy: actorUserId,
        version: snapshot.participations[idx].version + 1,
      };
      snapshot.participations[idx] = updated;
      await this.persist(snapshot);
      return updated;
    }

    const created: Participation = {
      id: createUuid(),
      eventId,
      userId,
      status,
      createdAt: now,
      updatedAt: now,
      createdBy: actorUserId,
      updatedBy: actorUserId,
      version: 1,
      deletedAt: null,
    };
    await this.persist({
      ...snapshot,
      participations: [...snapshot.participations, created],
    });
    return created;
  }

  async upsertIndividualResult(
    input: IndividualResultInput,
    actorUserId: UUID,
    existingId?: UUID,
  ): Promise<IndividualResult> {
    const parsed = individualResultInputSchema.parse(input);
    const snapshot = await this.loadSnapshot();
    const now = new Date().toISOString();

    const targetIndex = existingId
      ? snapshot.individualResults.findIndex((r) => r.id === existingId)
      : snapshot.individualResults.findIndex(
          (r) => r.eventId === parsed.eventId && r.userId === parsed.userId && !r.deletedAt,
        );

    if (targetIndex >= 0) {
      const prev = snapshot.individualResults[targetIndex];
      const updated: IndividualResult = {
        ...prev,
        ...parsed,
        updatedAt: now,
        updatedBy: actorUserId,
        version: prev.version + 1,
      };
      snapshot.individualResults[targetIndex] = updated;
      await this.persist({ ...snapshot, isDemoData: false });
      return updated;
    }

    const created: IndividualResult = {
      id: createUuid(),
      ...parsed,
      createdAt: now,
      updatedAt: now,
      createdBy: actorUserId,
      updatedBy: actorUserId,
      version: 1,
      deletedAt: null,
    };
    await this.persist({
      ...snapshot,
      isDemoData: false,
      individualResults: [...snapshot.individualResults, created],
    });
    return created;
  }

  async deleteIndividualResult(resultId: UUID, actorUserId: UUID): Promise<void> {
    const snapshot = await this.loadSnapshot();
    const now = new Date().toISOString();
    const individualResults = snapshot.individualResults.map((r) =>
      r.id === resultId
        ? { ...r, deletedAt: now, updatedAt: now, updatedBy: actorUserId, version: r.version + 1 }
        : r,
    );
    await this.persist({ ...snapshot, individualResults });
  }

  async upsertTeamResult(
    input: TeamResultInput,
    actorUserId: UUID,
    existingId?: UUID,
  ): Promise<TeamResult> {
    const parsed = teamResultInputSchema.parse(input);
    const snapshot = await this.loadSnapshot();
    const now = new Date().toISOString();

    const targetIndex = existingId
      ? snapshot.teamResults.findIndex((r) => r.id === existingId)
      : snapshot.teamResults.findIndex((r) => r.eventId === parsed.eventId && !r.deletedAt);

    if (targetIndex >= 0) {
      const prev = snapshot.teamResults[targetIndex];
      const updated: TeamResult = {
        ...prev,
        ...parsed,
        updatedAt: now,
        updatedBy: actorUserId,
        version: prev.version + 1,
      };
      snapshot.teamResults[targetIndex] = updated;
      await this.persist({ ...snapshot, isDemoData: false });
      return updated;
    }

    const created: TeamResult = {
      id: createUuid(),
      ...parsed,
      createdAt: now,
      updatedAt: now,
      createdBy: actorUserId,
      updatedBy: actorUserId,
      version: 1,
      deletedAt: null,
    };
    await this.persist({
      ...snapshot,
      isDemoData: false,
      teamResults: [...snapshot.teamResults, created],
    });
    return created;
  }

  async deleteTeamResult(resultId: UUID, actorUserId: UUID): Promise<void> {
    const snapshot = await this.loadSnapshot();
    const now = new Date().toISOString();
    const teamResults = snapshot.teamResults.map((r) =>
      r.id === resultId
        ? { ...r, deletedAt: now, updatedAt: now, updatedBy: actorUserId, version: r.version + 1 }
        : r,
    );
    await this.persist({ ...snapshot, teamResults });
  }

  async updateUserProfile(
    userId: UUID,
    patch: Partial<
      Pick<User, "firstName" | "nickname" | "color" | "gpsTrackColor" | "description" | "preferences">
    >,
  ): Promise<User> {
    const snapshot = await this.loadSnapshot();
    const idx = snapshot.users.findIndex((u) => u.id === userId);
    if (idx === -1) throw new Error("Nie znaleziono użytkownika.");
    const now = new Date().toISOString();
    const updated: User = {
      ...snapshot.users[idx],
      ...patch,
      updatedAt: now,
      updatedBy: userId,
      version: snapshot.users[idx].version + 1,
    };
    snapshot.users[idx] = updated;
    await this.persist(snapshot);
    return updated;
  }

  async updateSettings(
    patch: Partial<Pick<AppSettings, "teamName" | "baseLocality">>,
  ): Promise<AppSettings> {
    const snapshot = await this.loadSnapshot();
    const updated: AppSettings = {
      ...snapshot.settings,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    await this.persist({ ...snapshot, settings: updated });
    return updated;
  }

  async resetToDemoData(): Promise<AppSnapshot> {
    const demo = buildDemoSnapshot();
    await this.backend.write(demo);
    return demo;
  }

  async clearDemoData(): Promise<AppSnapshot> {
    const snapshot = await this.loadSnapshot();
    const cleaned: AppSnapshot = {
      ...snapshot,
      isDemoData: false,
      events: snapshot.events.filter((e) => !e.id.startsWith("evt-demo-")),
      participations: snapshot.participations.filter((p) => !p.id.startsWith("part-evt-demo-")),
      individualResults: snapshot.individualResults.filter(
        (r) => !r.id.startsWith("ires-evt-demo-"),
      ),
      teamResults: snapshot.teamResults.filter((r) => !r.id.startsWith("tres-evt-demo-")),
      gpsActivities: snapshot.gpsActivities.filter(
        (g) => !g.id.startsWith("demo-gps-") && !g.eventId.startsWith("evt-demo-"),
      ),
      exportedAt: new Date().toISOString(),
    };
    await this.persist(cleaned);
    return cleaned;
  }

  async clearToEmptyData(): Promise<AppSnapshot> {
    const nowIso = new Date().toISOString();
    const empty: AppSnapshot = {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      exportedAt: nowIso,
      isDemoData: false,
      users: TEAM_USERS,
      events: [],
      participations: [],
      individualResults: [],
      teamResults: [],
      gpsActivities: [],
      settings: {
        id: "global",
        teamName: "Wydry Galicja",
        baseLocality: "Krosno",
        baseLatitude: 49.6887,
        baseLongitude: 21.7706,
        schemaVersion: CURRENT_SCHEMA_VERSION,
        updatedAt: nowIso,
      },
    };
    await this.backend.write(empty);
    return empty;
  }

  async exportSnapshot(): Promise<AppSnapshot> {
    return this.loadSnapshot();
  }

  async importSnapshot(raw: unknown): Promise<AppSnapshot> {
    const parsed = appSnapshotSchema.parse(raw) as AppSnapshot;
    const normalized: AppSnapshot = {
      ...parsed,
      users: parsed.users.length === 3 ? parsed.users : TEAM_USERS,
      isDemoData: false,
      exportedAt: new Date().toISOString(),
    };
    await this.backend.write(normalized);
    return normalized;
  }
}
