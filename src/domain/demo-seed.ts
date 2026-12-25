import {
  CURRENT_SCHEMA_VERSION,
  type AppSnapshot,
  type Discipline,
  type Event,
  type EventFormat,
  type EventStatus,
  type FinishStatus,
  type IndividualResult,
  type Participation,
  type ParticipationStatus,
  type TeamResult,
  type User,
} from "./types";

export const TEAM_USERS: User[] = [
  {
    id: "usr-wiesiek",
    firstName: "Wiesiek",
    nickname: "Wiesiek",
    color: "#FF6900",
    gpsTrackColor: "#FF6900",
    description: "Nawigator i miłośnik długich marszów na orientację.",
    joinedDate: "2018-04-12",
    createdAt: "2024-01-01T00:00:00.000Z",
    updatedAt: "2024-01-01T00:00:00.000Z",
    createdBy: "usr-wiesiek",
    updatedBy: "usr-wiesiek",
    version: 1,
    deletedAt: null,
    preferences: {
      theme: "light",
      accentColor: "#D97706",
      defaultCalendarView: "month",
      defaultStatsScope: "team",
      defaultStatsPeriod: "all",
      units: "metric",
    },
  },
  {
    id: "usr-marek",
    firstName: "Marek",
    nickname: "Marek",
    color: "#005338",
    gpsTrackColor: "#005338",
    description: "Specjalista od biegów górskich i analizy statystyk.",
    joinedDate: "2018-04-12",
    createdAt: "2024-01-01T00:00:00.000Z",
    updatedAt: "2024-01-01T00:00:00.000Z",
    createdBy: "usr-marek",
    updatedBy: "usr-marek",
    version: 1,
    deletedAt: null,
    preferences: {
      theme: "light",
      accentColor: "#D97706",
      defaultCalendarView: "month",
      defaultStatsScope: "mine",
      defaultStatsPeriod: "all",
      units: "metric",
    },
  },
  {
    id: "usr-zbyszek",
    firstName: "Zbyszek",
    nickname: "Zbyszek",
    color: "#0369A1",
    gpsTrackColor: "#0284C7",
    description: "Wytrwały piechur długodystansowy i fotograf szlaków.",
    joinedDate: "2019-06-01",
    createdAt: "2024-01-01T00:00:00.000Z",
    updatedAt: "2024-01-01T00:00:00.000Z",
    createdBy: "usr-zbyszek",
    updatedBy: "usr-zbyszek",
    version: 1,
    deletedAt: null,
    preferences: {
      theme: "light",
      accentColor: "#D97706",
      defaultCalendarView: "month",
      defaultStatsScope: "team",
      defaultStatsPeriod: "current_year",
      units: "metric",
    },
  },
];

const LOCATIONS: Array<{ locality: string; voivodeship: string; lat: number; lon: number }> = [
  { locality: "Krosno", voivodeship: "podkarpackie", lat: 49.6887, lon: 21.7706 },
  { locality: "Sanok", voivodeship: "podkarpackie", lat: 49.5557, lon: 22.2056 },
  { locality: "Cisna", voivodeship: "podkarpackie", lat: 49.2116, lon: 22.3316 },
  { locality: "Ustrzyki Górne", voivodeship: "podkarpackie", lat: 49.1049, lon: 22.6438 },
  { locality: "Limanowa", voivodeship: "małopolskie", lat: 49.7064, lon: 20.4222 },
  { locality: "Krynica-Zdrój", voivodeship: "małopolskie", lat: 49.4222, lon: 20.9594 },
  { locality: "Szczawnica", voivodeship: "małopolskie", lat: 49.4231, lon: 20.4831 },
  { locality: "Węgierska Górka", voivodeship: "śląskie", lat: 49.6122, lon: 19.1197 },
  { locality: "Ustroń", voivodeship: "śląskie", lat: 49.7192, lon: 18.8021 },
  { locality: "Zwierzyniec", voivodeship: "lubelskie", lat: 50.6108, lon: 22.9669 },
  { locality: "Kościerzyna", voivodeship: "pomorskie", lat: 54.1225, lon: 17.9811 },
  { locality: "Szklarska Poręba", voivodeship: "dolnośląskie", lat: 50.8266, lon: 15.5228 },
  { locality: "Kudowa-Zdrój", voivodeship: "dolnośląskie", lat: 50.4426, lon: 16.2422 },
  { locality: "Rymanów-Zdrój", voivodeship: "podkarpackie", lat: 49.5529, lon: 21.8551 },
];

const RACE_TEMPLATES: Array<{ name: string; discipline: Discipline; distKm: number; elevM: number }> = [
  { name: "Rajd Pieszy Kierat", discipline: "Rajd pieszy", distKm: 100, elevM: 3800 },
  { name: "Harpagan — Trasa Piesza", discipline: "Marsz na orientację", distKm: 50, elevM: 750 },
  { name: "Puchar Galicji w MnO", discipline: "Marsz na orientację", distKm: 24, elevM: 560 },
  { name: "Łemkowyna Trail", discipline: "Bieg górski", distKm: 48, elevM: 2150 },
  { name: "Bieg Rzeźnika", discipline: "Bieg górski", distKm: 82, elevM: 3400 },
  { name: "Bieszczadzki Marsz na Orientację", discipline: "Marsz na orientację", distKm: 32, elevM: 940 },
  { name: "Zimowy Janosik", discipline: "Bieg górski", distKm: 35, elevM: 1450 },
  { name: "Puchar Roztocza BnO", discipline: "Bieg na orientację", distKm: 14.5, elevM: 310 },
  { name: "Beskidzka Setka", discipline: "Rajd pieszy", distKm: 100, elevM: 4100 },
  { name: "Nocny Patrol Pogórza", discipline: "Bieg terenowy", distKm: 21, elevM: 480 },
  { name: "Sudecka Żyleta", discipline: "Rajd pieszy", distKm: 62, elevM: 2300 },
  { name: "Krośnieńska Dycha Terenowa", discipline: "Bieg terenowy", distKm: 10.5, elevM: 190 },
];

/**
 * Generuje deterministyczny zestaw 64 wydarzeń z kilku sezonów (2021–2027),
 * zawierający starty indywidualne, drużynowe, niepełne daty oraz przypadki DNF/DNS/DSQ.
 */
export function buildDemoSnapshot(now = new Date()): AppSnapshot {
  const nowIso = now.toISOString();
  const events: Event[] = [];
  const participations: Participation[] = [];
  const individualResults: IndividualResult[] = [];
  const teamResults: TeamResult[] = [];

  // 58 wydarzeń historycznych (2021–2026) + 6 nadchodzących (końcówka 2026 i 2027)
  const totalCount = 64;

  for (let i = 0; i < totalCount; i++) {
    const template = RACE_TEMPLATES[i % RACE_TEMPLATES.length];
    const loc = LOCATIONS[i % LOCATIONS.length];
    const isUpcoming = i >= 58;
    const isIncompleteHistorical = i < 4; // Kilka starszych wspomnień z niepełną datą

    let year = 2021 + Math.floor((i / 58) * 6);
    if (year > 2026) year = 2026;
    if (isUpcoming) {
      year = i >= 60 ? 2027 : 2026;
    }

    const monthNum = isUpcoming ? ((i - 58) % 6) + 1 : ((i * 5) % 11) + 1;
    const dayNum = ((i * 7) % 25) + 2;

    const startDate = isUpcoming
      ? i === 58
        ? "2026-12-20"
        : i === 59
          ? "2026-12-28"
          : `${year}-${String(monthNum).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`
      : isIncompleteHistorical
        ? `${year}-01-01`
        : `${year}-${String(monthNum).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;

    const datePrecision = isIncompleteHistorical ? (i % 2 === 0 ? "year" : "month") : "day";
    const isTwoDay = template.distKm >= 80 && !isIncompleteHistorical;
    const endDate = isTwoDay
      ? `${year}-${String(monthNum).padStart(2, "0")}-${String(dayNum + 1).padStart(2, "0")}`
      : null;

    const isTeamEvent = i % 4 === 1;
    const formatType: EventFormat = isTeamEvent
      ? "drużynowe"
      : i % 9 === 0
        ? "mieszane"
        : "indywidualne";

    const status: EventStatus = isUpcoming
      ? i === 58
        ? "potwierdzone"
        : "planowane"
      : "zakończone";

    const eventId = `evt-demo-${String(i + 1).padStart(3, "0")}`;
    const creator = TEAM_USERS[i % 3].id;

    events.push({
      id: eventId,
      name: `${template.name}${i % 3 === 0 ? ` — ${loc.locality}` : ""}`,
      edition: `${year}`,
      startDate,
      endDate,
      startTime: isUpcoming ? "08:00" : undefined,
      datePrecision,
      seasonYear: year,
      discipline: template.discipline,
      format: formatType,
      status,
      organizer: `Klub Turystyczny ${loc.locality}`,
      seriesName: i % 3 === 0 ? "Puchar Galicji" : undefined,
      location: {
        locality: loc.locality,
        voivodeship: loc.voivodeship,
        country: "Polska",
        latitude: loc.lat,
        longitude: loc.lon,
      },
      categories: [],
      stages: [],
      nominalDistanceMeters: Math.round(template.distKm * 1000),
      elevationGainMeters: isIncompleteHistorical ? null : template.elevM,
      participantsTotal: isIncompleteHistorical ? null : 70 + (i % 15) * 20,
      logistics: isUpcoming
        ? {
            departureTime: "05:30",
            meetingPlace: "Krosno — Parking przy rynku",
            driverUserId: TEAM_USERS[i % 3].id,
            entryFeePln: 90 + (i % 4) * 30,
          }
        : undefined,
      notes: isIncompleteHistorical
        ? "Archiwalny start uzupełniony z pamięci — dokładny dzień i przewyższenie nieznane."
        : undefined,
      createdAt: nowIso,
      updatedAt: nowIso,
      createdBy: creator,
      updatedBy: creator,
      version: 1,
      deletedAt: null,
    });

    // Deklaracje uczestnictwa dla każdego z 3 zawodników
    for (let uIdx = 0; uIdx < TEAM_USERS.length; uIdx++) {
      const user = TEAM_USERS[uIdx];
      let pStatus: ParticipationStatus = "jade";
      if (isUpcoming) {
        pStatus = (i + uIdx) % 3 === 0 ? "jade" : (i + uIdx) % 3 === 1 ? "nie_wiem" : "nie_jade";
      } else {
        pStatus = (i + uIdx) % 7 === 0 ? "nie_jade" : "jade";
      }

      participations.push({
        id: `part-${eventId}-${user.id}`,
        eventId,
        userId: user.id,
        status: pStatus,
        createdAt: nowIso,
        updatedAt: nowIso,
        createdBy: user.id,
        updatedBy: user.id,
        version: 1,
        deletedAt: null,
      });
    }

    // Wyniki historyczne
    if (!isUpcoming) {
      const totalPeople = 70 + (i % 15) * 20;
      const baseHours = template.distKm / (template.discipline === "Bieg górski" ? 7.5 : 4.8);

      if (isTeamEvent) {
        const members =
          i % 8 === 1
            ? [TEAM_USERS[0].id, TEAM_USERS[1].id, TEAM_USERS[2].id]
            : [TEAM_USERS[0].id, TEAM_USERS[1 + (i % 2)].id];
        const teamStatus: FinishStatus = i === 25 ? "DNF" : "FIN";
        const timeSec =
          teamStatus === "FIN" ? Math.round(baseHours * 3600 + (i % 5) * 720) : Math.round(baseHours * 1800);

        teamResults.push({
          id: `tres-${eventId}`,
          eventId,
          memberUserIds: members,
          teamName: "Wydry Galicja",
          status: teamStatus,
          officialTimeSeconds: isIncompleteHistorical ? null : timeSec,
          actualDistanceMeters: Math.round((template.distKm + 1.4) * 1000),
          elevationGainMeters: isIncompleteHistorical ? null : template.elevM,
          placeTeam: teamStatus === "FIN" ? ((i % 12) + 1) : null,
          totalTeams: Math.round(totalPeople / 2.5),
          notes: "Wspólny start drużynowy.",
          createdAt: nowIso,
          updatedAt: nowIso,
          createdBy: creator,
          updatedBy: creator,
          version: 1,
          deletedAt: null,
        });
      } else {
        for (let uIdx = 0; uIdx < TEAM_USERS.length; uIdx++) {
          const user = TEAM_USERS[uIdx];
          // Nie każdy startuje w każdych zawodach
          if ((i + uIdx) % 6 === 5) continue;

          let fStatus: FinishStatus = "FIN";
          if (i === 12 && uIdx === 2) fStatus = "DNF";
          else if (i === 18 && uIdx === 1) fStatus = "DNS";
          else if (i === 31 && uIdx === 0) fStatus = "DSQ";
          else if ((i + uIdx) % 19 === 0) fStatus = "DNF";

          const paceFactor = 1 + uIdx * 0.04 + (i % 4) * 0.02;
          const timeSec =
            fStatus === "DNS" || isIncompleteHistorical
              ? null
              : Math.round(baseHours * 3600 * paceFactor);

          const distM =
            fStatus === "DNS"
              ? null
              : fStatus === "DNF"
                ? Math.round(template.distKm * 620)
                : Math.round((template.distKm + 0.8 + uIdx * 0.2) * 1000);

          const placeOpen =
            fStatus === "FIN" && !isIncompleteHistorical
              ? Math.max(1, ((i * 3 + uIdx * 7) % Math.max(10, Math.floor(totalPeople * 0.5))) + 1)
              : null;

          individualResults.push({
            id: `ires-${eventId}-${user.id}`,
            eventId,
            userId: user.id,
            status: fStatus,
            officialTimeSeconds: timeSec,
            actualDistanceMeters: distM,
            elevationGainMeters:
              fStatus === "DNS" || isIncompleteHistorical ? null : template.elevM,
            placeOpen,
            totalClassifiedOpen: isIncompleteHistorical ? null : totalPeople,
            checkpointsFound: template.discipline.includes("orientację") && fStatus === "FIN" ? 18 : null,
            checkpointsMissed: fStatus === "DNF" ? 3 : 0,
            createdAt: nowIso,
            updatedAt: nowIso,
            createdBy: user.id,
            updatedBy: user.id,
            version: 1,
            deletedAt: null,
          });
        }
      }
    }
  }

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    exportedAt: nowIso,
    isDemoData: true,
    users: TEAM_USERS,
    events,
    participations,
    individualResults,
    teamResults,
    gpsActivities: [],
    settings: {
      id: "global",
      teamName: "Wydry Galicja",
      baseLocality: "Krosno",
      baseLatitude: 49.6887,
      baseLongitude: 21.7706,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      updatedAt: nowIso,
    },
  };
}
