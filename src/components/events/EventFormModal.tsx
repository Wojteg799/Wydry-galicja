"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { format as formatDate } from "date-fns";
import { X, CalendarPlus, ChevronDown, ChevronUp } from "lucide-react";
import { useAppData } from "@/components/providers/AppDataProvider";
import type {
  DatePrecision,
  Discipline,
  Event,
  EventFormat,
  EventStatus,
} from "@/domain/types";

const DISCIPLINES: Discipline[] = [
  "Marsz na orientację",
  "Bieg na orientację",
  "Bieg górski",
  "Bieg terenowy",
  "Rajd pieszy",
  "Inne",
];

const FORMATS: { value: EventFormat; label: string }[] = [
  { value: "indywidualne", label: "Indywidualne" },
  { value: "drużynowe", label: "Drużynowe" },
  { value: "mieszane", label: "Mieszane" },
  { value: "wieloetapowe", label: "Wieloetapowe" },
];

const STATUSES: { value: EventStatus; label: string }[] = [
  { value: "planowane", label: "Planowane" },
  { value: "potwierdzone", label: "Potwierdzone" },
  { value: "zakończone", label: "Zakończone (historyczne)" },
  { value: "przełożone", label: "Przełożone" },
  { value: "odwołane", label: "Odwołane" },
];

export function EventFormModal() {
  const { eventModal, closeEventModal } = useAppData();

  useEffect(() => {
    if (!eventModal) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeEventModal();
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [eventModal, closeEventModal]);

  if (!eventModal) return null;

  return (
    <EventFormInner
      key={eventModal.event?.id ?? eventModal.prefillDate ?? "create"}
      mode={eventModal.mode}
      existing={eventModal.event}
      prefillDate={eventModal.prefillDate}
      onClose={closeEventModal}
    />
  );
}

function parseOptionalFloat(raw: string): number | null {
  const cleaned = raw.trim().replace(",", ".");
  if (!cleaned) return null;
  const n = Number.parseFloat(cleaned);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function parseOptionalInt(raw: string): number | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;
  const n = Number.parseInt(cleaned, 10);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function EventFormInner({
  mode,
  existing,
  prefillDate,
  onClose,
}: {
  mode: "create" | "edit";
  existing?: Event;
  prefillDate?: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const { users, saveEvent } = useAppData();

  const [name, setName] = useState(existing?.name ?? "");
  const [edition, setEdition] = useState(existing?.edition ?? "");
  const [datePrecision, setDatePrecision] = useState<DatePrecision>(
    existing?.datePrecision ?? "day",
  );
  const [startDate, setStartDate] = useState(
    existing?.startDate ?? prefillDate ?? formatDate(new Date(), "yyyy-MM-dd"),
  );
  const [yearOnly, setYearOnly] = useState(
    existing ? String(existing.seasonYear) : String(new Date().getFullYear()),
  );
  const [monthOnly, setMonthOnly] = useState(
    existing ? existing.startDate.slice(0, 7) : formatDate(new Date(), "yyyy-MM"),
  );
  const [endDate, setEndDate] = useState(existing?.endDate ?? "");
  const [startTime, setStartTime] = useState(existing?.startTime ?? "");

  const [discipline, setDiscipline] = useState<Discipline>(
    existing?.discipline ?? "Marsz na orientację",
  );
  const [format, setFormat] = useState<EventFormat>(existing?.format ?? "indywidualne");
  const [status, setStatus] = useState<EventStatus>(existing?.status ?? "planowane");

  const [locality, setLocality] = useState(existing?.location.locality ?? "");
  const [voivodeship, setVoivodeship] = useState(existing?.location.voivodeship ?? "");
  const [country, setCountry] = useState(existing?.location.country ?? "Polska");

  const [distanceKm, setDistanceKm] = useState(
    existing?.nominalDistanceMeters !== null && existing?.nominalDistanceMeters !== undefined
      ? String(existing.nominalDistanceMeters / 1000)
      : "",
  );
  const [elevationM, setElevationM] = useState(
    existing?.elevationGainMeters !== null && existing?.elevationGainMeters !== undefined
      ? String(existing.elevationGainMeters)
      : "",
  );
  const [checkpointsCount, setCheckpointsCount] = useState(
    existing?.checkpointsCount !== null && existing?.checkpointsCount !== undefined
      ? String(existing.checkpointsCount)
      : "",
  );
  const [participantsTotal, setParticipantsTotal] = useState(
    existing?.participantsTotal !== null && existing?.participantsTotal !== undefined
      ? String(existing.participantsTotal)
      : "",
  );

  const [showAdvanced, setShowAdvanced] = useState(Boolean(existing?.logistics?.meetingPlace));
  const [organizer, setOrganizer] = useState(existing?.organizer ?? "");
  const [seriesName, setSeriesName] = useState(existing?.seriesName ?? "");
  const [departureTime, setDepartureTime] = useState(existing?.logistics?.departureTime ?? "");
  const [meetingPlace, setMeetingPlace] = useState(existing?.logistics?.meetingPlace ?? "");
  const [driverUserId, setDriverUserId] = useState(existing?.logistics?.driverUserId ?? "");
  const [entryFeePln, setEntryFeePln] = useState(
    existing?.logistics?.entryFeePln !== null && existing?.logistics?.entryFeePln !== undefined
      ? String(existing.logistics.entryFeePln)
      : "",
  );
  const [websiteUrl, setWebsiteUrl] = useState(existing?.websiteUrl ?? "");
  const [resultsUrl, setResultsUrl] = useState(existing?.resultsUrl ?? "");
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const [openDetailsAfterSave, setOpenDetailsAfterSave] = useState(mode === "create");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError("Podaj nazwę zawodów.");
      return;
    }

    let resolvedStartDate = startDate;
    if (datePrecision === "year") {
      const y = Number.parseInt(yearOnly.trim(), 10);
      if (!Number.isFinite(y) || y < 1970 || y > 2100) {
        setError("Podaj poprawny 4-cyfrowy rok (np. 2018).");
        return;
      }
      resolvedStartDate = `${y}-01-01`;
    } else if (datePrecision === "month") {
      if (!/^\d{4}-\d{2}$/.test(monthOnly)) {
        setError("Wybierz miesiąc i rok.");
        return;
      }
      resolvedStartDate = `${monthOnly}-01`;
    } else if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      setError("Wybierz poprawną datę startu.");
      return;
    }

    const resolvedEndDate =
      datePrecision === "day" && endDate.trim() ? endDate.trim() : null;
    if (resolvedEndDate && resolvedEndDate < resolvedStartDate) {
      setError("Data zakończenia nie może być wcześniejsza niż data startu.");
      return;
    }

    const distKm = parseOptionalFloat(distanceKm);
    try {
      setSubmitting(true);

      const trimmedLocality = locality.trim();
      const trimmedVoiv = voivodeship.trim();
      const trimmedCountry = country.trim() || "Polska";

      const localityChanged =
        mode === "create" ||
        trimmedLocality.toLowerCase() !== (existing?.location.locality ?? "").trim().toLowerCase() ||
        trimmedCountry.toLowerCase() !== (existing?.location.country ?? "Polska").trim().toLowerCase();
      const locationChanged =
        localityChanged ||
        trimmedVoiv.toLowerCase() !== (existing?.location.voivodeship ?? "").trim().toLowerCase();

      let nextLat: number | null | undefined = existing?.location.latitude ?? null;
      let nextLon: number | null | undefined = existing?.location.longitude ?? null;
      let resolvedVoiv = trimmedVoiv || undefined;

      if (!trimmedLocality) {
        nextLat = null;
        nextLon = null;
      } else if (locationChanged || nextLat === null || nextLon === null) {
        // Przy zmianie samej miejscowości resetujemy stare współrzędne, aby nie wskazywały na poprzednie miasto
        if (localityChanged) {
          nextLat = null;
          nextLon = null;
        }
        try {
          const query = [trimmedLocality, trimmedVoiv, trimmedCountry].filter(Boolean).join(", ");
          const geoRes = await fetch(`/api/geocode?q=${encodeURIComponent(query)}`);
          if (geoRes.ok) {
            const geoJson = (await geoRes.json()) as {
              results?: Array<{
                latitude: number;
                longitude: number;
                voivodeship?: string;
              }>;
            };
            const best = geoJson.results?.[0];
            if (best) {
              nextLat = best.latitude;
              nextLon = best.longitude;
              if (!resolvedVoiv && best.voivodeship) {
                resolvedVoiv = best.voivodeship;
              }
            }
          }
        } catch {
          // Brak internetu nie blokuje zapisu zawodów; pinezkę można też wskazać ręcznie na mapie
        }
      }

      const saved = await saveEvent(
        {
          name,
          edition: edition || undefined,
          startDate: resolvedStartDate,
          endDate: resolvedEndDate,
          startTime: startTime || undefined,
          datePrecision,
          discipline,
          format,
          status,
          organizer: organizer || undefined,
          seriesName: seriesName || undefined,
          description: existing?.description,
          locality: trimmedLocality,
          voivodeship: resolvedVoiv,
          country: trimmedCountry,
          latitude: nextLat,
          longitude: nextLon,
          nominalDistanceMeters: distKm !== null ? Math.round(distKm * 1000) : null,
          elevationGainMeters: parseOptionalInt(elevationM),
          checkpointsCount: parseOptionalInt(checkpointsCount),
          timeLimitSeconds: existing?.timeLimitSeconds ?? null,
          participantsTotal: parseOptionalInt(participantsTotal),
          teamsTotal: existing?.teamsTotal ?? null,
          websiteUrl: websiteUrl || undefined,
          resultsUrl: resultsUrl || undefined,
          rulesUrl: existing?.rulesUrl,
          notes: notes || undefined,
          rating: existing?.rating ?? null,
          departureTime: departureTime || undefined,
          meetingPlace: meetingPlace || undefined,
          driverUserId: driverUserId || null,
          transportNotes: existing?.logistics?.transportNotes,
          entryFeePln: parseOptionalFloat(entryFeePln),
        },
        existing?.id,
      );
      if (openDetailsAfterSave && mode === "create") {
        router.push(`/zawody/${saved.id}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Nie udało się zapisać zawodów.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-modal-title"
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
            <CalendarPlus className="h-5 w-5" style={{ color: "var(--brand-accent)" }} />
            <h2 id="event-modal-title" className="text-lg font-bold">
              {mode === "edit" ? "Edytuj zawody" : "Dodaj nowe lub historyczne zawody"}
            </h2>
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
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>
            Wymagane jest jedynie podanie nazwy oraz daty (albo samego roku w przypadku dawnych
            zawodów).
          </p>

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

          <div className="grid grid-cols-12 gap-4">
            <div className="col-span-8">
              <label htmlFor="ev-name" className="mb-1 block text-sm font-medium">
                Nazwa zawodów *
              </label>
              <input
                id="ev-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="np. Kierat w Gorcach"
                className="w-full rounded-lg border px-3 py-2 text-sm"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-strong)",
                }}
                autoFocus
              />
            </div>
            <div className="col-span-4">
              <label htmlFor="ev-edition" className="mb-1 block text-sm font-medium">
                Edycja / rok
              </label>
              <input
                id="ev-edition"
                type="text"
                value={edition}
                onChange={(e) => setEdition(e.target.value)}
                placeholder="np. XV lub 2024"
                className="w-full rounded-lg border px-3 py-2 text-sm"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-strong)",
                }}
              />
            </div>
          </div>

          {/* Dokładność daty i data */}
          <div className="grid grid-cols-12 gap-4">
            <div className="col-span-4">
              <label htmlFor="ev-precision" className="mb-1 block text-sm font-medium">
                Dokładność daty
              </label>
              <select
                id="ev-precision"
                value={datePrecision}
                onChange={(e) => setDatePrecision(e.target.value as DatePrecision)}
                className="w-full rounded-lg border px-3 py-2 text-sm"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-strong)",
                }}
              >
                <option value="day">Znany dokładny dzień</option>
                <option value="month">Znany tylko miesiąc</option>
                <option value="year">Znany tylko rok</option>
              </select>
            </div>

            <div className="col-span-4">
              {datePrecision === "day" && (
                <>
                  <label htmlFor="ev-date" className="mb-1 block text-sm font-medium">
                    Data startu *
                  </label>
                  <input
                    id="ev-date"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full rounded-lg border px-3 py-2 text-sm"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      borderColor: "var(--border-strong)",
                    }}
                  />
                </>
              )}
              {datePrecision === "month" && (
                <>
                  <label htmlFor="ev-month" className="mb-1 block text-sm font-medium">
                    Miesiąc i rok *
                  </label>
                  <input
                    id="ev-month"
                    type="month"
                    value={monthOnly}
                    onChange={(e) => setMonthOnly(e.target.value)}
                    className="w-full rounded-lg border px-3 py-2 text-sm"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      borderColor: "var(--border-strong)",
                    }}
                  />
                </>
              )}
              {datePrecision === "year" && (
                <>
                  <label htmlFor="ev-year" className="mb-1 block text-sm font-medium">
                    Rok wydarzenia *
                  </label>
                  <input
                    id="ev-year"
                    type="number"
                    min={1970}
                    max={2100}
                    value={yearOnly}
                    onChange={(e) => setYearOnly(e.target.value)}
                    className="w-full rounded-lg border px-3 py-2 text-sm"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      borderColor: "var(--border-strong)",
                    }}
                  />
                </>
              )}
            </div>

            <div className="col-span-4">
              <label htmlFor="ev-end-date" className="mb-1 block text-sm font-medium">
                Data końca (wielodniowe)
              </label>
              <input
                id="ev-end-date"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                disabled={datePrecision !== "day"}
                className="w-full rounded-lg border px-3 py-2 text-sm disabled:opacity-50"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-strong)",
                }}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <label htmlFor="ev-discipline" className="mb-1 block text-sm font-medium">
                Dyscyplina
              </label>
              <select
                id="ev-discipline"
                value={discipline}
                onChange={(e) => setDiscipline(e.target.value as Discipline)}
                className="w-full rounded-lg border px-3 py-2 text-sm"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-strong)",
                }}
              >
                {DISCIPLINES.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="ev-format" className="mb-1 block text-sm font-medium">
                Rodzaj startu
              </label>
              <select
                id="ev-format"
                value={format}
                onChange={(e) => setFormat(e.target.value as EventFormat)}
                className="w-full rounded-lg border px-3 py-2 text-sm"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-strong)",
                }}
              >
                {FORMATS.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="ev-status" className="mb-1 block text-sm font-medium">
                Status wydarzenia
              </label>
              <select
                id="ev-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as EventStatus)}
                className="w-full rounded-lg border px-3 py-2 text-sm"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-strong)",
                }}
              >
                {STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Lokalizacja */}
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label htmlFor="ev-locality" className="mb-1 block text-sm font-medium">
                Miejscowość
              </label>
              <input
                id="ev-locality"
                type="text"
                value={locality}
                onChange={(e) => setLocality(e.target.value)}
                placeholder="np. Limanowa"
                className="w-full rounded-lg border px-3 py-2 text-sm"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-strong)",
                }}
              />
            </div>
            <div>
              <label htmlFor="ev-voiv" className="mb-1 block text-sm font-medium">
                Województwo
              </label>
              <input
                id="ev-voiv"
                type="text"
                value={voivodeship}
                onChange={(e) => setVoivodeship(e.target.value)}
                placeholder="np. małopolskie"
                className="w-full rounded-lg border px-3 py-2 text-sm"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-strong)",
                }}
              />
            </div>
            <div>
              <label htmlFor="ev-country" className="mb-1 block text-sm font-medium">
                Kraj
              </label>
              <input
                id="ev-country"
                type="text"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="w-full rounded-lg border px-3 py-2 text-sm"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-strong)",
                }}
              />
            </div>
          </div>

          {/* Parametry sportowe */}
          <div className="grid grid-cols-4 gap-4">
            <div>
              <label htmlFor="ev-dist" className="mb-1 block text-sm font-medium">
                Dystans (km)
              </label>
              <input
                id="ev-dist"
                type="text"
                value={distanceKm}
                onChange={(e) => setDistanceKm(e.target.value)}
                placeholder="np. 50"
                className="w-full rounded-lg border px-3 py-2 text-sm"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-strong)",
                }}
              />
            </div>
            <div>
              <label htmlFor="ev-elev" className="mb-1 block text-sm font-medium">
                Przewyższenie (m)
              </label>
              <input
                id="ev-elev"
                type="number"
                min={0}
                value={elevationM}
                onChange={(e) => setElevationM(e.target.value)}
                placeholder="np. 1450"
                className="w-full rounded-lg border px-3 py-2 text-sm"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-strong)",
                }}
              />
            </div>
            <div>
              <label htmlFor="ev-cp" className="mb-1 block text-sm font-medium">
                Liczba PK
              </label>
              <input
                id="ev-cp"
                type="number"
                min={0}
                value={checkpointsCount}
                onChange={(e) => setCheckpointsCount(e.target.value)}
                placeholder="np. 20"
                className="w-full rounded-lg border px-3 py-2 text-sm"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-strong)",
                }}
              />
            </div>
            <div>
              <label htmlFor="ev-part" className="mb-1 block text-sm font-medium">
                Uczestników
              </label>
              <input
                id="ev-part"
                type="number"
                min={1}
                value={participantsTotal}
                onChange={(e) => setParticipantsTotal(e.target.value)}
                placeholder="np. 180"
                className="w-full rounded-lg border px-3 py-2 text-sm"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-strong)",
                }}
              />
            </div>
          </div>

          {/* Sekcja dodatkowa: logistyka i linki */}
          <div
            className="rounded-xl border"
            style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-app)" }}
          >
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="flex w-full items-center justify-between px-4 py-2.5 text-sm font-semibold"
            >
              <span>Logistyka wyjazdu, organizator i notatki (opcjonalnie)</span>
              {showAdvanced ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </button>

            {showAdvanced && (
              <div className="space-y-3 border-t px-4 py-3" style={{ borderColor: "var(--border-subtle)" }}>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium">Godzina startu</label>
                    <input
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="w-full rounded-lg border px-2.5 py-1.5 text-sm"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-strong)",
                      }}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium">Godzina wyjazdu</label>
                    <input
                      type="time"
                      value={departureTime}
                      onChange={(e) => setDepartureTime(e.target.value)}
                      className="w-full rounded-lg border px-2.5 py-1.5 text-sm"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-strong)",
                      }}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium">Kierowca</label>
                    <select
                      value={driverUserId}
                      onChange={(e) => setDriverUserId(e.target.value)}
                      className="w-full rounded-lg border px-2.5 py-1.5 text-sm"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-strong)",
                      }}
                    >
                      <option value="">Nie ustalono</option>
                      {users.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.firstName}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium">Miejsce zbiórki</label>
                    <input
                      type="text"
                      value={meetingPlace}
                      onChange={(e) => setMeetingPlace(e.target.value)}
                      placeholder="np. Parking przy rynku"
                      className="w-full rounded-lg border px-2.5 py-1.5 text-sm"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-strong)",
                      }}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium">Wpisowe (zł)</label>
                    <input
                      type="text"
                      value={entryFeePln}
                      onChange={(e) => setEntryFeePln(e.target.value)}
                      placeholder="np. 120"
                      className="w-full rounded-lg border px-2.5 py-1.5 text-sm"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-strong)",
                      }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium">Organizator</label>
                    <input
                      type="text"
                      value={organizer}
                      onChange={(e) => setOrganizer(e.target.value)}
                      className="w-full rounded-lg border px-2.5 py-1.5 text-sm"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-strong)",
                      }}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium">Cykl / seria zawodów</label>
                    <input
                      type="text"
                      value={seriesName}
                      onChange={(e) => setSeriesName(e.target.value)}
                      className="w-full rounded-lg border px-2.5 py-1.5 text-sm"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-strong)",
                      }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium">Link do strony / zapisów</label>
                    <input
                      type="url"
                      value={websiteUrl}
                      onChange={(e) => setWebsiteUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full rounded-lg border px-2.5 py-1.5 text-sm"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-strong)",
                      }}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium">Link do wyników</label>
                    <input
                      type="url"
                      value={resultsUrl}
                      onChange={(e) => setResultsUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full rounded-lg border px-2.5 py-1.5 text-sm"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-strong)",
                      }}
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium">Notatki</label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full rounded-lg border px-2.5 py-1.5 text-sm"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-strong)",
                    }}
                  />
                </div>
              </div>
            )}
          </div>

          {mode === "create" && (
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={openDetailsAfterSave}
                onChange={(e) => setOpenDetailsAfterSave(e.target.checked)}
                className="h-4 w-4 accent-[#1b4332]"
              />
              Po zapisaniu od razu przejdź do karty zawodów (żeby wpisać czasy i wyniki)
            </label>
          )}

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
              disabled={submitting}
              className="rounded-lg px-5 py-2 text-sm font-semibold text-white transition hover:opacity-95 disabled:opacity-60"
              style={{ backgroundColor: "var(--brand-forest)" }}
            >
              {submitting ? "Zapisywanie..." : mode === "edit" ? "Zapisz zmiany" : "Zapisz zawody"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
