"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import { RotateCcw, ExternalLink } from "lucide-react";
import { useAppData } from "@/components/providers/AppDataProvider";
import { formatDistanceKm, formatDurationSeconds } from "@/domain/time";
import { computeFullStatistics } from "@/stats/engine";
import type { DistanceBucket, StatsFilter } from "@/stats/types";

type SubTab =
  | "summary"
  | "time"
  | "results"
  | "compare"
  | "records"
  | "geography";

const TABS: Array<{ id: SubTab; label: string }> = [
  { id: "summary", label: "1. Podsumowanie" },
  { id: "time", label: "2. Aktywność w czasie" },
  { id: "results", label: "3. Wyniki sportowe" },
  { id: "compare", label: "4. Porównanie zawodników" },
  { id: "records", label: "5. Rekordy" },
  { id: "geography", label: "6. Geografia" },
];

function formatPaceSec(secPerKm: number | null): string {
  if (!secPerKm || secPerKm <= 0) return "—";
  const mins = Math.floor(secPerKm / 60);
  const secs = Math.round(secPerKm % 60);
  return `${mins}:${String(secs).padStart(2, "0")} min/km`;
}

export function StatsDashboard() {
  const { snapshot, users, events } = useAppData();

  const [activeTab, setActiveTab] = useState<SubTab>("summary");
  const [scope, setScope] = useState<StatsFilter["scope"]>("team");
  const [selectedUserId, setSelectedUserId] = useState<string>(users[0]?.id ?? "usr-wiesiek");
  const [year, setYear] = useState<"all" | number>("all");
  const [discipline, setDiscipline] = useState<StatsFilter["discipline"]>("all");
  const [format, setFormat] = useState<StatsFilter["format"]>("all");
  const [distanceBucket, setDistanceBucket] = useState<DistanceBucket>("all");
  const [voivodeship, setVoivodeship] = useState<string>("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const availableYears = useMemo(() => {
    const s = new Set(events.filter((e) => e.status === "zakończone").map((e) => e.seasonYear));
    return [...s].sort((a, b) => b - a);
  }, [events]);

  const availableVoivodeships = useMemo(() => {
    const s = new Set(
      events
        .map((e) => e.location.voivodeship)
        .filter((v): v is string => Boolean(v && v.trim())),
    );
    return [...s].sort((a, b) => a.localeCompare(b, "pl"));
  }, [events]);

  const filter: StatsFilter = useMemo(
    () => ({
      scope,
      userId: scope === "athlete" ? selectedUserId : undefined,
      year,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
      discipline,
      format,
      distanceBucket,
      voivodeship,
      seriesName: "all",
    }),
    [scope, selectedUserId, year, dateFrom, dateTo, discipline, format, distanceBucket, voivodeship],
  );

  const stats = useMemo(() => {
    if (!snapshot) return null;
    return computeFullStatistics(snapshot, filter);
  }, [snapshot, filter]);

  const resetFilters = () => {
    setScope("team");
    setYear("all");
    setDiscipline("all");
    setFormat("all");
    setDistanceBucket("all");
    setVoivodeship("all");
    setDateFrom("");
    setDateTo("");
  };

  if (!stats) return null;

  const { summary, timeActivity, sporting, comparison, records, geography } = stats;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight">Statystyki</h1>
        </div>

        <button
          type="button"
          onClick={resetFilters}
          className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition hover:opacity-80"
          style={{ borderColor: "var(--border-strong)" }}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Resetuj filtry
        </button>
      </div>

      {/* Filtry globalne */}
      <section
        aria-label="Globalne filtry statystyk"
        className="space-y-3 rounded-2xl border p-4"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex flex-wrap items-center gap-3">
          {/* Wybór zakresu: drużyna / konkretny zawodnik / porównanie */}
          <div
            className="flex rounded-lg border p-0.5"
            style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-subtle)" }}
          >
            <button
              type="button"
              onClick={() => setScope("team")}
              className="rounded-md px-3 py-1.5 text-xs font-semibold transition"
              style={{
                backgroundColor: scope === "team" ? "var(--brand-forest)" : "transparent",
                color: scope === "team" ? "#ffffff" : "var(--text-secondary)",
              }}
            >
              Cała drużyna
            </button>
            {users.map((u) => {
              const active = scope === "athlete" && selectedUserId === u.id;
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => {
                    setScope("athlete");
                    setSelectedUserId(u.id);
                  }}
                  className="rounded-md px-3 py-1.5 text-xs font-semibold transition"
                  style={{
                    backgroundColor: active ? u.color : "transparent",
                    color: active ? "#ffffff" : "var(--text-secondary)",
                  }}
                >
                  {u.firstName}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setScope("compare");
                setActiveTab("compare");
              }}
              className="rounded-md px-3 py-1.5 text-xs font-semibold transition"
              style={{
                backgroundColor: scope === "compare" ? "var(--brand-accent)" : "transparent",
                color: scope === "compare" ? "#ffffff" : "var(--text-secondary)",
              }}
            >
              Porównanie trójki
            </button>
          </div>

          <select
            value={year === "all" ? "all" : String(year)}
            onChange={(e) =>
              setYear(e.target.value === "all" ? "all" : Number.parseInt(e.target.value, 10))
            }
            aria-label="Filtruj po roku"
            className="rounded-lg border px-3 py-1.5 text-xs font-medium"
            style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-strong)" }}
          >
            <option value="all">Wszystkie lata</option>
            {availableYears.map((y) => (
              <option key={y} value={String(y)}>
                Sezon {y}
              </option>
            ))}
          </select>

          <select
            value={discipline}
            onChange={(e) => setDiscipline(e.target.value as StatsFilter["discipline"])}
            aria-label="Filtruj po dyscyplinie"
            className="rounded-lg border px-3 py-1.5 text-xs font-medium"
            style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-strong)" }}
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
            value={format}
            onChange={(e) => setFormat(e.target.value as StatsFilter["format"])}
            aria-label="Filtruj po rodzaju zawodów"
            className="rounded-lg border px-3 py-1.5 text-xs font-medium"
            style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-strong)" }}
          >
            <option value="all">Wszystkie formaty</option>
            <option value="indywidualne">Indywidualne</option>
            <option value="drużynowe">Drużynowe</option>
            <option value="mieszane">Mieszane</option>
            <option value="wieloetapowe">Wieloetapowe</option>
          </select>

          <select
            value={distanceBucket}
            onChange={(e) => setDistanceBucket(e.target.value as DistanceBucket)}
            aria-label="Filtruj po dystansie"
            className="rounded-lg border px-3 py-1.5 text-xs font-medium"
            style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-strong)" }}
          >
            <option value="all">Dowolny dystans</option>
            <option value="short">&lt; 15 km</option>
            <option value="medium">15–35 km</option>
            <option value="long">35–60 km</option>
            <option value="ultra">&gt; 60 km</option>
          </select>

          <select
            value={voivodeship}
            onChange={(e) => setVoivodeship(e.target.value)}
            aria-label="Filtruj po województwie"
            className="rounded-lg border px-3 py-1.5 text-xs font-medium"
            style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-strong)" }}
          >
            <option value="all">Wszystkie województwa</option>
            {availableVoivodeships.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span style={{ color: "var(--text-muted)" }}>Zakres dat:</span>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label="Data od"
            className="rounded-lg border px-2.5 py-1 text-xs"
            style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-strong)" }}
          />
          <span>–</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            aria-label="Data do"
            className="rounded-lg border px-2.5 py-1 text-xs"
            style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-strong)" }}
          />
          <span className="ml-auto text-xs" style={{ color: "var(--text-muted)" }}>
            Wybrane obserwacje: <strong>{summary.uniqueEventsCount}</strong> wydarzeń •{" "}
            <strong>{summary.startsCount}</strong> startów
          </span>
        </div>
      </section>

      {/* Nawigacja 7 podzakładek */}
      <div
        className="flex flex-wrap gap-1.5 rounded-2xl border p-1.5"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className="rounded-xl px-3.5 py-2 text-xs font-semibold transition"
            style={{
              backgroundColor: activeTab === t.id ? "var(--brand-forest)" : "transparent",
              color: activeTab === t.id ? "#ffffff" : "var(--text-secondary)",
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 1. PODSUMOWANIE */}
      {activeTab === "summary" && (
        <div className="grid grid-cols-4 gap-4">
          <StatTile
            label="Unikalne wydarzenia"
            value={String(summary.uniqueEventsCount)}
            tooltip="Liczba różnych imprez sportowych spełniających filtry."
          />
          <StatTile
            label="Liczba startów (bez DNS)"
            value={String(summary.startsCount)}
            tooltip={`Suma startów w wybranym zakresie (w tym ${summary.teamStartsCount} drużynowych).`}
          />
          <StatTile
            label="Ukończone / Nieukończone"
            value={`${summary.finishedCount} / ${summary.notFinishedCount}`}
            tooltip="Stosunek startów FIN do DNF i DSQ."
          />
          <StatTile
            label="% ukończonych startów"
            value={
              summary.completionRatePct !== null
                ? `${summary.completionRatePct.toFixed(1).replace(".", ",")}%`
                : "—"
            }
            tooltip="Ukończone (FIN) podzielone przez wszystkie starty (bez DNS)."
          />

          <StatTile
            label="Zwycięstwa / 2. / 3. m."
            value={`${summary.winsCount} / ${summary.secondPlacesCount} / ${summary.thirdPlacesCount}`}
            tooltip={`Łącznie ${summary.podiumCount} miejsc na podium (${summary.observations.place} startów z wpisanym miejscem).`}
          />
          <StatTile
            label="Skuteczność podium"
            value={
              summary.podiumRatePct !== null
                ? `${summary.podiumRatePct.toFixed(1).replace(".", ",")}%`
                : "—"
            }
            tooltip="Procent startów zakończonych miejscem 1–3."
          />
          <StatTile
            label="TOP 5 / TOP 10"
            value={`${summary.top5Count} / ${summary.top10Count}`}
            tooltip="Liczba finiszów w pierwszej piątce i dziesiątce."
          />
          <StatTile
            label="Dystans wspólnej trasy"
            value={formatDistanceKm(summary.teamRouteDistanceMeters, 1)}
            tooltip={`Suma dystansów unikalnych tras (n=${summary.observations.distance}). Dla startu 3 osób po 20 km wynosi 20 km.`}
          />

          <StatTile
            label="Suma osobokilometrów"
            value={formatDistanceKm(summary.personDistanceMeters, 1)}
            tooltip="Suma kilometrów pokonanych łącznie przez każdego z uczestników (3 osoby × 20 km = 60 km)."
          />
          <StatTile
            label="Łączny czas aktywności"
            value={formatDurationSeconds(summary.totalTimeSeconds)}
            tooltip={`Suma czasów z ${summary.observations.time} startów z uzupełnionym czasem.`}
          />
          <StatTile
            label="Suma przewyższeń"
            value={`${summary.totalElevationMeters.toLocaleString("pl-PL")} m`}
            tooltip={`Suma podejść z ${summary.observations.elevation} obserwacji (braki danych pominięto).`}
          />
          <StatTile
            label="Średni / Mediana dystansu"
            value={`${formatDistanceKm(summary.avgDistanceMeters, 1)} / ${formatDistanceKm(summary.medianDistanceMeters, 1)}`}
            tooltip={`Średnia arytmetyczna oraz mediana na podstawie ${summary.observations.distance} startów.`}
          />

          <StatTile
            label="Średnia prędkość łączna"
            value={
              summary.avgSpeedKmh !== null
                ? `${summary.avgSpeedKmh.toFixed(2).replace(".", ",")} km/h`
                : "—"
            }
            tooltip={`Liczona poprawnie jako suma dystansów / suma odpowiadających im czasów (n=${summary.observations.speedPace}).`}
          />
          <StatTile
            label="Średnie tempo łączne"
            value={formatPaceSec(summary.avgPaceSecPerKm)}
            tooltip={`Łączny czas podzielony przez łączny dystans dla ${summary.observations.speedPace} kompletnych par czas+dystans.`}
          />
          <StatTile
            label="Śr. / Najlepsze / Mediana m."
            value={
              summary.bestPlace !== null
                ? `${summary.avgPlace?.toFixed(1).replace(".", ",")} / ${summary.bestPlace}. / ${summary.medianPlace}.`
                : "—"
            }
            tooltip={`Na podstawie ${summary.observations.place} startów z podanym miejscem.`}
          />
          <StatTile
            label="Punkty zdobyte / karne"
            value={
              summary.observations.points > 0
                ? `${summary.totalPointsEarned ?? 0} / ${summary.totalPenaltyPoints ?? 0}`
                : "Brak danych"
            }
            tooltip={`Suma z ${summary.observations.points} obserwacji punktowych.`}
          />
        </div>
      )}

      {/* 2. AKTYWNOŚĆ W CZASIE */}
      {activeTab === "time" && (
        <div className="space-y-6">
          <div className="grid grid-cols-3 gap-4">
            <StatTile
              label="Najbardziej aktywny miesiąc"
              value={
                timeActivity.mostActiveMonth
                  ? (() => {
                      const s = timeActivity.mostActiveMonth.starts;
                      const word = s === 1 ? "start" : s >= 2 && s <= 4 ? "starty" : "startów";
                      return `${timeActivity.mostActiveMonth.monthKey} (${s} ${word})`;
                    })()
                  : "—"
              }
              tooltip={
                timeActivity.mostActiveMonth
                  ? `Pokonano wtedy ${timeActivity.mostActiveMonth.distanceKm} km.`
                  : "Brak danych."
              }
            />
            <StatTile
              label="Najdłuższa przerwa"
              value={
                timeActivity.longestGapDays
                  ? `${timeActivity.longestGapDays.days} dni`
                  : "—"
              }
              tooltip={
                timeActivity.longestGapDays
                  ? `Pomiędzy ${timeActivity.longestGapDays.fromDate} a ${timeActivity.longestGapDays.toDate}.`
                  : "Za mało startów do obliczenia przerwy."
              }
            />
            <StatTile
              label="Liczba dni startowych"
              value={String(timeActivity.heatmapDays.length)}
              tooltip="Unikalne dni kalendarzowe z historycznymi startami."
            />
          </div>

          <div className="grid grid-cols-2 gap-6">
            <ChartCard title="Kilometry i starty miesięcznie">
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={timeActivity.monthly}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <RechartsTooltip />
                  <Legend />
                  <Bar dataKey="distanceKm" name="Dystans (km)" fill="#005338" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Skumulowany dystans w czasie (km)">
              <ResponsiveContainer width="100%" height={280}>
                <LineChart data={timeActivity.monthly}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <RechartsTooltip />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="cumulativeDistanceKm"
                    name="Suma narastająco (km)"
                    stroke="#FF6900"
                    strokeWidth={2.5}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>

          <div className="grid grid-cols-2 gap-6">
            <ChartCard title="Porównanie sezonów (rok do roku)">
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={timeActivity.yearly}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="year" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <RechartsTooltip />
                  <Legend />
                  <Bar dataKey="distanceKm" name="Kilometry" fill="#005338" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="starts" name="Starty" fill="#FF6900" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Rozkład startów według dni tygodnia">
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={timeActivity.weekdays}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <RechartsTooltip />
                  <Bar dataKey="starts" name="Liczba startów" fill="#0369a1" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>
        </div>
      )}

      {/* 3. WYNIKI SPORTOWE */}
      {activeTab === "results" && (
        <div className="space-y-6">
          <div className="grid grid-cols-3 gap-4">
            <StatTile
              label="Średni % pokonanych rywali"
              value={
                sporting.avgBeatenPct !== null
                  ? `${sporting.avgBeatenPct.toFixed(1).replace(".", ",")}%`
                  : "—"
              }
              tooltip={`Wzór: (N - miejsce) / (N - 1) × 100 dla N > 1 (obserwacje n=${sporting.beatenObservations}).`}
            />
            <StatTile
              label="Starty z klasyfikacją"
              value={String(sporting.placeHistory.length)}
              tooltip="Liczba ukończonych startów z podanym miejscem."
            />
            <StatTile
              label="Najczęstsza dyscyplina"
              value={
                [...sporting.byDiscipline].sort((a, b) => b.starts - a.starts)[0]?.discipline ?? "—"
              }
              tooltip="Dyscyplina o największej liczbie startów w wybranym zakresie."
            />
          </div>

          <div className="grid grid-cols-2 gap-6">
            <ChartCard title="Rozkład zajmowanych miejsc">
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={sporting.placeBuckets}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <RechartsTooltip />
                  <Bar dataKey="count" name="Liczba startów" fill="#005338" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Zależność: dystans (km) a tempo (min/km)">
              <ResponsiveContainer width="100%" height={260}>
                <ScatterChart>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis type="number" dataKey="distanceKm" name="Dystans" unit=" km" tick={{ fontSize: 11 }} />
                  <YAxis type="number" dataKey="paceMinPerKm" name="Tempo" unit=" min/km" tick={{ fontSize: 11 }} />
                  <RechartsTooltip cursor={{ strokeDasharray: "3 3" }} />
                  <Scatter name="Starty" data={sporting.distanceVsPace} fill="#FF6900" />
                </ScatterChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>

          {/* Tabele wg dyscyplin i dystansów */}
          <div className="grid grid-cols-2 gap-6">
            <div
              className="rounded-2xl border p-5"
              style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
            >
              <h3 className="mb-3 font-bold">Wyniki według dyscyplin</h3>
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b text-xs uppercase" style={{ borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}>
                    <th className="pb-2">Dyscyplina</th>
                    <th className="pb-2">Starty</th>
                    <th className="pb-2">FIN</th>
                    <th className="pb-2">Podium</th>
                    <th className="pb-2">Kilometry</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: "var(--border-subtle)" }}>
                  {sporting.byDiscipline.map((row) => (
                    <tr key={row.discipline}>
                      <td className="py-2.5 font-medium">{row.discipline}</td>
                      <td className="py-2.5">{row.starts}</td>
                      <td className="py-2.5">{row.finished}</td>
                      <td className="py-2.5">{row.podiums}</td>
                      <td className="py-2.5">{row.distanceKm} km</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div
              className="rounded-2xl border p-5"
              style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
            >
              <h3 className="mb-3 font-bold">Wyniki według przedziałów dystansu</h3>
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b text-xs uppercase" style={{ borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}>
                    <th className="pb-2">Dystans</th>
                    <th className="pb-2">Starty</th>
                    <th className="pb-2">Podium</th>
                    <th className="pb-2">Śr. prędkość</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: "var(--border-subtle)" }}>
                  {sporting.byDistanceBucket.map((row) => (
                    <tr key={row.bucket}>
                      <td className="py-2.5 font-medium">{row.bucket}</td>
                      <td className="py-2.5">{row.starts}</td>
                      <td className="py-2.5">{row.podiums}</td>
                      <td className="py-2.5">
                        {row.avgSpeedKmh !== null ? `${row.avgSpeedKmh} km/h` : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 4. PORÓWNANIE ZAWODNIKÓW */}
      {activeTab === "compare" && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-6">
            <ChartCard title="Porównanie trójki: łączne kilometry">
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={comparison.perAthlete}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <RechartsTooltip />
                  <Bar dataKey="distanceKm" name="Kilometry" fill="#005338" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Porównanie trójki: starty i miejsca na podium">
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={comparison.perAthlete}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <RechartsTooltip />
                  <Legend />
                  <Bar dataKey="starts" name="Starty" fill="#0369a1" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="podiums" name="Podium" fill="#FF6900" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>

          <div
            className="rounded-2xl border p-5"
            style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
          >
            <h3 className="mb-3 font-bold">Tabela porównawcza zawodników</h3>
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-xs uppercase" style={{ borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}>
                  <th className="pb-2.5">Zawodnik</th>
                  <th className="pb-2.5">Starty</th>
                  <th className="pb-2.5">Ukończone</th>
                  <th className="pb-2.5">Zwycięstwa</th>
                  <th className="pb-2.5">Podium</th>
                  <th className="pb-2.5">Dystans</th>
                  <th className="pb-2.5">Przewyższenie</th>
                  <th className="pb-2.5">Czas łączny</th>
                  <th className="pb-2.5">Śr. prędkość</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: "var(--border-subtle)" }}>
                {comparison.perAthlete.map((a) => (
                  <tr key={a.userId}>
                    <td className="py-3 font-semibold">
                      <span className="inline-flex items-center gap-2">
                        <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: a.color }} />
                        {a.name}
                      </span>
                    </td>
                    <td className="py-3">{a.starts}</td>
                    <td className="py-3">{a.finished}</td>
                    <td className="py-3">{a.wins}</td>
                    <td className="py-3">{a.podiums}</td>
                    <td className="py-3">{a.distanceKm} km</td>
                    <td className="py-3">{a.elevationM.toLocaleString("pl-PL")} m</td>
                    <td className="py-3 font-mono">{formatDurationSeconds(a.timeSeconds)}</td>
                    <td className="py-3">{a.avgSpeedKmh !== null ? `${a.avgSpeedKmh} km/h` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div
            className="rounded-2xl border p-5"
            style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-bold">Bezpośrednie pojedynki (H2H) i wspólne starty</h3>
              <span className="text-xs" style={{ color: "var(--text-muted)" }}>
                Wspólnych startów całej trójki: <strong>{comparison.sharedAllThreeCount}</strong>
              </span>
            </div>
            <p className="mb-4 text-xs" style={{ color: "var(--text-muted)" }}>
              Porównujemy bezpośrednio wyłącznie ukończone starty indywidualne (FIN) w tych samych
              zawodach i tej samej kategorii.
            </p>
            <div className="grid grid-cols-3 gap-4">
              {comparison.headToHead.map((pair) => (
                <div
                  key={`${pair.userAId}-${pair.userBId}`}
                  className="rounded-xl border p-4"
                  style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-app)" }}
                >
                  <div className="text-sm font-bold">
                    {pair.userAName} vs {pair.userBName}
                  </div>
                  <div className="mt-2 text-2xl font-bold">
                    {pair.winsA} : {pair.winsB}
                    {pair.ties > 0 ? ` (${pair.ties} rem.)` : ""}
                  </div>
                  <div className="mt-1.5 text-xs" style={{ color: "var(--text-secondary)" }}>
                    Wspólnych wydarzeń: <strong>{pair.sharedEvents}</strong> • Bezpośrednich pojedynków:{" "}
                    <strong>{pair.comparableDuels}</strong>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 5. REKORDY */}
      {activeTab === "records" && (
        <div className="grid grid-cols-3 gap-4">
          {records.map((rec) => (
            <div
              key={rec.id}
              className="flex flex-col justify-between rounded-2xl border p-5"
              style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
            >
              <div>
                <span className="text-xs font-semibold uppercase" style={{ color: "var(--text-muted)" }}>
                  {rec.label}
                </span>
                <div className="font-display tabular-nums mt-2 text-3xl font-extrabold tracking-tight">
                  {rec.valueLabel}
                </div>
                {rec.athleteName && (
                  <div className="mt-1 text-xs font-semibold" style={{ color: "var(--brand-forest)" }}>
                    {rec.athleteName}
                  </div>
                )}
              </div>

              {rec.eventId && rec.eventName && (
                <Link
                  href={`/zawody/${rec.eventId}`}
                  className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold hover:underline"
                  style={{ color: "var(--brand-accent)" }}
                >
                  {rec.eventName} ({rec.date}) <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>
          ))}
        </div>
      )}

      {/* 6. GEOGRAFIA */}
      {activeTab === "geography" && (
        <div className="space-y-6">
          <div className="grid grid-cols-4 gap-4">
            <StatTile
              label="Unikalne miejscowości"
              value={String(geography.uniqueLocalities)}
              tooltip="Liczba różnych miejscowości, w których odbyły się zawody."
            />
            <StatTile
              label="Odwiedzone województwa"
              value={String(geography.uniqueVoivodeships)}
              tooltip="Liczba województw w Polsce z co najmniej jednym startem."
            />
            <StatTile
              label="Odwiedzone państwa"
              value={String(geography.uniqueCountries)}
              tooltip="Liczba państw z co najmniej jednym startem."
            />
            <StatTile
              label="Najdalszy wyjazd z bazy"
              value={
                geography.farthestTrip ? `${geography.farthestTrip.distanceKmFromBase} km` : "—"
              }
              tooltip={
                geography.farthestTrip
                  ? `${geography.farthestTrip.locality} (${geography.farthestTrip.eventName})`
                  : "Brak współrzędnych dla oceny odległości."
              }
            />
          </div>

          <div className="grid grid-cols-2 gap-6">
            <ChartCard title="Liczba wydarzeń według województw">
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={geography.byVoivodeship} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                  <YAxis type="category" dataKey="voivodeship" width={110} tick={{ fontSize: 11 }} />
                  <RechartsTooltip />
                  <Bar dataKey="eventsCount" name="Zawody" fill="#005338" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <div
              className="rounded-2xl border p-5"
              style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
            >
              <h3 className="mb-3 font-bold">Najczęściej odwiedzane miejscowości</h3>
              <ul className="space-y-2 text-sm">
                {geography.topLocalities.map((loc) => (
                  <li
                    key={loc.locality}
                    className="flex items-center justify-between rounded-xl px-3.5 py-2"
                    style={{ backgroundColor: "var(--bg-surface-muted)" }}
                  >
                    <span>
                      <strong>{loc.locality}</strong>{" "}
                      {loc.voivodeship ? (
                        <span style={{ color: "var(--text-muted)" }}>({loc.voivodeship})</span>
                      ) : null}
                    </span>
                    <span className="font-semibold">{loc.eventsCount}×</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StatTile({
  label,
  value,
  tooltip,
}: {
  label: string;
  value: string;
  tooltip: string;
}) {
  return (
    <div className="card-elevated rounded-2xl p-4" title={tooltip}>
      <div className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
        {label}
      </div>
      <div className="font-display tabular-nums mt-2 text-3xl font-extrabold tracking-tight">
        {value}
      </div>
    </div>
  );
}

function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="card-elevated rounded-2xl p-5">
      <h3 className="mb-3 font-bold">{title}</h3>
      {children}
    </section>
  );
}
