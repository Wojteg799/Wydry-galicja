"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Search,
  Plus,
  LayoutGrid,
  List,
  Trash2,
  RotateCcw,
  Timer,
  ExternalLink,
} from "lucide-react";
import { useAppData } from "@/components/providers/AppDataProvider";
import {
  ResultEditorModal,
  type ResultEditorTarget,
} from "@/components/results/ResultEditorModal";
import { formatDistanceKm, formatDurationSeconds } from "@/domain/time";
import type { Event } from "@/domain/types";

export default function EventsDatabasePage() {
  const {
    events,
    trashedEvents,
    users,
    snapshot,
    openCreateEventModal,
    restoreEvent,
    softDeleteEvent,
  } = useAppData();

  const [viewMode, setViewMode] = useState<"table" | "cards">("table");
  const [quickTimesMode, setQuickTimesMode] = useState(false);
  const [showTrash, setShowTrash] = useState(false);

  const [query, setQuery] = useState("");
  const [yearFilter, setYearFilter] = useState("all");
  const [discipline, setDiscipline] = useState("all");
  const [status, setStatus] = useState("all");
  const [athleteFilter, setAthleteFilter] = useState("all");
  const [onlyMissingResults, setOnlyMissingResults] = useState(false);

  const [quickTarget, setQuickTarget] = useState<{
    event: Event;
    target: ResultEditorTarget;
  } | null>(null);

  const individualResults = useMemo(
    () => (snapshot?.individualResults ?? []).filter((r) => !r.deletedAt),
    [snapshot],
  );
  const teamResults = useMemo(
    () => (snapshot?.teamResults ?? []).filter((r) => !r.deletedAt),
    [snapshot],
  );

  const years = useMemo(() => {
    const set = new Set(events.map((e) => e.seasonYear));
    return [...set].sort((a, b) => b - a);
  }, [events]);

  const sourceList = showTrash ? trashedEvents : events;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...sourceList]
      .filter((ev) => {
        if (yearFilter !== "all" && String(ev.seasonYear) !== yearFilter) return false;
        if (discipline !== "all" && ev.discipline !== discipline) return false;
        if (status !== "all" && ev.status !== status) return false;

        const evInd = individualResults.filter((r) => r.eventId === ev.id);
        const evTeam = teamResults.filter((r) => r.eventId === ev.id);

        if (athleteFilter !== "all") {
          const startedInd = evInd.some((r) => r.userId === athleteFilter && r.status !== "DNS");
          const startedTeam = evTeam.some(
            (tr) => tr.memberUserIds.includes(athleteFilter) && tr.status !== "DNS",
          );
          if (!startedInd && !startedTeam) return false;
        }

        if (onlyMissingResults && (evInd.length > 0 || evTeam.length > 0)) {
          return false;
        }

        if (
          q &&
          !ev.name.toLowerCase().includes(q) &&
          !ev.location.locality.toLowerCase().includes(q) &&
          !(ev.location.voivodeship ?? "").toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.startDate.localeCompare(a.startDate));
  }, [
    sourceList,
    yearFilter,
    discipline,
    status,
    athleteFilter,
    onlyMissingResults,
    query,
    individualResults,
    teamResults,
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight">Baza zawodów</h1>
          <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
            Wydarzenia: <strong>{events.length}</strong> • Kosz:{" "}
            <strong>{trashedEvents.length}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setQuickTimesMode((v) => !v)}
            className="inline-flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition"
            style={{
              borderColor: quickTimesMode ? "var(--brand-accent)" : "var(--border-strong)",
              backgroundColor: quickTimesMode ? "var(--brand-accent-soft)" : "var(--bg-surface)",
              color: quickTimesMode ? "var(--status-warning)" : "var(--text-primary)",
            }}
          >
            <Timer className="h-4 w-4" />
            {quickTimesMode ? "Zakończ szybkie czasy" : "Szybkie wpisywanie czasów"}
          </button>

          <button
            type="button"
            onClick={() => openCreateEventModal()}
            className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-95"
            style={{ backgroundColor: "var(--brand-forest)" }}
          >
            <Plus className="h-4 w-4" />
            Dodaj zawody
          </button>
        </div>
      </div>

      {/* Pasek wyszukiwania i filtrów */}
      <div
        className="space-y-3 rounded-2xl border p-4"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-64 flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
              style={{ color: "var(--text-muted)" }}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Szukaj po nazwie, miejscowości lub województwie..."
              className="w-full rounded-lg border py-2 pl-10 pr-4 text-sm"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "var(--border-strong)",
              }}
            />
          </div>

          <select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            aria-label="Filtruj po roku"
            className="rounded-lg border px-3 py-2 text-sm"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-strong)",
            }}
          >
            <option value="all">Wszystkie lata</option>
            {years.map((y) => (
              <option key={y} value={String(y)}>
                {y}
              </option>
            ))}
          </select>

          <select
            value={athleteFilter}
            onChange={(e) => setAthleteFilter(e.target.value)}
            aria-label="Filtruj po zawodniku"
            className="rounded-lg border px-3 py-2 text-sm"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-strong)",
            }}
          >
            <option value="all">Wszyscy zawodnicy</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.firstName}
              </option>
            ))}
          </select>

          <select
            value={discipline}
            onChange={(e) => setDiscipline(e.target.value)}
            aria-label="Filtruj po dyscyplinie"
            className="rounded-lg border px-3 py-2 text-sm"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-strong)",
            }}
          >
            <option value="all">Wszystkie dyscypliny</option>
            <option value="Marsz na orientację">Marsz na orientację</option>
            <option value="Bieg na orientację">Bieg na orientację</option>
            <option value="Bieg górski">Bieg górski</option>
            <option value="Bieg terenowy">Bieg terenowy</option>
            <option value="Rajd pieszy">Rajd pieszy</option>
            <option value="Inne">Inne</option>
          </select>

          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            aria-label="Filtruj po statusie"
            className="rounded-lg border px-3 py-2 text-sm"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-strong)",
            }}
          >
            <option value="all">Wszystkie statusy</option>
            <option value="planowane">Planowane</option>
            <option value="potwierdzone">Potwierdzone</option>
            <option value="zakończone">Zakończone</option>
            <option value="przełożone">Przełożone</option>
            <option value="odwołane">Odwołane</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={onlyMissingResults}
                onChange={(e) => setOnlyMissingResults(e.target.checked)}
                className="h-4 w-4 accent-[#1b4332]"
              />
              Tylko bez uzupełnionych wyników
            </label>

            <button
              type="button"
              onClick={() => setShowTrash((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-semibold"
              style={{
                borderColor: showTrash ? "var(--status-danger)" : "var(--border-subtle)",
                color: showTrash ? "var(--status-danger)" : "var(--text-secondary)",
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              {showTrash ? "Wróć do aktywnych" : `Pokaż kosz (${trashedEvents.length})`}
            </button>
          </div>

          <div
            className="flex rounded-lg border p-0.5"
            style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-app)" }}
          >
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold"
              style={{
                backgroundColor: viewMode === "table" ? "var(--brand-forest)" : "transparent",
                color: viewMode === "table" ? "#ffffff" : "var(--text-secondary)",
              }}
            >
              <List className="h-3.5 w-3.5" />
              Tabela
            </button>
            <button
              type="button"
              onClick={() => setViewMode("cards")}
              className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold"
              style={{
                backgroundColor: viewMode === "cards" ? "var(--brand-forest)" : "transparent",
                color: viewMode === "cards" ? "#ffffff" : "var(--text-secondary)",
              }}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Kafelki
            </button>
          </div>
        </div>
      </div>

      {/* Widok tabelaryczny lub kafelkowy */}
      {viewMode === "table" ? (
        <div
          className="overflow-x-auto rounded-2xl border"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <table className="w-full text-left text-sm">
            <thead
              className="border-b text-xs uppercase"
              style={{
                backgroundColor: "var(--bg-surface-muted)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <tr>
                <th className="px-4 py-3.5 font-semibold">Data</th>
                <th className="px-4 py-3.5 font-semibold">Nazwa</th>
                <th className="px-4 py-3.5 font-semibold">Lokalizacja</th>
                <th className="px-4 py-3.5 font-semibold">Dystans</th>
                <th className="px-4 py-3.5 font-semibold">
                  {quickTimesMode ? "Szybkie wpisywanie czasów" : "Wyniki i czasy"}
                </th>
                <th className="px-4 py-3.5 text-right font-semibold">Akcje</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: "var(--border-subtle)" }}>
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-10 text-center"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Brak zawodów spełniających wybrane kryteria.
                  </td>
                </tr>
              ) : (
                filtered.map((ev) => {
                  const evInd = individualResults.filter((r) => r.eventId === ev.id);
                  const evTeam = teamResults.filter((r) => r.eventId === ev.id);

                  return (
                    <tr key={ev.id}>
                      <td
                        className="px-4 py-3.5 font-mono text-xs"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {ev.datePrecision === "year" ? ev.seasonYear : ev.startDate}
                      </td>
                      <td className="px-4 py-3.5">
                        <Link href={`/zawody/${ev.id}`} className="font-semibold hover:underline">
                          {ev.name}
                        </Link>
                        <div className="text-xs" style={{ color: "var(--text-muted)" }}>
                          {ev.discipline} • {ev.format} • {ev.status}
                        </div>
                      </td>
                      <td className="px-4 py-3.5" style={{ color: "var(--text-secondary)" }}>
                        {ev.location.locality || "—"}
                        {ev.location.voivodeship ? ` (${ev.location.voivodeship})` : ""}
                      </td>
                      <td className="px-4 py-3.5 font-medium">
                        {formatDistanceKm(ev.nominalDistanceMeters, 0)}
                      </td>
                      <td className="px-4 py-3.5">
                        {quickTimesMode ? (
                          <div className="flex flex-wrap gap-1.5">
                            {users.map((u) => {
                              const existing = evInd.find((r) => r.userId === u.id);
                              return (
                                <button
                                  key={u.id}
                                  type="button"
                                  onClick={() =>
                                    setQuickTarget({
                                      event: ev,
                                      target: { kind: "individual", userId: u.id, existing },
                                    })
                                  }
                                  className="rounded-md border px-2 py-1 text-xs font-semibold transition hover:opacity-85"
                                  style={{
                                    borderColor: existing ? u.color : "var(--border-strong)",
                                    backgroundColor: existing ? u.color : "var(--bg-app)",
                                    color: existing ? "#ffffff" : "var(--text-primary)",
                                  }}
                                >
                                  {u.firstName}:{" "}
                                  {existing
                                    ? existing.status === "FIN"
                                      ? formatDurationSeconds(existing.officialTimeSeconds)
                                      : existing.status
                                    : "+ czas"}
                                </button>
                              );
                            })}
                            {ev.format === "drużynowe" && (
                              <button
                                type="button"
                                onClick={() =>
                                  setQuickTarget({
                                    event: ev,
                                    target: { kind: "team", existing: evTeam[0] },
                                  })
                                }
                                className="rounded-md border px-2 py-1 text-xs font-semibold"
                                style={{
                                  borderColor: "var(--brand-accent)",
                                  color: "var(--brand-accent)",
                                }}
                              >
                                {evTeam[0]
                                  ? `Drużyna: ${formatDurationSeconds(evTeam[0].officialTimeSeconds)}`
                                  : "+ Drużyna"}
                              </button>
                            )}
                          </div>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {evTeam.map((tr) => (
                              <span
                                key={tr.id}
                                className="rounded px-2 py-0.5 text-xs font-semibold"
                                style={{
                                  backgroundColor: "var(--brand-forest-soft)",
                                  color: "var(--brand-forest)",
                                }}
                              >
                                Drużyna: {formatDurationSeconds(tr.officialTimeSeconds)}
                                {tr.categoryId ? ` (${tr.categoryId})` : ""}
                              </span>
                            ))}
                            {evInd.map((r) => {
                              const ath = users.find((u) => u.id === r.userId);
                              return (
                                <span
                                  key={r.id}
                                  className="rounded border px-2 py-0.5 text-xs"
                                  style={{ borderColor: "var(--border-subtle)" }}
                                >
                                  {ath?.firstName}:{" "}
                                  {r.status === "FIN"
                                    ? formatDurationSeconds(r.officialTimeSeconds)
                                    : r.status}
                                  {r.categoryId ? ` • ${r.categoryId}` : ""}
                                </span>
                              );
                            })}
                            {evInd.length === 0 && evTeam.length === 0 && (
                              <span className="text-xs" style={{ color: "var(--text-muted)" }}>
                                Brak wyników
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          <Link
                            href={`/zawody/${ev.id}`}
                            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold hover:opacity-80"
                            style={{ borderColor: "var(--border-strong)" }}
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            Karta
                          </Link>
                          {showTrash ? (
                            <button
                              type="button"
                              onClick={() => void restoreEvent(ev.id)}
                              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-white"
                              style={{ backgroundColor: "var(--brand-forest)" }}
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              Przywróć
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void softDeleteEvent(ev.id)}
                              className="rounded-lg border p-1.5 hover:opacity-80"
                              style={{
                                borderColor: "var(--border-subtle)",
                                color: "var(--text-muted)",
                              }}
                              title="Przenieś do kosza"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-4">
          {filtered.map((ev) => (
            <Link
              key={ev.id}
              href={`/zawody/${ev.id}`}
              className="rounded-2xl border p-5 transition hover:opacity-90"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono" style={{ color: "var(--brand-accent)" }}>
                  {ev.datePrecision === "year" ? ev.seasonYear : ev.startDate}
                </span>
                <span className="capitalize" style={{ color: "var(--text-muted)" }}>
                  {ev.status}
                </span>
              </div>
              <h3 className="mt-1.5 text-base font-bold">{ev.name}</h3>
              <p className="mt-1 text-xs" style={{ color: "var(--text-secondary)" }}>
                {ev.location.locality || "Brak miejscowości"} • {ev.discipline} •{" "}
                {formatDistanceKm(ev.nominalDistanceMeters, 0)}
              </p>
            </Link>
          ))}
        </div>
      )}

      {quickTarget && (
        <ResultEditorModal
          event={quickTarget.event}
          target={quickTarget.target}
          onClose={() => setQuickTarget(null)}
        />
      )}
    </div>
  );
}
