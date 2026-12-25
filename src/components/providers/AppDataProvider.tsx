"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { buildDemoSnapshot } from "@/domain/demo-seed";
import type {
  AppSnapshot,
  Event,
  IndividualResult,
  ParticipationStatus,
  TeamResult,
  User,
  UUID,
} from "@/domain/types";
import type {
  EventInput,
  IndividualResultInput,
  TeamResultInput,
} from "@/repositories/interfaces";
import { LocalSnapshotRepository } from "@/repositories/local-store";

export type ThemeMode = "light" | "dark";
export type StorageMode = "local" | "supabase";

const THEME_STORAGE_KEY = "wydry-theme";
const THEME_EVENT_NAME = "wydry-theme-change";
const ACTIVE_USER_KEY = "wydry-active-user";

function subscribeTheme(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(THEME_EVENT_NAME, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(THEME_EVENT_NAME, callback);
  };
}

function getThemeSnapshot(): ThemeMode {
  const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
  return saved === "dark" ? "dark" : "light";
}

function getServerThemeSnapshot(): ThemeMode {
  return "light";
}

export interface EventModalConfig {
  mode: "create" | "edit";
  prefillDate?: string;
  event?: Event;
}

interface SnapshotApiResponse {
  mode: StorageMode;
  syncedAt?: string;
  snapshot: AppSnapshot | null;
  error?: string;
}

async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const payload = (await res.json()) as T & { error?: string };
  if (!res.ok) {
    throw new Error(payload.error || `Błąd serwera (${res.status})`);
  }
  return payload;
}

interface AppDataContextValue {
  isLoading: boolean;
  isSyncing: boolean;
  storageMode: StorageMode;
  lastSyncedAt: string | null;
  syncError: string | null;
  clearSyncError: () => void;
  error: string | null;
  reload: () => Promise<void>;
  snapshot: AppSnapshot | null;
  users: User[];
  events: Event[];
  trashedEvents: Event[];
  activeUserId: UUID;
  setActiveUserId: (id: UUID) => void;
  theme: ThemeMode;
  toggleTheme: () => void;

  saveEvent: (input: EventInput, existingId?: UUID) => Promise<Event>;
  duplicateEvent: (eventId: UUID) => Promise<Event>;
  softDeleteEvent: (eventId: UUID) => Promise<void>;
  restoreEvent: (eventId: UUID) => Promise<void>;
  setParticipation: (eventId: UUID, userId: UUID, status: ParticipationStatus) => Promise<void>;
  upsertIndividualResult: (
    input: IndividualResultInput,
    existingId?: UUID,
  ) => Promise<IndividualResult>;
  deleteIndividualResult: (resultId: UUID) => Promise<void>;
  upsertTeamResult: (input: TeamResultInput, existingId?: UUID) => Promise<TeamResult>;
  deleteTeamResult: (resultId: UUID) => Promise<void>;
  updateUserProfile: (
    userId: UUID,
    patch: Partial<Pick<User, "firstName" | "nickname" | "color" | "gpsTrackColor" | "description">>,
  ) => Promise<void>;
  resetToDemoData: () => Promise<void>;
  clearDemoData: () => Promise<void>;
  clearToEmptyData: () => Promise<void>;
  exportSnapshotJson: () => Promise<string>;
  importSnapshotJson: (jsonText: string) => Promise<void>;

  eventModal: EventModalConfig | null;
  openCreateEventModal: (prefillDate?: string) => void;
  openEditEventModal: (event: Event) => void;
  closeEventModal: () => void;
}

const AppDataContext = createContext<AppDataContextValue | null>(null);

export function AppDataProvider({ children }: { children: React.ReactNode }) {
  const localRepo = useMemo(() => new LocalSnapshotRepository(), []);
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null);
  const [storageMode, setStorageMode] = useState<StorageMode>("local");
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [activeUserId, setActiveUserIdState] = useState<UUID>("usr-wiesiek");
  const [eventModal, setEventModal] = useState<EventModalConfig | null>(null);

  const theme = useSyncExternalStore(subscribeTheme, getThemeSnapshot, getServerThemeSnapshot);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  const applySavedActiveUser = useCallback((usersList: User[]) => {
    const savedUser = window.localStorage.getItem(ACTIVE_USER_KEY);
    if (savedUser && usersList.some((u) => u.id === savedUser)) {
      setActiveUserIdState(savedUser);
    } else if (usersList[0]) {
      setActiveUserIdState(usersList[0].id);
    }
  }, []);

  const resolveSnapshot = useCallback(async (): Promise<{
    mode: StorageMode;
    snapshot: AppSnapshot;
    syncedAt: string;
    syncWarning: string | null;
  }> => {
    let syncWarning: string | null = null;
    try {
      const remote = await apiJson<SnapshotApiResponse>("/api/snapshot");
      if (remote.mode === "supabase" && remote.snapshot) {
        await localRepo.importSnapshot(remote.snapshot).catch(() => undefined);
        return {
          mode: "supabase",
          snapshot: remote.snapshot,
          syncedAt: remote.syncedAt ?? new Date().toISOString(),
          syncWarning: null,
        };
      }
    } catch (err) {
      syncWarning =
        err instanceof Error
          ? `Brak połączenia z bazą drużyny — wczytano kopię lokalną (${err.message}).`
          : "Brak połączenia z bazą drużyny.";
    }

    const localData = await localRepo.loadSnapshot();
    return {
      mode: "local",
      snapshot: localData,
      syncedAt: localData.exportedAt,
      syncWarning,
    };
  }, [localRepo]);

  const reload = useCallback(async () => {
    try {
      setIsSyncing(true);
      setError(null);
      if (storageMode === "supabase") {
        try {
          const remote = await apiJson<SnapshotApiResponse>("/api/snapshot");
          if (remote.mode === "supabase" && remote.snapshot) {
            await localRepo.importSnapshot(remote.snapshot).catch(() => undefined);
            setSnapshot(remote.snapshot);
            setLastSyncedAt(remote.syncedAt ?? new Date().toISOString());
            setSyncError(null);
            applySavedActiveUser(remote.snapshot.users);
            return;
          }
        } catch (err) {
          setSyncError(
            err instanceof Error
              ? `Nie udało się odświeżyć danych z bazy drużyny (${err.message}).`
              : "Nie udało się odświeżyć danych z bazy drużyny.",
          );
          return;
        }
      }
      const res = await resolveSnapshot();
      setStorageMode(res.mode);
      setSnapshot(res.snapshot);
      setLastSyncedAt(res.syncedAt);
      setSyncError(res.syncWarning);
      applySavedActiveUser(res.snapshot.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Nie udało się wczytać danych.");
    } finally {
      setIsSyncing(false);
      setIsLoading(false);
    }
  }, [resolveSnapshot, applySavedActiveUser, storageMode, localRepo]);

  useEffect(() => {
    let active = true;
    resolveSnapshot()
      .then((res) => {
        if (!active) return;
        setStorageMode(res.mode);
        setSnapshot(res.snapshot);
        setLastSyncedAt(res.syncedAt);
        setSyncError(res.syncWarning);
        applySavedActiveUser(res.snapshot.users);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Nie udało się wczytać danych.");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [resolveSnapshot, applySavedActiveUser]);

  // Odświeżanie po powrocie do karty przeglądarki w trybie współdzielonym
  useEffect(() => {
    if (storageMode !== "supabase") return;
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void reload();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [storageMode, reload]);

  const setActiveUserId = (id: UUID) => {
    setActiveUserIdState(id);
    window.localStorage.setItem(ACTIVE_USER_KEY, id);
  };

  const toggleTheme = () => {
    const next: ThemeMode = theme === "light" ? "dark" : "light";
    window.localStorage.setItem(THEME_STORAGE_KEY, next);
    window.dispatchEvent(new Event(THEME_EVENT_NAME));
  };

  const refreshAfterMutation = async () => {
    if (storageMode === "supabase") {
      const remote = await apiJson<SnapshotApiResponse>("/api/snapshot");
      if (remote.snapshot) {
        setSnapshot(remote.snapshot);
        setLastSyncedAt(remote.syncedAt ?? new Date().toISOString());
        setSyncError(null);
        await localRepo.importSnapshot(remote.snapshot).catch(() => undefined);
      }
    } else {
      const next = await localRepo.loadSnapshot();
      setSnapshot(next);
      setLastSyncedAt(next.exportedAt);
    }
  };

  const runMutation = async <T,>(fn: () => Promise<T>): Promise<T> => {
    try {
      setIsSyncing(true);
      setSyncError(null);
      return await fn();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Nie udało się zapisać zmian.";
      setSyncError(msg);
      throw err;
    } finally {
      setIsSyncing(false);
    }
  };

  const saveEvent = async (input: EventInput, existingId?: UUID) =>
    runMutation(async () => {
      if (storageMode === "supabase") {
        if (existingId) {
          const existing = snapshot?.events.find((e) => e.id === existingId);
          const res = await apiJson<{ event: Event }>(`/api/events/${existingId}`, {
            method: "PATCH",
            body: JSON.stringify({
              action: "update",
              actorUserId: activeUserId,
              expectedVersion: existing?.version ?? 1,
              input,
            }),
          });
          await refreshAfterMutation();
          setEventModal(null);
          return res.event;
        }
        const res = await apiJson<{ event: Event }>("/api/events", {
          method: "POST",
          body: JSON.stringify({ actorUserId: activeUserId, input }),
        });
        await refreshAfterMutation();
        setEventModal(null);
        return res.event;
      }

      const saved = await localRepo.saveEvent(input, activeUserId, existingId);
      await refreshAfterMutation();
      setEventModal(null);
      return saved;
    });

  const shiftDateYearSafe = (isoDate: string, targetYear: number) => {
    const suffix = isoDate.slice(4);
    if (suffix === "-02-29") {
      const isLeap = (targetYear % 4 === 0 && targetYear % 100 !== 0) || targetYear % 400 === 0;
      if (!isLeap) return `${targetYear}-02-28`;
    }
    return `${targetYear}${suffix}`;
  };

  const duplicateEvent = async (eventId: UUID) =>
    runMutation(async () => {
      if (storageMode === "supabase") {
        const source = snapshot?.events.find((e) => e.id === eventId);
        if (!source) throw new Error("Nie znaleziono wydarzenia do zduplikowania.");
        const nextYear = source.seasonYear + 1;
        const res = await apiJson<{ event: Event }>("/api/events", {
          method: "POST",
          body: JSON.stringify({
            actorUserId: activeUserId,
            input: {
              name: source.name,
              edition: String(nextYear),
              startDate: shiftDateYearSafe(source.startDate, nextYear),
              endDate: source.endDate ? shiftDateYearSafe(source.endDate, nextYear) : null,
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
          }),
        });
        await refreshAfterMutation();
        return res.event;
      }

      const created = await localRepo.duplicateEventAsNextEdition(eventId, activeUserId);
      await refreshAfterMutation();
      return created;
    });

  const softDeleteEvent = async (eventId: UUID) =>
    runMutation(async () => {
      if (storageMode === "supabase") {
        const existing = snapshot?.events.find((e) => e.id === eventId);
        await apiJson(`/api/events/${eventId}`, {
          method: "PATCH",
          body: JSON.stringify({
            action: "soft_delete",
            actorUserId: activeUserId,
            expectedVersion: existing?.version ?? 1,
          }),
        });
      } else {
        await localRepo.softDeleteEvent(eventId, activeUserId);
      }
      await refreshAfterMutation();
    });

  const restoreEvent = async (eventId: UUID) =>
    runMutation(async () => {
      if (storageMode === "supabase") {
        const existing = snapshot?.events.find((e) => e.id === eventId);
        await apiJson(`/api/events/${eventId}`, {
          method: "PATCH",
          body: JSON.stringify({
            action: "restore",
            actorUserId: activeUserId,
            expectedVersion: existing?.version ?? 1,
          }),
        });
      } else {
        await localRepo.restoreEvent(eventId, activeUserId);
      }
      await refreshAfterMutation();
    });

  const setParticipation = async (
    eventId: UUID,
    userId: UUID,
    status: ParticipationStatus,
  ) =>
    runMutation(async () => {
      if (storageMode === "supabase") {
        await apiJson("/api/participations", {
          method: "POST",
          body: JSON.stringify({ eventId, userId, status, actorUserId: activeUserId }),
        });
      } else {
        await localRepo.setParticipation(eventId, userId, status, activeUserId);
      }
      await refreshAfterMutation();
    });

  const upsertIndividualResult = async (
    input: IndividualResultInput,
    existingId?: UUID,
  ) =>
    runMutation(async () => {
      if (storageMode === "supabase") {
        const existing = existingId
          ? snapshot?.individualResults.find((r) => r.id === existingId)
          : snapshot?.individualResults.find(
              (r) => r.eventId === input.eventId && r.userId === input.userId && !r.deletedAt,
            );
        const res = await apiJson<{ result: IndividualResult }>("/api/results/individual", {
          method: "POST",
          body: JSON.stringify({
            actorUserId: activeUserId,
            existingId: existing?.id,
            expectedVersion: existing?.version,
            input,
          }),
        });
        await refreshAfterMutation();
        return res.result;
      }

      const saved = await localRepo.upsertIndividualResult(input, activeUserId, existingId);
      await refreshAfterMutation();
      return saved;
    });

  const deleteIndividualResult = async (resultId: UUID) =>
    runMutation(async () => {
      if (storageMode === "supabase") {
        await apiJson(
          `/api/results/individual/${resultId}?actorUserId=${encodeURIComponent(activeUserId)}`,
          { method: "DELETE" },
        );
      } else {
        await localRepo.deleteIndividualResult(resultId, activeUserId);
      }
      await refreshAfterMutation();
    });

  const upsertTeamResult = async (input: TeamResultInput, existingId?: UUID) =>
    runMutation(async () => {
      if (storageMode === "supabase") {
        const existing = existingId
          ? snapshot?.teamResults.find((r) => r.id === existingId)
          : snapshot?.teamResults.find((r) => r.eventId === input.eventId && !r.deletedAt);
        const res = await apiJson<{ result: TeamResult }>("/api/results/team", {
          method: "POST",
          body: JSON.stringify({
            actorUserId: activeUserId,
            existingId: existing?.id,
            expectedVersion: existing?.version,
            input,
          }),
        });
        await refreshAfterMutation();
        return res.result;
      }

      const saved = await localRepo.upsertTeamResult(input, activeUserId, existingId);
      await refreshAfterMutation();
      return saved;
    });

  const deleteTeamResult = async (resultId: UUID) =>
    runMutation(async () => {
      if (storageMode === "supabase") {
        await apiJson(
          `/api/results/team/${resultId}?actorUserId=${encodeURIComponent(activeUserId)}`,
          { method: "DELETE" },
        );
      } else {
        await localRepo.deleteTeamResult(resultId, activeUserId);
      }
      await refreshAfterMutation();
    });

  const updateUserProfile = async (
    userId: UUID,
    patch: Partial<
      Pick<User, "firstName" | "nickname" | "color" | "gpsTrackColor" | "description">
    >,
  ) =>
    runMutation(async () => {
      if (storageMode === "supabase") {
        await apiJson(`/api/users/${userId}`, {
          method: "PATCH",
          body: JSON.stringify(patch),
        });
      } else {
        await localRepo.updateUserProfile(userId, patch);
      }
      await refreshAfterMutation();
    });

  const resetToDemoData = async () =>
    runMutation(async () => {
      if (storageMode === "supabase") {
        const demo = buildDemoSnapshot();
        const res = await apiJson<{ snapshot: AppSnapshot; syncedAt: string }>(
          "/api/snapshot/import",
          {
            method: "POST",
            body: JSON.stringify(demo),
          },
        );
        setSnapshot(res.snapshot);
        setLastSyncedAt(res.syncedAt);
        await localRepo.importSnapshot(res.snapshot).catch(() => undefined);
      } else {
        const demo = await localRepo.resetToDemoData();
        setSnapshot(demo);
        setLastSyncedAt(demo.exportedAt);
      }
    });

  const clearDemoData = async () =>
    runMutation(async () => {
      if (storageMode === "supabase") {
        const res = await apiJson<{ snapshot: AppSnapshot; syncedAt: string }>("/api/demo", {
          method: "DELETE",
        });
        setSnapshot(res.snapshot);
        setLastSyncedAt(res.syncedAt);
        await localRepo.importSnapshot(res.snapshot).catch(() => undefined);
      } else {
        const cleaned = await localRepo.clearDemoData();
        setSnapshot(cleaned);
        setLastSyncedAt(cleaned.exportedAt);
      }
    });

  const clearToEmptyData = async () => {
    const empty = await localRepo.clearToEmptyData();
    if (storageMode === "local") {
      setSnapshot(empty);
    }
  };

  const exportSnapshotJson = async () => {
    if (snapshot) {
      return JSON.stringify(
        { ...snapshot, exportedAt: new Date().toISOString() },
        null,
        2,
      );
    }
    const data = await localRepo.exportSnapshot();
    return JSON.stringify(data, null, 2);
  };

  const importSnapshotJson = async (jsonText: string) => {
    const parsed = JSON.parse(jsonText) as unknown;
    if (storageMode === "supabase") {
      const res = await apiJson<{ snapshot: AppSnapshot; syncedAt: string }>(
        "/api/snapshot/import",
        {
          method: "POST",
          body: JSON.stringify(parsed),
        },
      );
      setSnapshot(res.snapshot);
      setLastSyncedAt(res.syncedAt);
    } else {
      const imported = await localRepo.importSnapshot(parsed);
      setSnapshot(imported);
    }
  };

  const users = snapshot?.users ?? [];
  const events = useMemo(
    () => (snapshot?.events ?? []).filter((e) => !e.deletedAt),
    [snapshot],
  );
  const trashedEvents = useMemo(
    () => (snapshot?.events ?? []).filter((e) => Boolean(e.deletedAt)),
    [snapshot],
  );

  return (
    <AppDataContext.Provider
      value={{
        isLoading,
        isSyncing,
        storageMode,
        lastSyncedAt,
        syncError,
        clearSyncError: () => setSyncError(null),
        error,
        reload,
        snapshot,
        users,
        events,
        trashedEvents,
        activeUserId,
        setActiveUserId,
        theme,
        toggleTheme,
        saveEvent,
        duplicateEvent,
        softDeleteEvent,
        restoreEvent,
        setParticipation,
        upsertIndividualResult,
        deleteIndividualResult,
        upsertTeamResult,
        deleteTeamResult,
        updateUserProfile,
        resetToDemoData,
        clearDemoData,
        clearToEmptyData,
        exportSnapshotJson,
        importSnapshotJson,
        eventModal,
        openCreateEventModal: (prefillDate) => setEventModal({ mode: "create", prefillDate }),
        openEditEventModal: (event) => setEventModal({ mode: "edit", event }),
        closeEventModal: () => setEventModal(null),
      }}
    >
      {children}
    </AppDataContext.Provider>
  );
}

export function useAppData() {
  const ctx = useContext(AppDataContext);
  if (!ctx) {
    throw new Error("useAppData must be used inside AppDataProvider");
  }
  return ctx;
}
