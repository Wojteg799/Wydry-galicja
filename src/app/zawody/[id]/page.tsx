"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  MapPin,
  Plus,
  RotateCcw,
  Timer,
  Trash2,
  Trophy,
  Users,
} from "lucide-react";
import { useAppData } from "@/components/providers/AppDataProvider";
import { LazyEventsMap } from "@/components/map/LazyEventsMap";
import {
  ResultEditorModal,
  type ResultEditorTarget,
} from "@/components/results/ResultEditorModal";
import { generateEventIcs } from "@/domain/ics";
import {
  formatDistanceKm,
  formatDurationSeconds,
  formatPaceMinPerKm,
  formatSpeedKmh,
} from "@/domain/time";
import type { Event, ParticipationStatus } from "@/domain/types";

function calcPercentileBeaten(place: number | null | undefined, total: number | null | undefined): string {
  if (!place || !total || total <= 1 || place > total) return "—";
  const pct = ((total - place) / (total - 1)) * 100;
  return `${pct.toFixed(1).replace(".", ",")}%`;
}

function formatEventDateLabel(ev: Event): string {
  if (ev.datePrecision === "year") return `${ev.seasonYear} (znany tylko rok)`;
  if (ev.datePrecision === "month") return `${ev.startDate.slice(0, 7)} (znany miesiąc)`;
  return ev.endDate ? `${ev.startDate} – ${ev.endDate}` : ev.startDate;
}

export default function EventDetailsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const {
    snapshot,
    users,
    activeUserId,
    openEditEventModal,
    duplicateEvent,
    softDeleteEvent,
    restoreEvent,
    setParticipation,
    deleteIndividualResult,
    deleteTeamResult,
  } = useAppData();

  const [resultTarget, setResultTarget] = useState<ResultEditorTarget | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const event = useMemo(
    () => (snapshot?.events ?? []).find((e) => e.id === params.id) ?? null,
    [snapshot, params.id],
  );

  const participations = useMemo(
    () =>
      (snapshot?.participations ?? []).filter(
        (p) => p.eventId === params.id && !p.deletedAt,
      ),
    [snapshot, params.id],
  );

  const individualResults = useMemo(
    () =>
      (snapshot?.individualResults ?? []).filter(
        (r) => r.eventId === params.id && !r.deletedAt,
      ),
    [snapshot, params.id],
  );

  const teamResults = useMemo(
    () =>
      (snapshot?.teamResults ?? []).filter(
        (r) => r.eventId === params.id && !r.deletedAt,
      ),
    [snapshot, params.id],
  );

  const relatedEditions = useMemo(() => {
    if (!event || !snapshot) return [];
    const baseName = event.name.split("—")[0].trim().toLowerCase();
    return snapshot.events
      .filter(
        (e) =>
          !e.deletedAt &&
          e.id !== event.id &&
          ((event.seriesName && e.seriesName === event.seriesName) ||
            e.name.toLowerCase().includes(baseName)),
      )
      .sort((a, b) => b.startDate.localeCompare(a.startDate))
      .slice(0, 6);
  }, [event, snapshot]);

  if (!event) {
    return (
      <div
        className="rounded-2xl border p-8 text-center"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <h1 className="text-xl font-bold">Nie znaleziono takiego wydarzenia</h1>
        <p className="mt-2 text-sm" style={{ color: "var(--text-secondary)" }}>
          Wydarzenie mogło zostać usunięte lub link jest nieaktualny.
        </p>
        <Link
          href="/zawody"
          className="mt-4 inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-white"
          style={{ backgroundColor: "var(--brand-forest)" }}
        >
          <ArrowLeft className="h-4 w-4" />
          Powrót do bazy zawodów
        </Link>
      </div>
    );
  }

  const handleDuplicate = async () => {
    setBusyAction("duplicate");
    try {
      const created = await duplicateEvent(event.id);
      router.push(`/zawody/${created.id}`);
    } finally {
      setBusyAction(null);
    }
  };

  const handleSoftDelete = async () => {
    setBusyAction("delete");
    try {
      await softDeleteEvent(event.id);
    } finally {
      setBusyAction(null);
    }
  };

  const handleRestore = async () => {
    setBusyAction("restore");
    try {
      await restoreEvent(event.id);
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportIcs = () => {
    const content = generateEventIcs(event);
    const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${event.startDate}-${event.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Górny pasek powrotu i akcji */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link
          href="/zawody"
          className="inline-flex items-center gap-2 text-sm font-semibold hover:underline"
          style={{ color: "var(--text-secondary)" }}
        >
          <ArrowLeft className="h-4 w-4" />
          Powrót do bazy zawodów
        </Link>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => openEditEventModal(event)}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold transition hover:opacity-80"
            style={{ borderColor: "var(--border-strong)" }}
          >
            <Edit3 className="h-4 w-4" />
            Edytuj dane
          </button>

          <button
            type="button"
            onClick={() => void handleDuplicate()}
            disabled={busyAction !== null}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold transition hover:opacity-80"
            style={{ borderColor: "var(--border-strong)" }}
          >
            <Copy className="h-4 w-4" />
            Duplikuj kolejną edycję
          </button>

          <button
            type="button"
            onClick={handleExportIcs}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold transition hover:opacity-80"
            style={{ borderColor: "var(--border-strong)" }}
          >
            <Download className="h-4 w-4" />
            Eksport .ICS
          </button>

          <Link
            href={`/trasy?eventId=${event.id}`}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold transition hover:opacity-80"
            style={{
              borderColor: "var(--brand-forest)",
              color: "var(--brand-forest)",
            }}
          >
            Trasy GPS / GPX
          </Link>

          {event.deletedAt ? (
            <button
              type="button"
              onClick={() => void handleRestore()}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-white"
              style={{ backgroundColor: "var(--brand-forest)" }}
            >
              <RotateCcw className="h-4 w-4" />
              Przywróć z kosza
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleSoftDelete()}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold transition hover:opacity-80"
              style={{
                borderColor: "var(--status-danger)",
                color: "var(--status-danger)",
              }}
            >
              <Trash2 className="h-4 w-4" />
              Przenieś do kosza
            </button>
          )}
        </div>
      </div>

      {event.deletedAt && (
        <div
          className="rounded-xl border px-4 py-3 text-sm font-medium"
          style={{
            backgroundColor: "var(--status-danger-soft)",
            borderColor: "var(--status-danger)",
            color: "var(--status-danger)",
          }}
        >
          To wydarzenie znajduje się w koszu. Możesz je przywrócić przyciskiem powyżej.
        </div>
      )}

      {/* Karta nagłówkowa wydarzenia */}
      <section
        className="rounded-2xl border p-6"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="rounded-full px-3 py-1 text-xs font-semibold capitalize"
                style={{
                  backgroundColor: "var(--brand-forest-soft)",
                  color: "var(--brand-forest)",
                }}
              >
                {event.status}
              </span>
              <span
                className="rounded-full px-3 py-1 text-xs font-semibold"
                style={{
                  backgroundColor: "var(--bg-surface-muted)",
                  color: "var(--text-secondary)",
                }}
              >
                {event.discipline} • {event.format}
              </span>
              {event.seriesName && (
                <span
                  className="rounded-full px-3 py-1 text-xs font-semibold"
                  style={{
                    backgroundColor: "var(--brand-accent-soft)",
                    color: "var(--status-warning)",
                  }}
                >
                  {event.seriesName}
                </span>
              )}
            </div>

            <h1 className="text-2xl font-bold tracking-tight">
              {event.name} {event.edition ? `(${event.edition})` : ""}
            </h1>

            <div
              className="flex flex-wrap items-center gap-6 text-sm"
              style={{ color: "var(--text-secondary)" }}
            >
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-4 w-4" />
                <strong>{formatEventDateLabel(event)}</strong>
                {event.startTime ? ` • start ${event.startTime}` : ""}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4" />
                {event.location.locality || "Nie podano miejscowości"}
                {event.location.voivodeship ? `, ${event.location.voivodeship}` : ""} (
                {event.location.country})
              </span>
            </div>

            <div className="pt-1 text-xs" style={{ color: "var(--text-muted)" }}>
              Dodał:{" "}
              <strong>
                {users.find((u) => u.id === event.createdBy)?.firstName ?? event.createdBy}
              </strong>{" "}
              • Ostatnia edycja:{" "}
              <strong>
                {users.find((u) => u.id === event.updatedBy)?.firstName ?? event.updatedBy}
              </strong>{" "}
              ({new Date(event.updatedAt).toLocaleString("pl-PL")}) • wersja {event.version}
            </div>
          </div>

          {/* Parametry nominalne */}
          <div className="grid grid-cols-3 gap-3">
            <div
              className="rounded-xl px-4 py-2.5 text-center"
              style={{ backgroundColor: "var(--bg-surface-muted)" }}
            >
              <div className="text-xs" style={{ color: "var(--text-muted)" }}>
                Dystans trasy
              </div>
              <div className="mt-0.5 text-lg font-bold">
                {formatDistanceKm(event.nominalDistanceMeters, 1)}
              </div>
            </div>
            <div
              className="rounded-xl px-4 py-2.5 text-center"
              style={{ backgroundColor: "var(--bg-surface-muted)" }}
            >
              <div className="text-xs" style={{ color: "var(--text-muted)" }}>
                Przewyższenie
              </div>
              <div className="mt-0.5 text-lg font-bold">
                {event.elevationGainMeters !== null && event.elevationGainMeters !== undefined
                  ? `${event.elevationGainMeters} m`
                  : "—"}
              </div>
            </div>
            <div
              className="rounded-xl px-4 py-2.5 text-center"
              style={{ backgroundColor: "var(--bg-surface-muted)" }}
            >
              <div className="text-xs" style={{ color: "var(--text-muted)" }}>
                Uczestników
              </div>
              <div className="mt-0.5 text-lg font-bold">{event.participantsTotal ?? "—"}</div>
            </div>
          </div>
        </div>

        {(event.websiteUrl || event.resultsUrl || event.notes || event.logistics?.meetingPlace) && (
          <div
            className="mt-5 grid grid-cols-2 gap-4 border-t pt-4 text-sm"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div className="space-y-1">
              <div className="text-xs font-semibold uppercase" style={{ color: "var(--text-muted)" }}>
                Organizacja i logistyka
              </div>
              {event.organizer && <div>Organizator: {event.organizer}</div>}
              {event.logistics?.departureTime && (
                <div>Wyjazd: {event.logistics.departureTime}</div>
              )}
              {event.logistics?.meetingPlace && (
                <div>Miejsce zbiórki: {event.logistics.meetingPlace}</div>
              )}
              {event.logistics?.entryFeePln !== null &&
                event.logistics?.entryFeePln !== undefined && (
                  <div>Wpisowe: {event.logistics.entryFeePln} zł</div>
                )}
            </div>
            <div className="space-y-1">
              <div className="text-xs font-semibold uppercase" style={{ color: "var(--text-muted)" }}>
                Linki i notatki
              </div>
              {event.notes && <p style={{ color: "var(--text-secondary)" }}>{event.notes}</p>}
              <div className="flex flex-wrap gap-3 pt-1">
                {event.websiteUrl && (
                  <a
                    href={event.websiteUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-semibold hover:underline"
                    style={{ color: "var(--brand-forest)" }}
                  >
                    Strona zawodów <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
                {event.resultsUrl && (
                  <a
                    href={event.resultsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-semibold hover:underline"
                    style={{ color: "var(--brand-accent)" }}
                  >
                    Oficjalne wyniki <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Deklaracje uczestnictwa */}
      <section
        className="rounded-2xl border p-6"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <h2 className="mb-4 text-lg font-bold">
          Deklaracje udziału (
          {users.length > 0 ? users.map((u) => u.firstName).join(", ") : "Drużyna"})
        </h2>
        <div className="grid grid-cols-3 gap-4">
          {users.map((u) => {
            const current =
              participations.find((p) => p.userId === u.id)?.status ?? "nie_wiem";
            return (
              <div
                key={u.id}
                className="flex items-center justify-between rounded-xl border p-3.5"
                style={{
                  borderColor: u.id === activeUserId ? u.color : "var(--border-subtle)",
                  backgroundColor: "var(--bg-app)",
                }}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className="inline-block h-3 w-3 rounded-full"
                    style={{ backgroundColor: u.color }}
                  />
                  <span className="font-semibold">{u.firstName}</span>
                </div>
                <div className="flex gap-1">
                  {(["jade", "nie_wiem", "nie_jade"] as ParticipationStatus[]).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => void setParticipation(event.id, u.id, opt)}
                      className="rounded-md border px-2.5 py-1 text-xs font-semibold transition"
                      style={{
                        borderColor:
                          current === opt ? "var(--brand-forest)" : "var(--border-subtle)",
                        backgroundColor:
                          current === opt ? "var(--brand-forest)" : "var(--bg-surface)",
                        color: current === opt ? "#ffffff" : "var(--text-secondary)",
                      }}
                    >
                      {opt === "jade" ? "Jadę" : opt === "nie_jade" ? "Nie" : "?"}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Lokalizacja na mapie */}
      {event.location.latitude !== null &&
        event.location.latitude !== undefined &&
        event.location.longitude !== null &&
        event.location.longitude !== undefined && (
          <section
            className="rounded-2xl border p-6"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-bold">Lokalizacja na mapie</h2>
              <Link
                href="/mapa"
                className="text-xs font-semibold hover:underline"
                style={{ color: "var(--brand-forest)" }}
              >
                Zobacz wszystkie zawody na mapie →
              </Link>
            </div>
            <LazyEventsMap
              heightClassName="h-64"
              enableClustering={false}
              users={users}
              items={[
                {
                  event,
                  lat: event.location.latitude,
                  lon: event.location.longitude,
                  isUpcoming: event.status === "planowane" || event.status === "potwierdzone",
                  hasPodium: false,
                  individualResults,
                  teamResults,
                },
              ]}
            />
          </section>
        )}

      {/* WYNIKI INDYWIDUALNE I CZASY BIEGÓW */}
      <section
        className="rounded-2xl border p-6"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Timer className="h-5 w-5" style={{ color: "var(--brand-accent)" }} />
            <h2 className="text-lg font-bold">Wyniki indywidualne i czasy zawodników</h2>
          </div>
          <span className="text-xs" style={{ color: "var(--text-muted)" }}>
            Czasy zapisywane w sekundach • wyświetlane jako GG:MM:SS (również &gt; 24 h)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr
                className="border-b text-xs uppercase"
                style={{ borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}
              >
                <th className="pb-3 font-semibold">Zawodnik</th>
                <th className="pb-3 font-semibold">Kategoria</th>
                <th className="pb-3 font-semibold">Status</th>
                <th className="pb-3 font-semibold">Czas (GG:MM:SS)</th>
                <th className="pb-3 font-semibold">Dystans</th>
                <th className="pb-3 font-semibold">Tempo / Prędkość</th>
                <th className="pb-3 font-semibold">OPEN / W kat.</th>
                <th className="pb-3 font-semibold text-right">Akcje</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: "var(--border-subtle)" }}>
              {users.map((u) => {
                const res = individualResults.find((r) => r.userId === u.id);
                const distForPace = res?.actualDistanceMeters ?? event.nominalDistanceMeters;
                const categoryLabel = res?.categoryId
                  ? event.categories.find((c) => c.id === res.categoryId)?.name ?? res.categoryId
                  : null;
                return (
                  <tr key={u.id}>
                    <td className="py-4 font-semibold">
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="inline-block h-3 w-3 rounded-full"
                          style={{ backgroundColor: u.color }}
                        />
                        {u.firstName}
                      </span>
                    </td>
                    <td className="py-4">
                      {categoryLabel ? (
                        <span
                          className="rounded-md border px-2 py-0.5 text-xs font-semibold"
                          style={{
                            borderColor: "var(--border-subtle)",
                            backgroundColor: "var(--bg-app)",
                          }}
                        >
                          {categoryLabel}
                        </span>
                      ) : (
                        <span style={{ color: "var(--text-muted)" }}>—</span>
                      )}
                    </td>
                    <td className="py-4">
                      {res ? (
                        <span
                          className="rounded-md px-2 py-0.5 text-xs font-bold"
                          style={{
                            backgroundColor:
                              res.status === "FIN"
                                ? "var(--status-success-soft)"
                                : "var(--status-warning-soft)",
                            color:
                              res.status === "FIN"
                                ? "var(--status-success)"
                                : "var(--status-warning)",
                          }}
                        >
                          {res.status}
                        </span>
                      ) : (
                        <span style={{ color: "var(--text-muted)" }}>Brak wpisu</span>
                      )}
                    </td>
                    <td className="py-4 font-mono text-base font-bold">
                      {res ? formatDurationSeconds(res.officialTimeSeconds) : "—"}
                    </td>
                    <td className="py-4">
                      {res?.actualDistanceMeters
                        ? formatDistanceKm(res.actualDistanceMeters, 1)
                        : "—"}
                    </td>
                    <td className="py-4 text-xs" style={{ color: "var(--text-secondary)" }}>
                      {res && res.status !== "DNS"
                        ? `${formatPaceMinPerKm(distForPace, res.officialTimeSeconds)} • ${formatSpeedKmh(distForPace, res.officialTimeSeconds)}`
                        : "—"}
                    </td>
                    <td className="py-4">
                      {res?.placeOpen ? (
                        <div>
                          <span>
                            <strong>{res.placeOpen}.</strong>
                            {res.totalClassifiedOpen ? ` / ${res.totalClassifiedOpen}` : ""}{" "}
                            <span className="text-xs" style={{ color: "var(--text-muted)" }}>
                              ({calcPercentileBeaten(res.placeOpen, res.totalClassifiedOpen)})
                            </span>
                          </span>
                          {res.placeCategory ? (
                            <div className="text-xs" style={{ color: "var(--text-secondary)" }}>
                              Kat.: {res.placeCategory}.
                              {res.totalInCategory ? ` / ${res.totalInCategory}` : ""}
                            </div>
                          ) : null}
                        </div>
                      ) : res?.placeCategory ? (
                        <span className="text-xs">
                          Kat.: <strong>{res.placeCategory}.</strong>
                          {res.totalInCategory ? ` / ${res.totalInCategory}` : ""}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="py-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setResultTarget({ kind: "individual", userId: u.id, existing: res })
                          }
                          className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold text-white"
                          style={{ backgroundColor: "var(--brand-forest)" }}
                        >
                          {res ? (
                            <>
                              <Edit3 className="h-3.5 w-3.5" />
                              Edytuj czas
                            </>
                          ) : (
                            <>
                              <Plus className="h-3.5 w-3.5" />
                              Wpisz czas
                            </>
                          )}
                        </button>
                        {res && (
                          <button
                            type="button"
                            onClick={() => void deleteIndividualResult(res.id)}
                            className="rounded-lg border p-1.5 text-xs hover:opacity-80"
                            style={{
                              borderColor: "var(--border-subtle)",
                              color: "var(--status-danger)",
                            }}
                            title="Usuń wynik"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* WYNIK DRUŻYNOWY */}
      <section
        className="rounded-2xl border p-6"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Users className="h-5 w-5" style={{ color: "var(--brand-forest)" }} />
            <h2 className="text-lg font-bold">Wynik drużynowy</h2>
          </div>

          <button
            type="button"
            onClick={() => setResultTarget({ kind: "team", existing: teamResults[0] })}
            className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-white"
            style={{ backgroundColor: "var(--brand-accent)" }}
          >
            {teamResults[0] ? (
              <>
                <Edit3 className="h-3.5 w-3.5" />
                Edytuj wynik drużyny
              </>
            ) : (
              <>
                <Plus className="h-3.5 w-3.5" />
                Dodaj wynik drużyny
              </>
            )}
          </button>
        </div>

        {teamResults.length === 0 ? (
          <p className="text-sm" style={{ color: "var(--text-muted)" }}>
            Brak wspólnego wyniku drużynowego dla tego wydarzenia. Jeśli startowaliście jako zespół,
            zapisz wspólny czas tutaj (w statystykach nie zostanie zduplikowany jako 3 osobne
            osiągnięcia).
          </p>
        ) : (
          <div className="space-y-3">
            {teamResults.map((tr) => {
              const memberNames = tr.memberUserIds
                .map((id) => users.find((u) => u.id === id)?.firstName ?? id)
                .join(", ");
              return (
                <div
                  key={tr.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-xl border p-4"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-app)",
                  }}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Trophy className="h-4 w-4" style={{ color: "var(--brand-accent)" }} />
                      <span className="font-bold">{tr.teamName || "Wydry Galicja"}</span>
                      {tr.categoryId && (
                        <span
                          className="rounded border px-2 py-0.5 text-xs font-semibold"
                          style={{ borderColor: "var(--border-subtle)" }}
                        >
                          {event.categories.find((c) => c.id === tr.categoryId)?.name ??
                            tr.categoryId}
                        </span>
                      )}
                      <span className="text-xs font-semibold">({tr.status})</span>
                    </div>
                    <div className="text-sm" style={{ color: "var(--text-secondary)" }}>
                      Skład: <strong>{memberNames}</strong>
                    </div>
                  </div>

                  <div className="flex items-center gap-6">
                    <div>
                      <div className="text-xs" style={{ color: "var(--text-muted)" }}>
                        Czas drużyny
                      </div>
                      <div className="font-mono text-lg font-bold">
                        {formatDurationSeconds(tr.officialTimeSeconds)}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs" style={{ color: "var(--text-muted)" }}>
                        Miejsce
                      </div>
                      <div className="text-lg font-bold">
                        {tr.placeTeam ? `${tr.placeTeam}.` : "—"}
                        {tr.totalTeams ? ` / ${tr.totalTeams}` : ""}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs" style={{ color: "var(--text-muted)" }}>
                        Dystans
                      </div>
                      <div className="text-lg font-bold">
                        {formatDistanceKm(tr.actualDistanceMeters, 1)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void deleteTeamResult(tr.id)}
                      className="rounded-lg border p-2 hover:opacity-80"
                      style={{
                        borderColor: "var(--border-subtle)",
                        color: "var(--status-danger)",
                      }}
                      title="Usuń wynik drużynowy"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Historia poprzednich/innych edycji */}
      {relatedEditions.length > 0 && (
        <section
          className="rounded-2xl border p-6"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <h2 className="mb-3 text-lg font-bold">Inne edycje tych samych zawodów lub cyklu</h2>
          <div className="grid grid-cols-3 gap-3">
            {relatedEditions.map((rel) => (
              <Link
                key={rel.id}
                href={`/zawody/${rel.id}`}
                className="rounded-xl border p-3.5 transition hover:opacity-85"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-app)",
                }}
              >
                <div className="font-mono text-xs" style={{ color: "var(--text-muted)" }}>
                  {rel.startDate}
                </div>
                <div className="mt-0.5 font-semibold">{rel.name}</div>
                <div className="mt-1 text-xs" style={{ color: "var(--text-secondary)" }}>
                  {rel.location.locality} • {formatDistanceKm(rel.nominalDistanceMeters, 0)}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <ResultEditorModal
        event={event}
        target={resultTarget}
        onClose={() => setResultTarget(null)}
      />
    </div>
  );
}
