"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { format, differenceInCalendarDays, parseISO } from "date-fns";
import { pl } from "date-fns/locale";
import { CalendarClock, MapPin, ArrowRight } from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
} from "recharts";
import { useAppData } from "@/components/providers/AppDataProvider";
import { OrienteeringFlagIcon } from "@/components/brand/BrandMarks";
import { formatDistanceKm, formatDurationSeconds } from "@/domain/time";
import type { ParticipationStatus } from "@/domain/types";
import { computeFullStatistics } from "@/stats/engine";
import { cn } from "@/lib/utils";

type ScopeMode = "mine" | "team";
type PeriodMode = "current_year" | "all";

const DECLARATION_LABELS: Record<ParticipationStatus, { label: string; bg: string; fg: string }> = {
  jade: {
    label: "Jadę",
    bg: "#e6f2ed",
    fg: "#005338",
  },
  nie_wiem: {
    label: "Nie wiem",
    bg: "#fff0e5",
    fg: "#c24d00",
  },
  nie_jade: {
    label: "Nie jadę",
    bg: "#fee2e2",
    fg: "#b91c1c",
  },
};

export function DashboardView() {
  const { users, activeUserId, events, snapshot, setParticipation } = useAppData();

  const [scope, setScope] = useState<ScopeMode>("team");
  const [period, setPeriod] = useState<PeriodMode>("all");

  const activeUser = users.find((u) => u.id === activeUserId) ?? users[0];
  const today = useMemo(() => new Date(), []);
  const todayIso = format(today, "yyyy-MM-dd");
  const currentYear = today.getFullYear();

  const participations = useMemo(
    () => (snapshot?.participations ?? []).filter((p) => !p.deletedAt),
    [snapshot],
  );
  const individualResults = useMemo(
    () => (snapshot?.individualResults ?? []).filter((r) => !r.deletedAt),
    [snapshot],
  );
  const teamResults = useMemo(
    () => (snapshot?.teamResults ?? []).filter((r) => !r.deletedAt),
    [snapshot],
  );

  const upcomingEvents = useMemo(() => {
    return [...events]
      .filter((e) => e.startDate >= todayIso && e.status !== "odwołane" && e.status !== "zakończone")
      .sort((a, b) => a.startDate.localeCompare(b.startDate));
  }, [events, todayIso]);

  const nextEvent = upcomingEvents[0] ?? null;
  const daysToNext = nextEvent
    ? differenceInCalendarDays(parseISO(nextEvent.startDate), today)
    : null;

  const getParticipationStatus = (eventId: string, userId: string): ParticipationStatus => {
    return (
      participations.find((p) => p.eventId === eventId && p.userId === userId)?.status ?? "nie_wiem"
    );
  };

  const statsBundle = useMemo(() => {
    if (!snapshot) return null;
    return computeFullStatistics(snapshot, {
      scope: scope === "mine" ? "athlete" : "team",
      userId: scope === "mine" ? activeUserId : undefined,
      year: period === "current_year" ? currentYear : "all",
      discipline: "all",
      format: "all",
      distanceBucket: "all",
      voivodeship: "all",
      seriesName: "all",
      referenceTodayIso: todayIso,
    });
  }, [snapshot, scope, activeUserId, period, currentYear, todayIso]);

  const kpis = {
    startCount: statsBundle?.summary.startsCount ?? 0,
    totalDistanceMeters: statsBundle?.summary.teamRouteDistanceMeters ?? 0,
    totalElevationMeters: statsBundle?.summary.totalElevationMeters ?? 0,
    totalTimeSeconds: statsBundle?.summary.totalTimeSeconds ?? 0,
    podiumCount: statsBundle?.summary.podiumCount ?? 0,
    localitiesCount: statsBundle?.geography.uniqueLocalities ?? 0,
  };

  const recentEventsWithResults = useMemo(() => {
    return [...events]
      .filter((e) => e.status === "zakończone")
      .sort((a, b) => b.startDate.localeCompare(a.startDate))
      .slice(0, 5);
  }, [events]);

  const monthlyChartData = useMemo(
    () => (statsBundle?.timeActivity.monthly ?? []).slice(-12),
    [statsBundle],
  );

  return (
    <div className="space-y-6">
      {/* Karta najbliższych zawodów */}
      {nextEvent && (
        <section
          className="overflow-hidden rounded-2xl shadow-md"
          style={{ border: "1px solid var(--border-subtle)" }}
        >
          <div
            className="flex flex-wrap items-center justify-between gap-4 px-6 py-3 text-white"
            style={{ backgroundColor: "#151218" }}
          >
            <div className="flex items-center gap-2.5">
              <OrienteeringFlagIcon size={16} />
              <span className="font-display text-sm font-bold uppercase tracking-wider">
                NAJBLIŻSZE ZAWODY
              </span>
              <span
                className="rounded-full px-2.5 py-0.5 text-xs font-bold text-white"
                style={{ backgroundColor: "#FF6900" }}
              >
                {daysToNext === 0
                  ? "Dzisiaj!"
                  : daysToNext === 1
                    ? "Jutro"
                    : `za ${daysToNext} dni`}
              </span>
            </div>
            <div className="text-xs font-medium text-white/75">
              {nextEvent.discipline} •{" "}
              {format(parseISO(nextEvent.startDate), "d MMMM yyyy", { locale: pl })}
            </div>
          </div>

          <div className="h-[3px] w-full" style={{ backgroundColor: "#FF6900" }} />

          <div className="topo-surface flex flex-wrap items-center justify-between gap-6 px-6 py-6 text-white">
            <div className="space-y-2.5">
              <Link href={`/zawody/${nextEvent.id}`} className="group block">
                <h2 className="font-display text-3xl font-extrabold uppercase tracking-tight text-white group-hover:underline">
                  {nextEvent.name} {nextEvent.edition ? `(${nextEvent.edition})` : ""}
                </h2>
              </Link>

              <div className="flex flex-wrap items-center gap-5 text-sm text-white/90">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-4 w-4 text-[#FF6900]" />
                  {nextEvent.location.locality || "Brak miejscowości"}
                  {nextEvent.location.voivodeship ? ` (${nextEvent.location.voivodeship})` : ""}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CalendarClock className="h-4 w-4 text-[#FF6900]" />
                  Dystans:{" "}
                  <strong className="tabular-nums">
                    {formatDistanceKm(nextEvent.nominalDistanceMeters, 0)}
                  </strong>
                </span>
                <Link
                  href={`/zawody/${nextEvent.id}`}
                  className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-3 py-1 text-xs font-bold text-white backdrop-blur-xs transition hover:bg-white/25"
                >
                  Karta zawodów <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>

            <div className="rounded-xl bg-[#151218]/60 p-4 backdrop-blur-xs">
              <div className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-white/75">
                Skład i deklaracje na start
              </div>
              <div className="flex flex-wrap gap-2">
                {users.map((u) => {
                  const st = getParticipationStatus(nextEvent.id, u.id);
                  const styleInfo = DECLARATION_LABELS[st];
                  return (
                    <div
                      key={u.id}
                      className="flex items-center gap-2 rounded-lg bg-white/10 px-3 py-1.5 text-sm"
                    >
                      <span
                        className="inline-block h-2.5 w-2.5 rounded-full ring-1 ring-white/40"
                        style={{ backgroundColor: u.color }}
                      />
                      <span className="font-semibold text-white">{u.firstName}:</span>
                      <span
                        className="rounded px-2 py-0.5 text-xs font-bold"
                        style={{ backgroundColor: styleInfo.bg, color: styleInfo.fg }}
                      >
                        {styleInfo.label}
                      </span>
                    </div>
                  );
                })}
              </div>

              {activeUser && (
                <div className="mt-3 flex items-center gap-2">
                  <span className="text-xs text-white/75">
                    Twoja decyzja ({activeUser.firstName}):
                  </span>
                  {(["jade", "nie_wiem", "nie_jade"] as ParticipationStatus[]).map((statusKey) => {
                    const current = getParticipationStatus(nextEvent.id, activeUserId) === statusKey;
                    const meta = DECLARATION_LABELS[statusKey];
                    return (
                      <button
                        key={statusKey}
                        type="button"
                        onClick={() => void setParticipation(nextEvent.id, activeUserId, statusKey)}
                        className="rounded-md px-2.5 py-1 text-xs font-bold transition"
                        style={{
                          backgroundColor: current ? meta.bg : "rgba(255,255,255,0.12)",
                          color: current ? meta.fg : "#ffffff",
                        }}
                      >
                        {meta.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Przełączniki zakresu statystyk */}
      <div className="flex flex-wrap items-center justify-end gap-3">
        <div
          className="flex rounded-xl border p-1 shadow-2xs"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <button
            type="button"
            onClick={() => setScope("mine")}
            className={cn("rounded-lg px-3.5 py-1.5 text-sm font-semibold transition")}
            style={{
              backgroundColor: scope === "mine" ? "var(--brand-forest)" : "transparent",
              color: scope === "mine" ? "#ffffff" : "var(--text-secondary)",
            }}
          >
            Moje wyniki
          </button>
          <button
            type="button"
            onClick={() => setScope("team")}
            className={cn("rounded-lg px-3.5 py-1.5 text-sm font-semibold transition")}
            style={{
              backgroundColor: scope === "team" ? "var(--brand-forest)" : "transparent",
              color: scope === "team" ? "#ffffff" : "var(--text-secondary)",
            }}
          >
            Cała drużyna
          </button>
        </div>

        <div
          className="flex rounded-xl border p-1 shadow-2xs"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <button
            type="button"
            onClick={() => setPeriod("current_year")}
            className="rounded-lg px-3.5 py-1.5 text-sm font-semibold transition"
            style={{
              backgroundColor: period === "current_year" ? "var(--brand-accent)" : "transparent",
              color: period === "current_year" ? "#ffffff" : "var(--text-secondary)",
            }}
          >
            Sezon {currentYear}
          </button>
          <button
            type="button"
            onClick={() => setPeriod("all")}
            className="rounded-lg px-3.5 py-1.5 text-sm font-semibold transition"
            style={{
              backgroundColor: period === "all" ? "var(--brand-accent)" : "transparent",
              color: period === "all" ? "#ffffff" : "var(--text-secondary)",
            }}
          >
            Cała historia
          </button>
        </div>
      </div>

      {/* Siatka KPI — bez ikon i zbędnego bloatu */}
      <section aria-label="Kluczowe wskaźniki">
        <div className="grid grid-cols-3 gap-4">
          <KpiCard label="Liczba startów" value={String(kpis.startCount)} />
          <KpiCard label="Suma kilometrów" value={formatDistanceKm(kpis.totalDistanceMeters, 1)} />
          <KpiCard
            label="Suma przewyższeń"
            value={`${kpis.totalElevationMeters.toLocaleString("pl-PL")} m`}
          />
          <KpiCard
            label="Łączny czas aktywności"
            value={formatDurationSeconds(kpis.totalTimeSeconds)}
          />
          <KpiCard label="Miejsca na podium" value={String(kpis.podiumCount)} />
          <KpiCard label="Odwiedzone miejscowości" value={String(kpis.localitiesCount)} />
        </div>
      </section>

      {/* Główna sekcja dwukolumnowa */}
      <div className="grid grid-cols-12 gap-6">
        <div className="col-span-8 space-y-6">
          <section className="card-elevated rounded-2xl p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold tracking-tight">Ostatnie zakończone zawody</h2>
              <Link
                href="/zawody"
                className="inline-flex items-center gap-1 text-sm font-semibold hover:underline"
                style={{ color: "var(--brand-forest)" }}
              >
                Wszystkie zawody <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr
                    className="border-b text-xs uppercase tracking-wide"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }}
                  >
                    <th className="whitespace-nowrap py-3 pr-4 font-semibold">Data</th>
                    <th className="whitespace-nowrap px-4 py-3 font-semibold">Wydarzenie</th>
                    <th className="whitespace-nowrap px-4 py-3 font-semibold">Miejscowość</th>
                    <th className="whitespace-nowrap px-4 py-3 font-semibold">Dystans</th>
                    <th className="whitespace-nowrap py-3 pl-4 font-semibold">Wyniki i czasy</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: "var(--border-subtle)" }}>
                  {recentEventsWithResults.map((ev) => {
                    const indRes = individualResults.filter((r) => r.eventId === ev.id);
                    const tRes = teamResults.filter((r) => r.eventId === ev.id);
                    return (
                      <tr
                        key={ev.id}
                        className="transition-colors hover:bg-black/[0.015] dark:hover:bg-white/[0.02]"
                      >
                        <td
                          className="tabular-nums whitespace-nowrap py-3.5 pr-4 font-mono text-xs"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {ev.datePrecision === "year" ? ev.seasonYear : ev.startDate}
                        </td>
                        <td className="px-4 py-3.5 font-semibold">
                          <Link href={`/zawody/${ev.id}`} className="hover:underline">
                            {ev.name}
                          </Link>
                        </td>
                        <td
                          className="whitespace-nowrap px-4 py-3.5"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          {ev.location.locality || "—"}
                        </td>
                        <td className="tabular-nums whitespace-nowrap px-4 py-3.5 font-medium">
                          {formatDistanceKm(ev.nominalDistanceMeters, 0)}
                        </td>
                        <td className="py-3.5 pl-4">
                          <div className="flex flex-wrap gap-1.5">
                            {tRes.map((tr) => (
                              <span
                                key={tr.id}
                                className="tabular-nums inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-semibold"
                                style={{
                                  borderColor: "var(--brand-forest)",
                                  backgroundColor: "var(--brand-forest-soft)",
                                  color: "var(--brand-forest)",
                                }}
                              >
                                Drużyna ({tr.memberUserIds.length}):{" "}
                                {tr.status === "FIN"
                                  ? `${formatDurationSeconds(tr.officialTimeSeconds)} (${tr.placeTeam ?? "—"}. m.)`
                                  : tr.status}
                              </span>
                            ))}
                            {indRes.map((r) => {
                              const ath = users.find((u) => u.id === r.userId);
                              return (
                                <span
                                  key={r.id}
                                  className="tabular-nums inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium"
                                  style={{
                                    borderColor: "var(--border-subtle)",
                                    backgroundColor: "var(--bg-app)",
                                  }}
                                >
                                  <span
                                    className="inline-block h-2 w-2 rounded-full"
                                    style={{ backgroundColor: ath?.color }}
                                  />
                                  {ath?.firstName}:{" "}
                                  {r.status === "FIN"
                                    ? `${formatDurationSeconds(r.officialTimeSeconds)}${r.placeOpen ? ` (${r.placeOpen}.)` : ""}`
                                    : r.status}
                                </span>
                              );
                            })}
                            {indRes.length === 0 && tRes.length === 0 && (
                              <Link
                                href={`/zawody/${ev.id}`}
                                className="text-xs font-semibold hover:underline"
                                style={{ color: "var(--brand-accent)" }}
                              >
                                + Wpisz czasy
                              </Link>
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

          <section className="card-elevated rounded-2xl p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold tracking-tight">
                Aktywność w ostatnich miesiącach (km)
              </h2>
              <Link
                href="/statystyki"
                className="inline-flex items-center gap-1 text-sm font-semibold hover:underline"
                style={{ color: "var(--brand-forest)" }}
              >
                Pełne statystyki <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            {monthlyChartData.length === 0 ? (
              <p className="text-sm" style={{ color: "var(--text-muted)" }}>
                Brak historycznych startów w wybranym okresie do wyświetlenia na wykresie.
              </p>
            ) : (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={monthlyChartData}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <RechartsTooltip />
                  <Bar dataKey="distanceKm" name="Dystans (km)" fill="#005338" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </section>
        </div>

        <div className="col-span-4 space-y-6">
          <section className="card-elevated rounded-2xl p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold tracking-tight">Nadchodzące zawody</h2>
              <Link
                href="/kalendarz"
                className="inline-flex items-center gap-1 text-sm font-semibold hover:underline"
                style={{ color: "var(--brand-forest)" }}
              >
                Pełny kalendarz <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            {upcomingEvents.length === 0 ? (
              <p className="text-sm" style={{ color: "var(--text-muted)" }}>
                Brak zaplanowanych startów. Dodaj kolejne zawody, aby pojawiły się w kalendarzu.
              </p>
            ) : (
              <div className="space-y-3">
                {upcomingEvents.slice(0, 5).map((ev) => (
                  <Link
                    key={ev.id}
                    href={`/zawody/${ev.id}`}
                    className="block rounded-xl border p-3.5 transition hover:border-[var(--brand-forest)]"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-app)",
                    }}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span
                        className="tabular-nums font-mono font-semibold"
                        style={{ color: "var(--brand-accent)" }}
                      >
                        {format(parseISO(ev.startDate), "d MMM yyyy", { locale: pl })}
                      </span>
                      <span style={{ color: "var(--text-muted)" }}>{ev.discipline}</span>
                    </div>
                    <div className="mt-1 font-semibold">{ev.name}</div>
                    <div className="mt-0.5 text-xs" style={{ color: "var(--text-secondary)" }}>
                      {ev.location.locality || "Brak miejscowości"} •{" "}
                      {formatDistanceKm(ev.nominalDistanceMeters, 0)}
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function KpiCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="card-elevated rounded-2xl p-5 transition hover:border-[var(--border-strong)]">
      <div className="text-sm font-medium" style={{ color: "var(--text-secondary)" }}>
        {label}
      </div>
      <div className="font-display tabular-nums mt-2 text-4xl font-extrabold tracking-tight">
        {value}
      </div>
    </div>
  );
}
