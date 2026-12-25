"use client";

import React, { useEffect, useState } from "react";
import { X, Timer } from "lucide-react";
import { useAppData } from "@/components/providers/AppDataProvider";
import {
  formatPaceMinPerKm,
  formatSpeedKmh,
  splitSecondsToHms,
} from "@/domain/time";
import type { Event, FinishStatus, IndividualResult, TeamResult, UUID } from "@/domain/types";

const FINISH_STATUSES: { value: FinishStatus; label: string }[] = [
  { value: "FIN", label: "Ukończono (FIN)" },
  { value: "DNF", label: "Nie ukończono (DNF)" },
  { value: "DNS", label: "Nie wystartowano (DNS)" },
  { value: "DSQ", label: "Dyskwalifikacja (DSQ)" },
  { value: "PENDING", label: "Oczekiwanie na wyniki" },
  { value: "UNKNOWN", label: "Wynik nieznany" },
];

export type ResultEditorTarget =
  | { kind: "individual"; userId: UUID; existing?: IndividualResult }
  | { kind: "team"; existing?: TeamResult };

export function ResultEditorModal({
  event,
  target,
  onClose,
}: {
  event: Event;
  target: ResultEditorTarget | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!target) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [target, onClose]);

  if (!target) return null;

  const key =
    target.kind === "individual"
      ? `ind-${target.userId}-${target.existing?.id ?? "new"}`
      : `team-${target.existing?.id ?? "new"}`;

  return <ResultEditorInner key={key} event={event} target={target} onClose={onClose} />;
}

function parseOptionalInt(raw: string): number | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;
  const n = Number.parseInt(cleaned, 10);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function parseOptionalFloat(raw: string): number | null {
  const cleaned = raw.trim().replace(",", ".");
  if (!cleaned) return null;
  const n = Number.parseFloat(cleaned);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function buildSecondsFromHms(hRaw: string, mRaw: string, sRaw: string): number | null {
  if (!hRaw.trim() && !mRaw.trim() && !sRaw.trim()) return null;
  const h = hRaw.trim() ? Number.parseInt(hRaw.trim(), 10) : 0;
  const m = mRaw.trim() ? Number.parseInt(mRaw.trim(), 10) : 0;
  const s = sRaw.trim() ? Number.parseInt(sRaw.trim(), 10) : 0;
  if (!Number.isFinite(h) || !Number.isFinite(m) || !Number.isFinite(s)) {
    throw new Error("Czas może zawierać wyłącznie liczby całkowite.");
  }
  if (h < 0 || m < 0 || m >= 60 || s < 0 || s >= 60) {
    throw new Error("Minuty i sekundy muszą mieścić się w zakresie 0–59.");
  }
  return h * 3600 + m * 60 + s;
}

function ResultEditorInner({
  event,
  target,
  onClose,
}: {
  event: Event;
  target: ResultEditorTarget;
  onClose: () => void;
}) {
  const { users, upsertIndividualResult, upsertTeamResult } = useAppData();

  const existingInd = target.kind === "individual" ? target.existing : undefined;
  const existingTeam = target.kind === "team" ? target.existing : undefined;
  const existingCommon = existingInd ?? existingTeam;

  const initialHms = splitSecondsToHms(existingCommon?.officialTimeSeconds);

  const [status, setStatus] = useState<FinishStatus>(existingCommon?.status ?? "FIN");
  const [category, setCategory] = useState(() => {
    const raw = existingCommon?.categoryId;
    if (!raw) return "";
    return event.categories.find((c) => c.id === raw)?.name ?? raw;
  });
  const [hours, setHours] = useState(initialHms.hours);
  const [minutes, setMinutes] = useState(initialHms.minutes);
  const [seconds, setSeconds] = useState(initialHms.seconds);

  const [distanceKm, setDistanceKm] = useState(
    existingCommon?.actualDistanceMeters !== null &&
      existingCommon?.actualDistanceMeters !== undefined
      ? String(existingCommon.actualDistanceMeters / 1000)
      : event.nominalDistanceMeters !== null && event.nominalDistanceMeters !== undefined
        ? String(event.nominalDistanceMeters / 1000)
        : "",
  );
  const [elevationM, setElevationM] = useState(
    existingCommon?.elevationGainMeters !== null &&
      existingCommon?.elevationGainMeters !== undefined
      ? String(existingCommon.elevationGainMeters)
      : event.elevationGainMeters !== null && event.elevationGainMeters !== undefined
        ? String(event.elevationGainMeters)
        : "",
  );

  // Indywidualne
  const [bibNumber, setBibNumber] = useState(existingInd?.bibNumber ?? "");
  const [placeOpen, setPlaceOpen] = useState(
    existingInd?.placeOpen ? String(existingInd.placeOpen) : "",
  );
  const [totalOpen, setTotalOpen] = useState(
    existingInd?.totalClassifiedOpen
      ? String(existingInd.totalClassifiedOpen)
      : event.participantsTotal
        ? String(event.participantsTotal)
        : "",
  );
  const [placeCategory, setPlaceCategory] = useState(
    existingInd?.placeCategory ? String(existingInd.placeCategory) : "",
  );
  const [totalCategory, setTotalCategory] = useState(
    existingInd?.totalInCategory ? String(existingInd.totalInCategory) : "",
  );
  const [avgHr, setAvgHr] = useState(
    existingInd?.avgHeartRate ? String(existingInd.avgHeartRate) : "",
  );
  const [maxHr, setMaxHr] = useState(
    existingInd?.maxHeartRate ? String(existingInd.maxHeartRate) : "",
  );

  // Drużynowe
  const [teamMembers, setTeamMembers] = useState<UUID[]>(
    existingTeam?.memberUserIds ?? users.map((u) => u.id),
  );
  const [teamName, setTeamName] = useState(existingTeam?.teamName ?? "Wydry Galicja");
  const [placeTeam, setPlaceTeam] = useState(
    existingTeam?.placeTeam ? String(existingTeam.placeTeam) : "",
  );
  const [totalTeams, setTotalTeams] = useState(
    existingTeam?.totalTeams
      ? String(existingTeam.totalTeams)
      : event.teamsTotal
        ? String(event.teamsTotal)
        : "",
  );

  // Punkty i PK
  const [checkpointsFound, setCheckpointsFound] = useState(
    existingCommon?.checkpointsFound !== null && existingCommon?.checkpointsFound !== undefined
      ? String(existingCommon.checkpointsFound)
      : "",
  );
  const [checkpointsMissed, setCheckpointsMissed] = useState(
    existingCommon?.checkpointsMissed !== null && existingCommon?.checkpointsMissed !== undefined
      ? String(existingCommon.checkpointsMissed)
      : "",
  );
  const [pointsEarned, setPointsEarned] = useState(
    existingCommon?.pointsEarned !== null && existingCommon?.pointsEarned !== undefined
      ? String(existingCommon.pointsEarned)
      : "",
  );
  const [penaltyPoints, setPenaltyPoints] = useState(
    existingCommon?.penaltyPoints !== null && existingCommon?.penaltyPoints !== undefined
      ? String(existingCommon.penaltyPoints)
      : "",
  );
  const [overTimeLimit, setOverTimeLimit] = useState(existingCommon?.overTimeLimit ?? false);
  const [notes, setNotes] = useState(existingCommon?.notes ?? "");

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const athlete =
    target.kind === "individual" ? users.find((u) => u.id === target.userId) : undefined;

  let previewSeconds: number | null = null;
  try {
    previewSeconds = buildSecondsFromHms(hours, minutes, seconds);
  } catch {
    previewSeconds = null;
  }
  const previewDistanceM = (() => {
    const d = parseOptionalFloat(distanceKm);
    return d !== null ? Math.round(d * 1000) : null;
  })();

  const toggleTeamMember = (uid: UUID) => {
    setTeamMembers((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    try {
      const officialTimeSeconds =
        status === "DNS" ? null : buildSecondsFromHms(hours, minutes, seconds);
      const distKm = parseOptionalFloat(distanceKm);
      const actualDistanceMeters = distKm !== null ? Math.round(distKm * 1000) : null;
      const categoryValue = category.trim() || null;

      setSaving(true);
      if (target.kind === "individual") {
        await upsertIndividualResult(
          {
            eventId: event.id,
            userId: target.userId,
            categoryId: categoryValue,
            bibNumber: bibNumber.trim() || undefined,
            status,
            officialTimeSeconds,
            actualDistanceMeters,
            elevationGainMeters: parseOptionalInt(elevationM),
            placeOpen: parseOptionalInt(placeOpen),
            totalClassifiedOpen: parseOptionalInt(totalOpen),
            placeCategory: parseOptionalInt(placeCategory),
            totalInCategory: parseOptionalInt(totalCategory),
            avgHeartRate: parseOptionalInt(avgHr),
            maxHeartRate: parseOptionalInt(maxHr),
            checkpointsFound: parseOptionalInt(checkpointsFound),
            checkpointsMissed: parseOptionalInt(checkpointsMissed),
            pointsEarned: parseOptionalFloat(pointsEarned),
            penaltyPoints: parseOptionalFloat(penaltyPoints),
            overTimeLimit,
            notes: notes.trim() || undefined,
          },
          existingInd?.id,
        );
      } else {
        if (teamMembers.length === 0) {
          throw new Error("Wybierz przynajmniej jednego zawodnika w składzie drużyny.");
        }
        await upsertTeamResult(
          {
            eventId: event.id,
            categoryId: categoryValue,
            memberUserIds: teamMembers,
            teamName: teamName.trim() || undefined,
            status,
            officialTimeSeconds,
            actualDistanceMeters,
            elevationGainMeters: parseOptionalInt(elevationM),
            placeTeam: parseOptionalInt(placeTeam),
            totalTeams: parseOptionalInt(totalTeams),
            checkpointsFound: parseOptionalInt(checkpointsFound),
            checkpointsMissed: parseOptionalInt(checkpointsMissed),
            pointsEarned: parseOptionalFloat(pointsEarned),
            penaltyPoints: parseOptionalFloat(penaltyPoints),
            overTimeLimit,
            notes: notes.trim() || undefined,
          },
          existingTeam?.id,
        );
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Nie udało się zapisać wyniku.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="result-modal-title"
    >
      <div
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div
          className="sticky top-0 z-10 flex items-center justify-between border-b px-6 py-4"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center gap-2.5">
            <Timer className="h-5 w-5" style={{ color: "var(--brand-accent)" }} />
            <div>
              <h2 id="result-modal-title" className="text-lg font-bold">
                {target.kind === "individual"
                  ? `Wynik i czas — ${athlete?.firstName ?? "Zawodnik"}`
                  : "Wspólny wynik drużynowy"}
              </h2>
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                {event.name} ({event.startDate})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 transition hover:opacity-80"
            style={{ color: "var(--text-muted)" }}
            aria-label="Zamknij okno"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-6 py-5">
          {error && (
            <div
              className="rounded-lg px-4 py-2.5 text-sm font-medium"
              style={{
                backgroundColor: "var(--status-danger-soft)",
                color: "var(--status-danger)",
              }}
            >
              {error}
            </div>
          )}

          {target.kind === "team" && (
            <div className="grid grid-cols-12 gap-4">
              <div className="col-span-6">
                <label className="mb-1.5 block text-sm font-medium">Skład drużyny *</label>
                <div className="flex flex-wrap gap-2">
                  {users.map((u) => {
                    const checked = teamMembers.includes(u.id);
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => toggleTeamMember(u.id)}
                        className="rounded-lg border px-3 py-1.5 text-sm font-semibold transition"
                        style={{
                          borderColor: checked ? u.color : "var(--border-strong)",
                          backgroundColor: checked ? u.color : "transparent",
                          color: checked ? "#ffffff" : "var(--text-primary)",
                        }}
                      >
                        {u.firstName}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="col-span-6">
                <label htmlFor="res-team-name" className="mb-1.5 block text-sm font-medium">
                  Nazwa zespołu
                </label>
                <input
                  id="res-team-name"
                  type="text"
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-strong)",
                  }}
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-12 gap-4">
            <div className="col-span-5">
              <label htmlFor="res-status" className="mb-1 block text-sm font-medium">
                Status ukończenia
              </label>
              <select
                id="res-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as FinishStatus)}
                className="w-full rounded-lg border px-3 py-2 text-sm"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-strong)",
                }}
              >
                {FINISH_STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-span-7">
              <label htmlFor="res-category" className="mb-1 block text-sm font-medium">
                Kategoria startu (trasa / wiekowa)
              </label>
              <input
                id="res-category"
                type="text"
                list="res-category-suggestions"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="np. OPEN, TP50, M40, M50, K50, Ultra..."
                className="w-full rounded-lg border px-3 py-2 text-sm"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-strong)",
                }}
              />
              <datalist id="res-category-suggestions">
                {Array.from(
                  new Set([
                    ...event.categories.map((c) => c.name),
                    "OPEN",
                    "TP10",
                    "TP25",
                    "TP50",
                    "TP100",
                    "M21",
                    "M40",
                    "M50",
                    "M60",
                    "K21",
                    "K40",
                    "Mix",
                    "Drużynowa",
                  ]),
                ).map((cat) => (
                  <option key={cat} value={cat} />
                ))}
              </datalist>
            </div>

            <div className="col-span-12">
              <label className="mb-1 block text-sm font-medium">
                Czas oficjalny (Godz : Min : Sek — obsługuje też &gt; 24 h)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  max={999}
                  value={hours}
                  onChange={(e) => setHours(e.target.value)}
                  placeholder="GG"
                  disabled={status === "DNS"}
                  aria-label="Godziny"
                  className="w-20 rounded-lg border px-3 py-2 text-center font-mono text-base font-semibold disabled:opacity-50"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-strong)",
                  }}
                />
                <span className="font-bold">:</span>
                <input
                  type="number"
                  min={0}
                  max={59}
                  value={minutes}
                  onChange={(e) => setMinutes(e.target.value)}
                  placeholder="MM"
                  disabled={status === "DNS"}
                  aria-label="Minuty"
                  className="w-20 rounded-lg border px-3 py-2 text-center font-mono text-base font-semibold disabled:opacity-50"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-strong)",
                  }}
                />
                <span className="font-bold">:</span>
                <input
                  type="number"
                  min={0}
                  max={59}
                  value={seconds}
                  onChange={(e) => setSeconds(e.target.value)}
                  placeholder="SS"
                  disabled={status === "DNS"}
                  aria-label="Sekundy"
                  className="w-20 rounded-lg border px-3 py-2 text-center font-mono text-base font-semibold disabled:opacity-50"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-strong)",
                  }}
                />
              </div>
              {previewSeconds !== null && previewDistanceM !== null && status !== "DNS" && (
                <p className="mt-1 text-xs" style={{ color: "var(--text-muted)" }}>
                  Podgląd: tempo <strong>{formatPaceMinPerKm(previewDistanceM, previewSeconds)}</strong>{" "}
                  • prędkość <strong>{formatSpeedKmh(previewDistanceM, previewSeconds)}</strong>
                </p>
              )}
            </div>
          </div>

          {/* Dystans i przewyższenie */}
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label htmlFor="res-dist" className="mb-1 block text-sm font-medium">
                Pokonany dystans (km)
              </label>
              <input
                id="res-dist"
                type="text"
                value={distanceKm}
                onChange={(e) => setDistanceKm(e.target.value)}
                placeholder="np. 52.4"
                disabled={status === "DNS"}
                className="w-full rounded-lg border px-3 py-2 text-sm disabled:opacity-50"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-strong)",
                }}
              />
            </div>
            <div>
              <label htmlFor="res-elev" className="mb-1 block text-sm font-medium">
                Przewyższenie (m)
              </label>
              <input
                id="res-elev"
                type="number"
                min={0}
                value={elevationM}
                onChange={(e) => setElevationM(e.target.value)}
                disabled={status === "DNS"}
                className="w-full rounded-lg border px-3 py-2 text-sm disabled:opacity-50"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-strong)",
                }}
              />
            </div>
            {target.kind === "individual" && (
              <div>
                <label htmlFor="res-bib" className="mb-1 block text-sm font-medium">
                  Numer startowy
                </label>
                <input
                  id="res-bib"
                  type="text"
                  value={bibNumber}
                  onChange={(e) => setBibNumber(e.target.value)}
                  placeholder="np. 142"
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-strong)",
                  }}
                />
              </div>
            )}
          </div>

          {/* Miejsca i klasyfikacje */}
          {target.kind === "individual" ? (
            <div className="grid grid-cols-4 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium">Miejsce OPEN</label>
                <input
                  type="number"
                  min={1}
                  value={placeOpen}
                  onChange={(e) => setPlaceOpen(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-strong)",
                  }}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Sklasyfikowanych OPEN</label>
                <input
                  type="number"
                  min={1}
                  value={totalOpen}
                  onChange={(e) => setTotalOpen(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-strong)",
                  }}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Miejsce w kategorii</label>
                <input
                  type="number"
                  min={1}
                  value={placeCategory}
                  onChange={(e) => setPlaceCategory(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-strong)",
                  }}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Osób w kategorii</label>
                <input
                  type="number"
                  min={1}
                  value={totalCategory}
                  onChange={(e) => setTotalCategory(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-strong)",
                  }}
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="mb-1 block text-xs font-medium">Miejsce drużynowe</label>
                <input
                  type="number"
                  min={1}
                  value={placeTeam}
                  onChange={(e) => setPlaceTeam(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-strong)",
                  }}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Liczba drużyn</label>
                <input
                  type="number"
                  min={1}
                  value={totalTeams}
                  onChange={(e) => setTotalTeams(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-strong)",
                  }}
                />
              </div>
            </div>
          )}

          {/* Punkty kontrolne, punkty i tętno */}
          <div className="grid grid-cols-4 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Odnalezione PK</label>
              <input
                type="number"
                min={0}
                value={checkpointsFound}
                onChange={(e) => setCheckpointsFound(e.target.value)}
                className="w-full rounded-lg border px-3 py-2 text-sm"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-strong)",
                }}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Pominięte PK</label>
              <input
                type="number"
                min={0}
                value={checkpointsMissed}
                onChange={(e) => setCheckpointsMissed(e.target.value)}
                className="w-full rounded-lg border px-3 py-2 text-sm"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-strong)",
                }}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Zdobyte punkty</label>
              <input
                type="text"
                value={pointsEarned}
                onChange={(e) => setPointsEarned(e.target.value)}
                className="w-full rounded-lg border px-3 py-2 text-sm"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-strong)",
                }}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Punkty karne</label>
              <input
                type="text"
                value={penaltyPoints}
                onChange={(e) => setPenaltyPoints(e.target.value)}
                className="w-full rounded-lg border px-3 py-2 text-sm"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-strong)",
                }}
              />
            </div>
          </div>

          {target.kind === "individual" && (
            <div className="grid grid-cols-3 items-center gap-4">
              <div>
                <label className="mb-1 block text-xs font-medium">Średnie tętno (bpm)</label>
                <input
                  type="number"
                  min={30}
                  max={240}
                  value={avgHr}
                  onChange={(e) => setAvgHr(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-strong)",
                  }}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Maks. tętno (bpm)</label>
                <input
                  type="number"
                  min={30}
                  max={240}
                  value={maxHr}
                  onChange={(e) => setMaxHr(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-strong)",
                  }}
                />
              </div>
              <label className="mt-5 flex cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={overTimeLimit}
                  onChange={(e) => setOverTimeLimit(e.target.checked)}
                  className="h-4 w-4 accent-[#1b4332]"
                />
                Przekroczony limit czasu
              </label>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium">Indywidualne notatki</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Warunki na trasie, błędy nawigacyjne, uwagi..."
              className="w-full rounded-lg border px-3 py-2 text-sm"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "var(--border-strong)",
              }}
            />
          </div>

          <div
            className="flex items-center justify-end gap-3 border-t pt-4"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border px-4 py-2 text-sm font-medium transition hover:opacity-80"
              style={{ borderColor: "var(--border-strong)" }}
            >
              Anuluj
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg px-5 py-2 text-sm font-semibold text-white transition hover:opacity-95 disabled:opacity-60"
              style={{ backgroundColor: "var(--brand-forest)" }}
            >
              {saving ? "Zapisywanie..." : "Zapisz wynik"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
