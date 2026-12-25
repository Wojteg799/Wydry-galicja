"use client";

import React, { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import {
  Search,
  MapPin,
  Maximize2,
  Layers,
  Crosshair,
  Sparkles,
  Compass,
  Check,
} from "lucide-react";
import { useAppData } from "@/components/providers/AppDataProvider";
import { LazyEventsMap, type MapMarkerItem } from "@/components/map/LazyEventsMap";
import { haversineDistanceKm } from "@/stats/engine";
import type { Discipline, Event, UUID } from "@/domain/types";

interface GeocodeResultItem {
  label: string;
  locality: string;
  voivodeship?: string;
  country: string;
  latitude: number;
  longitude: number;
}

export function MapExplorer() {
  const { events, users, snapshot, saveEvent } = useAppData();

  const [athleteFilter, setAthleteFilter] = useState<string>("all");
  const [yearFilter, setYearFilter] = useState<string>("all");
  const [disciplineFilter, setDisciplineFilter] = useState<string>("all");
  const [timeScope, setTimeScope] = useState<"all" | "upcoming" | "historical">("all");
  const [onlyPodium, setOnlyPodium] = useState(false);

  const [layerMode, setLayerMode] = useState<"pins" | "intensity">("pins");
  const [enableClustering, setEnableClustering] = useState(true);
  const [fitTrigger, setFitTrigger] = useState(0);

  const [pickTargetEventId, setPickTargetEventId] = useState<UUID | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<GeocodeResultItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [focusCenter, setFocusCenter] = useState<{ lat: number; lon: number; zoom?: number } | null>(
    null,
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const todayIso = useMemo(() => format(new Date(), "yyyy-MM-dd"), []);
  const individualResults = useMemo(
    () => (snapshot?.individualResults ?? []).filter((r) => !r.deletedAt),
    [snapshot],
  );
  const teamResults = useMemo(
    () => (snapshot?.teamResults ?? []).filter((r) => !r.deletedAt),
    [snapshot],
  );

  const availableYears = useMemo(() => {
    return [...new Set(events.map((e) => e.seasonYear))].sort((a, b) => b - a);
  }, [events]);

  const filteredEvents = useMemo(() => {
    return events.filter((ev) => {
      if (yearFilter !== "all" && String(ev.seasonYear) !== yearFilter) return false;
      if (disciplineFilter !== "all" && ev.discipline !== (disciplineFilter as Discipline)) {
        return false;
      }

      const isUpcoming =
        ev.startDate >= todayIso && ev.status !== "zakończone" && ev.status !== "odwołane";
      if (timeScope === "upcoming" && !isUpcoming) return false;
      if (timeScope === "historical" && (isUpcoming || ev.status === "odwołane")) return false;

      const evInd = individualResults.filter((r) => r.eventId === ev.id);
      const evTeam = teamResults.filter((r) => r.eventId === ev.id);

      if (athleteFilter !== "all") {
        const hasInd = evInd.some((r) => r.userId === athleteFilter && r.status !== "DNS");
        const hasTeam = evTeam.some(
          (tr) => tr.memberUserIds.includes(athleteFilter) && tr.status !== "DNS",
        );
        if (!hasInd && !hasTeam) return false;
      }

      if (onlyPodium) {
        const indPodium = evInd.some(
          (r) => r.status === "FIN" && r.placeOpen !== null && r.placeOpen !== undefined && r.placeOpen <= 3,
        );
        const teamPodium = evTeam.some(
          (tr) => tr.status === "FIN" && tr.placeTeam !== null && tr.placeTeam !== undefined && tr.placeTeam <= 3,
        );
        if (!indPodium && !teamPodium) return false;
      }

      return true;
    });
  }, [
    events,
    yearFilter,
    disciplineFilter,
    timeScope,
    todayIso,
    individualResults,
    teamResults,
    athleteFilter,
    onlyPodium,
  ]);

  const mapItems: MapMarkerItem[] = useMemo(() => {
    return filteredEvents
      .filter(
        (ev) =>
          ev.location.latitude !== null &&
          ev.location.latitude !== undefined &&
          ev.location.longitude !== null &&
          ev.location.longitude !== undefined,
      )
      .map((ev) => {
        const evInd = individualResults.filter((r) => r.eventId === ev.id);
        const evTeam = teamResults.filter((r) => r.eventId === ev.id);
        const isUpcoming =
          ev.startDate >= todayIso && ev.status !== "zakończone" && ev.status !== "odwołane";
        const hasPodium =
          evInd.some((r) => r.status === "FIN" && r.placeOpen && r.placeOpen <= 3) ||
          evTeam.some((tr) => tr.status === "FIN" && tr.placeTeam && tr.placeTeam <= 3);
        return {
          event: ev,
          lat: ev.location.latitude as number,
          lon: ev.location.longitude as number,
          isUpcoming,
          hasPodium,
          individualResults: evInd,
          teamResults: evTeam,
        };
      });
  }, [filteredEvents, individualResults, teamResults, todayIso]);

  const missingCoordsEvents = useMemo(
    () =>
      filteredEvents.filter(
        (ev) =>
          ev.location.latitude === null ||
          ev.location.latitude === undefined ||
          ev.location.longitude === null ||
          ev.location.longitude === undefined,
      ),
    [filteredEvents],
  );

  // Statystyki przestrzenne dla aktualnych filtrów
  const geoStats = useMemo(() => {
    const localities = new Map<string, number>();
    const voivodeships = new Set<string>();
    const countries = new Set<string>();
    const baseLat = snapshot?.settings.baseLatitude ?? 49.6887;
    const baseLon = snapshot?.settings.baseLongitude ?? 21.7706;

    let farthest: { name: string; locality: string; km: number; id: string } | null = null;

    for (const ev of filteredEvents) {
      if (ev.location.locality) {
        localities.set(ev.location.locality, (localities.get(ev.location.locality) ?? 0) + 1);
      }
      if (ev.location.voivodeship) {
        voivodeships.add(ev.location.voivodeship);
      }
      countries.add(ev.location.country || "Polska");

      if (
        ev.location.latitude !== null &&
        ev.location.latitude !== undefined &&
        ev.location.longitude !== null &&
        ev.location.longitude !== undefined
      ) {
        const km = haversineDistanceKm(
          baseLat,
          baseLon,
          ev.location.latitude,
          ev.location.longitude,
        );
        if (!farthest || km > farthest.km) {
          farthest = {
            id: ev.id,
            name: ev.name,
            locality: ev.location.locality,
            km: Math.round(km),
          };
        }
      }
    }

    const topLocality = [...localities.entries()].sort((a, b) => b[1] - a[1])[0] ?? null;

    return {
      localitiesCount: localities.size,
      voivodeshipsCount: voivodeships.size,
      countriesCount: countries.size,
      topLocality,
      farthest,
      baseLocality: snapshot?.settings.baseLocality ?? "Krosno",
    };
  }, [filteredEvents, snapshot]);

  const persistEventCoordinates = useCallback(
    async (ev: Event, lat: number, lon: number) => {
      await saveEvent(
        {
          name: ev.name,
          edition: ev.edition,
          startDate: ev.startDate,
          endDate: ev.endDate,
          startTime: ev.startTime,
          datePrecision: ev.datePrecision,
          discipline: ev.discipline,
          format: ev.format,
          status: ev.status,
          organizer: ev.organizer,
          seriesName: ev.seriesName,
          description: ev.description,
          locality: ev.location.locality,
          voivodeship: ev.location.voivodeship,
          country: ev.location.country,
          latitude: lat,
          longitude: lon,
          nominalDistanceMeters: ev.nominalDistanceMeters,
          elevationGainMeters: ev.elevationGainMeters,
          checkpointsCount: ev.checkpointsCount,
          timeLimitSeconds: ev.timeLimitSeconds,
          participantsTotal: ev.participantsTotal,
          teamsTotal: ev.teamsTotal,
          websiteUrl: ev.websiteUrl,
          resultsUrl: ev.resultsUrl,
          rulesUrl: ev.rulesUrl,
          notes: ev.notes,
          rating: ev.rating,
          departureTime: ev.logistics?.departureTime,
          meetingPlace: ev.logistics?.meetingPlace,
          driverUserId: ev.logistics?.driverUserId,
          transportNotes: ev.logistics?.transportNotes,
          entryFeePln: ev.logistics?.entryFeePln,
        },
        ev.id,
      );
    },
    [saveEvent],
  );

  const handlePinMoved = useCallback(
    async (eventId: UUID, lat: number, lon: number) => {
      const target = events.find((e) => e.id === eventId);
      if (!target) return;
      try {
        setSearchError(null);
        await persistEventCoordinates(target, lat, lon);
        setPickTargetEventId(null);
        setStatusMessage(
          `Zapisano współrzędne dla „${target.name}” (${lat.toFixed(4)}, ${lon.toFixed(4)}).`,
        );
      } catch (err) {
        setSearchError(
          err instanceof Error
            ? `Nie udało się zapisać współrzędnych: ${err.message}`
            : "Nie udało się zapisać współrzędnych.",
        );
      }
    },
    [events, persistEventCoordinates],
  );

  const handleAutoGeocodeEvent = async (ev: Event) => {
    const q = [ev.location.locality, ev.location.voivodeship, ev.location.country]
      .filter(Boolean)
      .join(", ");
    if (!q) {
      setSearchError("Wydarzenie nie ma wpisanej miejscowości do geokodowania.");
      return;
    }
    setSearching(true);
    setSearchError(null);
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);
      const data = (await res.json()) as { results?: GeocodeResultItem[]; error?: string };
      if (!res.ok) throw new Error(data.error || "Błąd geokodowania.");
      const best = data.results?.[0];
      if (!best) {
        setSearchError(`Nie znaleziono lokalizacji „${q}”. Wskaż miejsce ręcznie kliknięciem na mapie.`);
        return;
      }
      await persistEventCoordinates(ev, best.latitude, best.longitude);
      setFocusCenter({ lat: best.latitude, lon: best.longitude, zoom: 11 });
      setStatusMessage(`Automatycznie zlokalizowano „${ev.name}” (${best.locality}).`);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : "Błąd geokodowania.");
    } finally {
      setSearching(false);
    }
  };

  const handleSearchLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim().length < 2) return;
    setSearching(true);
    setSearchError(null);
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(searchQuery.trim())}`);
      const data = (await res.json()) as { results?: GeocodeResultItem[]; error?: string };
      if (!res.ok) throw new Error(data.error || "Błąd wyszukiwania.");
      setSearchResults(data.results ?? []);
      if (data.results?.[0]) {
        setFocusCenter({
          lat: data.results[0].latitude,
          lon: data.results[0].longitude,
          zoom: 11,
        });
      }
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : "Błąd wyszukiwania miejsca.");
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight">Mapa zawodów</h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setLayerMode((m) => (m === "pins" ? "intensity" : "pins"))}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold"
            style={{
              borderColor: layerMode === "intensity" ? "var(--brand-accent)" : "var(--border-strong)",
              backgroundColor:
                layerMode === "intensity" ? "var(--brand-accent-soft)" : "var(--bg-surface)",
              color: layerMode === "intensity" ? "var(--status-warning)" : "var(--text-primary)",
            }}
          >
            <Layers className="h-4 w-4" />
            {layerMode === "pins" ? "Warstwa: Pinezki" : "Warstwa: Intensywność"}
          </button>

          <button
            type="button"
            onClick={() => setEnableClustering((c) => !c)}
            className="rounded-lg border px-3 py-2 text-xs font-semibold"
            style={{
              borderColor: "var(--border-strong)",
              backgroundColor: enableClustering ? "var(--brand-forest-soft)" : "var(--bg-surface)",
              color: enableClustering ? "var(--brand-forest)" : "var(--text-secondary)",
            }}
          >
            Grupowanie: {enableClustering ? "WŁ" : "WYŁ"}
          </button>

          <button
            type="button"
            onClick={() => setFitTrigger((n) => n + 1)}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-white"
            style={{ backgroundColor: "var(--brand-forest)" }}
          >
            <Maximize2 className="h-4 w-4" />
            Dopasuj widok
          </button>
        </div>
      </div>

      {/* Filtry + wyszukiwanie lokalizacji */}
      <section
        className="space-y-3 rounded-2xl border p-4"
        style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
      >
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={athleteFilter}
            onChange={(e) => setAthleteFilter(e.target.value)}
            aria-label="Filtruj zawodnika"
            className="rounded-lg border px-3 py-1.5 text-xs font-medium"
            style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-strong)" }}
          >
            <option value="all">Wszyscy zawodnicy</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.firstName}
              </option>
            ))}
          </select>

          <select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            aria-label="Filtruj rok"
            className="rounded-lg border px-3 py-1.5 text-xs font-medium"
            style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-strong)" }}
          >
            <option value="all">Cały okres</option>
            {availableYears.map((y) => (
              <option key={y} value={String(y)}>
                Rok {y}
              </option>
            ))}
          </select>

          <select
            value={disciplineFilter}
            onChange={(e) => setDisciplineFilter(e.target.value)}
            aria-label="Filtruj dyscyplinę"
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
            value={timeScope}
            onChange={(e) => setTimeScope(e.target.value as "all" | "upcoming" | "historical")}
            aria-label="Filtruj przyszłe lub historyczne"
            className="rounded-lg border px-3 py-1.5 text-xs font-medium"
            style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-strong)" }}
          >
            <option value="all">Wszystkie terminy</option>
            <option value="upcoming">Zawody przyszłe</option>
            <option value="historical">Zawody historyczne</option>
          </select>

          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium">
            <input
              type="checkbox"
              checked={onlyPodium}
              onChange={(e) => setOnlyPodium(e.target.checked)}
              className="h-4 w-4 accent-[#1b4332]"
            />
            Tylko podium (1–3. m.)
          </label>

          <span className="ml-auto text-xs" style={{ color: "var(--text-muted)" }}>
            Na mapie: <strong>{mapItems.length}</strong> z {filteredEvents.length} wydarzeń
          </span>
        </div>

        {/* Wyszukiwarka miejscowości OSM */}
        <form onSubmit={(e) => void handleSearchLocation(e)} className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
              style={{ color: "var(--text-muted)" }}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Wyszukaj miejscowość w Polsce lub za granicą (np. Zakopane, Tatry, Słowacja)..."
              className="w-full rounded-lg border py-2 pl-9 pr-3 text-sm"
              style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-strong)" }}
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
            style={{ backgroundColor: "var(--brand-forest)" }}
          >
            {searching ? "Szukanie..." : "Znajdź na mapie"}
          </button>
        </form>

        {searchResults.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {searchResults.map((res, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setFocusCenter({ lat: res.latitude, lon: res.longitude, zoom: 12 })}
                className="rounded-lg border px-2.5 py-1 text-xs hover:opacity-85"
                style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-app)" }}
              >
                {res.locality} ({res.country})
              </button>
            ))}
          </div>
        )}

        {searchError && (
          <p className="text-xs font-medium" style={{ color: "var(--status-danger)" }}>
            {searchError}
          </p>
        )}
        {statusMessage && (
          <p className="flex items-center gap-1.5 text-xs font-medium" style={{ color: "var(--status-success)" }}>
            <Check className="h-3.5 w-3.5" />
            {statusMessage}
          </p>
        )}
      </section>

      {pickTargetEventId && (
        <div
          className="flex items-center justify-between rounded-xl border px-4 py-3 text-sm font-semibold"
          style={{
            backgroundColor: "var(--brand-accent-soft)",
            borderColor: "var(--brand-accent)",
            color: "var(--status-warning)",
          }}
        >
          <span>
            Tryb wskazywania miejsca: kliknij dowolny punkt na mapie, aby przypisać współrzędne.
          </span>
          <button
            type="button"
            onClick={() => setPickTargetEventId(null)}
            className="rounded-lg border px-3 py-1 text-xs"
            style={{ borderColor: "var(--status-warning)" }}
          >
            Anuluj
          </button>
        </div>
      )}

      {/* Główna siatka: Mapa + panel brakujących współrzędnych */}
      <div className="grid grid-cols-12 gap-6">
        <div className={missingCoordsEvents.length > 0 ? "col-span-9" : "col-span-12"}>
          <LazyEventsMap
            items={mapItems}
            users={users}
            layerMode={layerMode}
            enableClustering={enableClustering}
            pickTargetEventId={pickTargetEventId}
            focusCenter={focusCenter}
            fitTrigger={fitTrigger}
            onPinMoved={(id, lat, lon) => void handlePinMoved(id, lat, lon)}
          />
          <div className="mt-2 flex items-center gap-5 text-xs" style={{ color: "var(--text-muted)" }}>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-3 w-3 rounded-full bg-[#005338]" />
              Historyczne
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-3 w-3 rounded-full bg-[#FF6900]" />
              Przyszłe
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-3 w-3 rounded-full border-2 border-[#fbbf24] bg-[#005338]" />
              Podium (1–3)
            </span>
            <span>Wskazówka: możesz chwycić i przesunąć dowolną pinezkę, aby skorygować miejsce.</span>
          </div>
        </div>

        {missingCoordsEvents.length > 0 && (
          <aside
            className="col-span-3 h-fit max-h-[540px] space-y-3 overflow-y-auto rounded-2xl border p-4"
            style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
          >
            <h2 className="text-sm font-bold">
              Bez współrzędnych ({missingCoordsEvents.length})
            </h2>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              Kliknij geokodowanie albo wskaż miejsce bezpośrednio na mapie — współrzędne zostaną
              zapisane na stałe.
            </p>
            <div className="space-y-2.5">
              {missingCoordsEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="space-y-2 rounded-xl border p-3 text-xs"
                  style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-app)" }}
                >
                  <Link href={`/zawody/${ev.id}`} className="font-bold hover:underline">
                    {ev.name}
                  </Link>
                  <div style={{ color: "var(--text-secondary)" }}>
                    {ev.location.locality || "Brak miejscowości"} ({ev.startDate})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleAutoGeocodeEvent(ev)}
                      disabled={searching}
                      className="inline-flex items-center gap-1 rounded px-2 py-1 font-semibold text-white"
                      style={{ backgroundColor: "var(--brand-forest)" }}
                    >
                      <Sparkles className="h-3 w-3" />
                      Geokoduj
                    </button>
                    <button
                      type="button"
                      onClick={() => setPickTargetEventId(ev.id)}
                      className="inline-flex items-center gap-1 rounded border px-2 py-1 font-semibold"
                      style={{ borderColor: "var(--border-strong)" }}
                    >
                      <Crosshair className="h-3 w-3" />
                      Wskaż na mapie
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </aside>
        )}
      </div>

      {/* Statystyki geograficzne */}
      <section className="grid grid-cols-5 gap-4">
        <GeoTile label="Odwiedzone miejscowości" value={String(geoStats.localitiesCount)} />
        <GeoTile label="Odwiedzone województwa" value={String(geoStats.voivodeshipsCount)} />
        <GeoTile label="Odwiedzone państwa" value={String(geoStats.countriesCount)} />
        <GeoTile
          label="Najczęstsza miejscowość"
          value={
            geoStats.topLocality ? `${geoStats.topLocality[0]} (${geoStats.topLocality[1]}×)` : "—"
          }
        />
        <div
          className="rounded-2xl border p-4"
          style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-1.5 text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
            <Compass className="h-3.5 w-3.5" style={{ color: "var(--brand-accent)" }} />
            Najdalszy wyjazd (od {geoStats.baseLocality})
          </div>
          <div className="mt-1.5 text-xl font-bold">
            {geoStats.farthest ? `${geoStats.farthest.km} km` : "—"}
          </div>
          {geoStats.farthest && (
            <Link
              href={`/zawody/${geoStats.farthest.id}`}
              className="mt-0.5 block truncate text-xs font-semibold hover:underline"
              style={{ color: "var(--brand-forest)" }}
            >
              {geoStats.farthest.locality} — {geoStats.farthest.name}
            </Link>
          )}
        </div>
      </section>
    </div>
  );
}

function GeoTile({ label, value }: { label: string; value: string }) {
  return (
    <div
      className="rounded-2xl border p-4"
      style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
    >
      <div className="flex items-center gap-1.5 text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
        <MapPin className="h-3.5 w-3.5" style={{ color: "var(--brand-forest)" }} />
        {label}
      </div>
      <div className="mt-1.5 text-xl font-bold">{value}</div>
    </div>
  );
}
