"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  addMonths,
  addWeeks,
  addYears,
  eachDayOfInterval,
  eachMonthOfInterval,
  endOfMonth,
  endOfWeek,
  endOfYear,
  format,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
  startOfYear,
  subMonths,
  subWeeks,
  subYears,
} from "date-fns";
import { pl } from "date-fns/locale";
import { ChevronLeft, ChevronRight, CalendarPlus, MapPin, Download, ExternalLink } from "lucide-react";
import { useAppData } from "@/components/providers/AppDataProvider";
import { generateEventIcs } from "@/domain/ics";
import { formatDistanceKm } from "@/domain/time";
import type { Event, ParticipationStatus } from "@/domain/types";
import { cn } from "@/lib/utils";

type CalendarView = "month" | "week" | "list" | "year";

const WEEKDAYS = ["Pon", "Wt", "Śr", "Czw", "Pt", "Sob", "Nd"];

const STATUS_BADGE: Record<string, { bg: string; fg: string }> = {
  potwierdzone: { bg: "var(--status-success-soft)", fg: "var(--status-success)" },
  planowane: { bg: "var(--status-info-soft)", fg: "var(--status-info)" },
  zakończone: { bg: "var(--bg-surface-muted)", fg: "var(--text-secondary)" },
  odwołane: { bg: "var(--status-danger-soft)", fg: "var(--status-danger)" },
  przełożone: { bg: "var(--status-warning-soft)", fg: "var(--status-warning)" },
};

export function LightweightCalendar() {
  const { events, users, snapshot, activeUserId, setParticipation, openCreateEventModal } =
    useAppData();

  const [cursorDate, setCursorDate] = useState<Date>(() => new Date());
  const [view, setView] = useState<CalendarView>("month");
  const [selectedEventId, setSelectedEventId] = useState<string | null>(events[0]?.id ?? null);
  const [selectedDayIso, setSelectedDayIso] = useState<string | null>(null);
  const [disciplineFilter, setDisciplineFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const participations = useMemo(
    () => (snapshot?.participations ?? []).filter((p) => !p.deletedAt),
    [snapshot],
  );

  const filteredEvents = useMemo(() => {
    return events.filter((ev) => {
      if (ev.datePrecision !== "day") return false;
      if (disciplineFilter !== "all" && ev.discipline !== disciplineFilter) return false;
      if (statusFilter !== "all" && ev.status !== statusFilter) return false;
      return true;
    });
  }, [events, disciplineFilter, statusFilter]);

  const selectedEvent = events.find((e) => e.id === selectedEventId) ?? null;

  const eventsOnDay = (day: Date): Event[] => {
    const dayIso = format(day, "yyyy-MM-dd");
    return filteredEvents.filter((ev) => {
      const end = ev.endDate ?? ev.startDate;
      return dayIso >= ev.startDate && dayIso <= end;
    });
  };

  const handlePrev = () => {
    if (view === "month") setCursorDate((d) => subMonths(d, 1));
    else if (view === "week") setCursorDate((d) => subWeeks(d, 1));
    else setCursorDate((d) => subYears(d, 1));
  };

  const handleNext = () => {
    if (view === "month") setCursorDate((d) => addMonths(d, 1));
    else if (view === "week") setCursorDate((d) => addWeeks(d, 1));
    else setCursorDate((d) => addYears(d, 1));
  };

  const monthDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(cursorDate), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(cursorDate), { weekStartsOn: 1 });
    return eachDayOfInterval({ start, end });
  }, [cursorDate]);

  const weekDays = useMemo(() => {
    const start = startOfWeek(cursorDate, { weekStartsOn: 1 });
    const end = endOfWeek(cursorDate, { weekStartsOn: 1 });
    return eachDayOfInterval({ start, end });
  }, [cursorDate]);

  const yearMonths = useMemo(() => {
    return eachMonthOfInterval({
      start: startOfYear(cursorDate),
      end: endOfYear(cursorDate),
    });
  }, [cursorDate]);

  const sortedEvents = useMemo(
    () => [...filteredEvents].sort((a, b) => a.startDate.localeCompare(b.startDate)),
    [filteredEvents],
  );

  const headerLabel = useMemo(() => {
    if (view === "month") return format(cursorDate, "LLLL yyyy", { locale: pl });
    if (view === "week") {
      const s = startOfWeek(cursorDate, { weekStartsOn: 1 });
      const e = endOfWeek(cursorDate, { weekStartsOn: 1 });
      return `${format(s, "d MMM", { locale: pl })} – ${format(e, "d MMM yyyy", { locale: pl })}`;
    }
    return format(cursorDate, "yyyy");
  }, [cursorDate, view]);

  const getPartStatus = (eventId: string, userId: string): ParticipationStatus => {
    return (
      participations.find((p) => p.eventId === eventId && p.userId === userId)?.status ?? "nie_wiem"
    );
  };

  const handleExportIcs = (ev: Event) => {
    const content = generateEventIcs(ev);
    const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${ev.startDate}-${ev.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight">
            Kalendarz zawodów
          </h1>
        </div>

        <button
          type="button"
          onClick={() => openCreateEventModal(selectedDayIso ?? undefined)}
          className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-95"
          style={{ backgroundColor: "var(--brand-forest)" }}
        >
          <CalendarPlus className="h-4 w-4" />
          Dodaj zawody
        </button>
      </div>

      {/* Pasek narzędzi kalendarza + filtry */}
      <div
        className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border px-5 py-3.5"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePrev}
            className="rounded-lg border p-2 transition hover:opacity-80"
            style={{ borderColor: "var(--border-strong)" }}
            aria-label="Poprzedni okres"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setCursorDate(new Date())}
            className="rounded-lg border px-3 py-1.5 text-sm font-semibold transition hover:opacity-80"
            style={{ borderColor: "var(--border-strong)" }}
          >
            Dziś
          </button>
          <button
            type="button"
            onClick={handleNext}
            className="rounded-lg border p-2 transition hover:opacity-80"
            style={{ borderColor: "var(--border-strong)" }}
            aria-label="Następny okres"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <h2 className="ml-3 text-lg font-bold capitalize">{headerLabel}</h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={disciplineFilter}
            onChange={(e) => setDisciplineFilter(e.target.value)}
            aria-label="Filtruj dyscyplinę"
            className="rounded-lg border px-3 py-1.5 text-xs font-medium"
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
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filtruj status"
            className="rounded-lg border px-3 py-1.5 text-xs font-medium"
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

          <div
            className="flex rounded-lg border p-1"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {(
              [
                ["month", "Miesiąc"],
                ["week", "Tydzień"],
                ["list", "Lista"],
                ["year", "Rok"],
              ] as [CalendarView, string][]
            ).map(([v, label]) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className="rounded-md px-3 py-1 text-xs font-semibold transition"
                style={{
                  backgroundColor: view === v ? "var(--brand-forest)" : "transparent",
                  color: view === v ? "#ffffff" : "var(--text-secondary)",
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Główny układ: Kalendarz + Prawy panel szczegółów */}
      <div className="grid grid-cols-12 gap-6">
        <div className="col-span-8">
          {view === "month" && (
            <div
              className="overflow-hidden rounded-2xl border"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div
                className="grid grid-cols-7 border-b text-center text-xs font-semibold uppercase"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-surface-muted)",
                  color: "var(--text-secondary)",
                }}
              >
                {WEEKDAYS.map((dayName) => (
                  <div key={dayName} className="py-2.5">
                    {dayName}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7">
                {monthDays.map((day) => {
                  const dayIso = format(day, "yyyy-MM-dd");
                  const inMonth = isSameMonth(day, cursorDate);
                  const isToday = isSameDay(day, new Date());
                  const dayEvents = eventsOnDay(day);

                  return (
                    <div
                      key={dayIso}
                      onClick={() => setSelectedDayIso(dayIso)}
                      className={cn(
                        "min-h-28 cursor-pointer border-b border-r p-2 transition",
                        !inMonth && "opacity-45",
                      )}
                      style={{
                        borderColor: "var(--border-subtle)",
                        backgroundColor:
                          selectedDayIso === dayIso ? "var(--brand-forest-soft)" : undefined,
                      }}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={cn(
                            "inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold",
                            isToday && "text-white",
                          )}
                          style={{
                            backgroundColor: isToday ? "var(--brand-accent)" : undefined,
                          }}
                        >
                          {format(day, "d")}
                        </span>
                        {selectedDayIso === dayIso && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openCreateEventModal(dayIso);
                            }}
                            className="rounded px-1.5 py-0.5 text-[11px] font-semibold text-white"
                            style={{ backgroundColor: "var(--brand-forest)" }}
                          >
                            + Dodaj
                          </button>
                        )}
                      </div>

                      <div className="mt-1.5 space-y-1">
                        {dayEvents.map((ev) => {
                          const badge = STATUS_BADGE[ev.status] ?? STATUS_BADGE.planowane;
                          return (
                            <button
                              key={ev.id}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedEventId(ev.id);
                              }}
                              className="block w-full truncate rounded px-2 py-1 text-left text-xs font-semibold transition hover:opacity-85"
                              style={{ backgroundColor: badge.bg, color: badge.fg }}
                              title={ev.name}
                            >
                              {ev.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {view === "week" && (
            <div
              className="grid grid-cols-7 overflow-hidden rounded-2xl border"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {weekDays.map((day) => {
                const dayIso = format(day, "yyyy-MM-dd");
                const dayEvents = eventsOnDay(day);
                return (
                  <div
                    key={dayIso}
                    className="min-h-72 border-r p-3 last:border-r-0"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <div
                      className="mb-3 flex items-center justify-between border-b pb-2"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      <span
                        className="text-xs font-semibold uppercase"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {format(day, "EEE", { locale: pl })}
                      </span>
                      <span className="text-sm font-bold">{format(day, "d.MM")}</span>
                    </div>
                    <div className="space-y-2">
                      {dayEvents.map((ev) => (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => setSelectedEventId(ev.id)}
                          className="w-full rounded-lg border p-2 text-left text-xs font-semibold"
                          style={{
                            borderColor: "var(--border-strong)",
                            backgroundColor: "var(--bg-app)",
                          }}
                        >
                          <div>{ev.name}</div>
                          <div className="mt-1 font-normal" style={{ color: "var(--text-muted)" }}>
                            {ev.location.locality || "—"}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {view === "list" && (
            <div
              className="divide-y rounded-2xl border"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {sortedEvents.map((ev) => {
                const badge = STATUS_BADGE[ev.status] ?? STATUS_BADGE.planowane;
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => setSelectedEventId(ev.id)}
                    className="flex w-full items-center justify-between px-5 py-4 text-left transition hover:opacity-85"
                  >
                    <div>
                      <div className="font-mono text-xs" style={{ color: "var(--text-muted)" }}>
                        {ev.startDate}
                        {ev.endDate ? ` → ${ev.endDate}` : ""}
                      </div>
                      <div className="mt-0.5 text-base font-semibold">{ev.name}</div>
                      <div className="text-xs" style={{ color: "var(--text-secondary)" }}>
                        {ev.location.locality || "Brak miejscowości"} • {ev.discipline} •{" "}
                        {formatDistanceKm(ev.nominalDistanceMeters, 0)}
                      </div>
                    </div>
                    <span
                      className="rounded-full px-3 py-1 text-xs font-semibold capitalize"
                      style={{ backgroundColor: badge.bg, color: badge.fg }}
                    >
                      {ev.status}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {view === "year" && (
            <div className="grid grid-cols-3 gap-4">
              {yearMonths.map((month) => {
                const count = filteredEvents.filter((ev) =>
                  isSameMonth(parseISO(ev.startDate), month),
                ).length;
                return (
                  <button
                    key={month.toISOString()}
                    type="button"
                    onClick={() => {
                      setCursorDate(month);
                      setView("month");
                    }}
                    className="rounded-2xl border p-4 text-left transition hover:opacity-85"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <div className="text-base font-bold capitalize">
                      {format(month, "LLLL", { locale: pl })}
                    </div>
                    <div className="mt-1 text-sm" style={{ color: "var(--text-secondary)" }}>
                      {count === 0 ? "Brak wydarzeń" : `Wydarzenia: ${count}`}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <aside
          className="col-span-4 h-fit rounded-2xl border p-6"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {selectedEvent ? (
            <div className="space-y-4">
              <div
                className="text-xs font-semibold uppercase tracking-wide"
                style={{ color: "var(--text-muted)" }}
              >
                Szczegóły wybranego wydarzenia
              </div>
              <h3 className="text-xl font-bold">{selectedEvent.name}</h3>
              <div className="space-y-1.5 text-sm" style={{ color: "var(--text-secondary)" }}>
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4" />
                  {selectedEvent.location.locality || "Brak miejscowości"}
                  {selectedEvent.location.voivodeship
                    ? ` (${selectedEvent.location.voivodeship})`
                    : ""}
                </div>
                <div>
                  Termin:{" "}
                  <strong>
                    {selectedEvent.startDate}
                    {selectedEvent.endDate ? ` – ${selectedEvent.endDate}` : ""}
                  </strong>
                </div>
                <div>
                  Dyscyplina: <strong>{selectedEvent.discipline}</strong>
                </div>
                <div>
                  Dystans: <strong>{formatDistanceKm(selectedEvent.nominalDistanceMeters, 0)}</strong>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Link
                  href={`/zawody/${selectedEvent.id}`}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-white"
                  style={{ backgroundColor: "var(--brand-forest)" }}
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Otwórz kartę i wyniki
                </Link>
                <button
                  type="button"
                  onClick={() => handleExportIcs(selectedEvent)}
                  className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold"
                  style={{ borderColor: "var(--border-strong)" }}
                >
                  <Download className="h-3.5 w-3.5" />
                  Eksport .ICS
                </button>
              </div>

              <div className="border-t pt-4" style={{ borderColor: "var(--border-subtle)" }}>
                <div
                  className="mb-2 text-xs font-semibold uppercase"
                  style={{ color: "var(--text-muted)" }}
                >
                  Udział drużyny
                </div>
                <div className="space-y-2">
                  {users.map((u) => {
                    const st = getPartStatus(selectedEvent.id, u.id);
                    return (
                      <div key={u.id} className="flex items-center justify-between text-sm">
                        <span className="font-medium">{u.firstName}</span>
                        {u.id === activeUserId ? (
                          <div className="flex gap-1">
                            {(["jade", "nie_wiem", "nie_jade"] as ParticipationStatus[]).map(
                              (opt) => (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() =>
                                    void setParticipation(selectedEvent.id, u.id, opt)
                                  }
                                  className="rounded border px-2 py-0.5 text-xs font-semibold"
                                  style={{
                                    borderColor:
                                      st === opt ? "var(--brand-forest)" : "var(--border-subtle)",
                                    backgroundColor:
                                      st === opt ? "var(--brand-forest)" : "transparent",
                                    color: st === opt ? "#ffffff" : "var(--text-secondary)",
                                  }}
                                >
                                  {opt === "jade" ? "Jadę" : opt === "nie_jade" ? "Nie" : "?"}
                                </button>
                              ),
                            )}
                          </div>
                        ) : (
                          <span className="text-xs" style={{ color: "var(--text-muted)" }}>
                            {st === "jade"
                              ? "Jadę"
                              : st === "nie_jade"
                                ? "Nie jadę"
                                : "Jeszcze nie wiem"}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <p className="text-sm" style={{ color: "var(--text-muted)" }}>
              Wybierz wydarzenie z kalendarza, aby zobaczyć szczegóły i deklaracje drużyny.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}
