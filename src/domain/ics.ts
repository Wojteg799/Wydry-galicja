import type { Event } from "./types";

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function toIcsDate(dateStr: string): string {
  return dateStr.replace(/-/g, "");
}

function nextDayIcs(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map((n) => Number.parseInt(n, 10));
  const dt = new Date(Date.UTC(y, m - 1, d + 1));
  const yyyy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yyyy}${mm}${dd}`;
}

export function generateEventIcs(event: Event): string {
  const start = toIcsDate(event.startDate);
  const endExclusive = nextDayIcs(event.endDate ?? event.startDate);
  const locationParts = [event.location.locality, event.location.voivodeship, event.location.country]
    .filter(Boolean)
    .join(", ");

  const descriptionLines = [
    `Dyscyplina: ${event.discipline}`,
    event.nominalDistanceMeters
      ? `Dystans nominalny: ${(event.nominalDistanceMeters / 1000).toFixed(1)} km`
      : null,
    event.logistics?.departureTime ? `Wyjazd: ${event.logistics.departureTime}` : null,
    event.logistics?.meetingPlace ? `Miejsce zbiórki: ${event.logistics.meetingPlace}` : null,
    event.notes ? `Notatki: ${event.notes}` : null,
  ].filter(Boolean);

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Wydry Galicja//Kalendarz Zawodow//PL",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${event.id}@wydry-galicja.local`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").split(".")[0]}Z`,
    `DTSTART;VALUE=DATE:${start}`,
    `DTEND;VALUE=DATE:${endExclusive}`,
    `SUMMARY:${escapeIcsText(event.name)}`,
    locationParts ? `LOCATION:${escapeIcsText(locationParts)}` : null,
    descriptionLines.length > 0
      ? `DESCRIPTION:${escapeIcsText(descriptionLines.join("\n"))}`
      : null,
    "END:VEVENT",
    "END:VCALENDAR",
  ]
    .filter(Boolean)
    .join("\r\n");
}
