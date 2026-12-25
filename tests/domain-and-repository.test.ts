import { describe, expect, it } from "vitest";
import { buildDemoSnapshot, TEAM_USERS } from "@/domain/demo-seed";
import { generateEventIcs } from "@/domain/ics";
import {
  formatDistanceKm,
  formatDurationSeconds,
  formatPaceMinPerKm,
  formatSpeedKmh,
  parseDurationToSeconds,
} from "@/domain/time";
import {
  LocalSnapshotRepository,
  MemorySnapshotBackend,
} from "@/repositories/local-store";

describe("Narzędzia czasu i dystansu", () => {
  it("formatuje czasy w sekundach jako HH:MM:SS, również powyżej 24 godzin", () => {
    expect(formatDurationSeconds(0)).toBe("00:00:00");
    expect(formatDurationSeconds(3661)).toBe("01:01:01");
    expect(formatDurationSeconds(25 * 3600 + 30 * 60 + 45)).toBe("25:30:45");
    expect(formatDurationSeconds(null)).toBe("—");
  });

  it("parsuje format GG:MM:SS oraz MM:SS i odrzuca niepoprawne minuty/sekundy", () => {
    expect(parseDurationToSeconds("04:15:30")).toBe(4 * 3600 + 15 * 60 + 30);
    expect(parseDurationToSeconds("26:05:09")).toBe(26 * 3600 + 5 * 60 + 9);
    expect(parseDurationToSeconds("45:10")).toBe(45 * 60 + 10);
    expect(parseDurationToSeconds("   ")).toBeNull();
    expect(() => parseDurationToSeconds("01:65:00")).toThrow();
    expect(() => parseDurationToSeconds("01:10:60")).toThrow();
  });

  it("poprawnie formatuje dystans, tempo i prędkość", () => {
    expect(formatDistanceKm(52400, 1)).toBe("52,4 km");
    expect(formatPaceMinPerKm(10000, 3000)).toBe("5:00 min/km");
    expect(formatSpeedKmh(20000, 7200)).toBe("10,00 km/h");
  });
});

describe("Zespół i generator danych demonstracyjnych", () => {
  it("zawiera dokładnie trzech zawodników: Wiesiek, Marek, Zbyszek", () => {
    expect(TEAM_USERS.map((u) => u.firstName)).toEqual(["Wiesiek", "Marek", "Zbyszek"]);
  });

  it("generuje co najmniej 60 wydarzeń z wynikami, przyszłymi startami oraz DNF/DNS/DSQ", () => {
    const snap = buildDemoSnapshot(new Date("2026-12-14T10:00:00.000Z"));
    expect(snap.events.length).toBeGreaterThanOrEqual(60);
    expect(snap.events.some((e) => e.status === "planowane" || e.status === "potwierdzone")).toBe(
      true,
    );
    expect(snap.events.some((e) => e.datePrecision !== "day")).toBe(true);
    expect(snap.individualResults.some((r) => r.status === "DNF")).toBe(true);
    expect(snap.individualResults.some((r) => r.status === "DNS")).toBe(true);
    expect(snap.individualResults.some((r) => r.status === "DSQ")).toBe(true);
    expect(snap.teamResults.length).toBeGreaterThan(0);
  });
});

describe("LocalSnapshotRepository — operacje CRUD, wyniki i kopie zapasowe", () => {
  it("zapisuje zawody, trzy niezależne czasy biegów, wynik drużynowy oraz eksportuje/importuje kopię", async () => {
    const repo = new LocalSnapshotRepository(new MemorySnapshotBackend());
    await repo.clearToEmptyData();

    const created = await repo.saveEvent(
      {
        name: "Górski Test Biegowy",
        startDate: "2026-08-15",
        datePrecision: "day",
        discipline: "Bieg górski",
        format: "mieszane",
        status: "zakończone",
        locality: "Cisna",
        country: "Polska",
        nominalDistanceMeters: 30000,
      },
      "usr-wiesiek",
    );

    await repo.upsertIndividualResult(
      {
        eventId: created.id,
        userId: "usr-wiesiek",
        status: "FIN",
        officialTimeSeconds: 11400,
        actualDistanceMeters: 30500,
        placeOpen: 12,
        totalClassifiedOpen: 120,
      },
      "usr-wiesiek",
    );

    await repo.upsertIndividualResult(
      {
        eventId: created.id,
        userId: "usr-marek",
        status: "FIN",
        officialTimeSeconds: 10800,
        actualDistanceMeters: 30500,
        placeOpen: 7,
        totalClassifiedOpen: 120,
      },
      "usr-marek",
    );

    await repo.upsertIndividualResult(
      {
        eventId: created.id,
        userId: "usr-zbyszek",
        status: "DNF",
        officialTimeSeconds: 6000,
        actualDistanceMeters: 16000,
      },
      "usr-zbyszek",
    );

    await repo.upsertTeamResult(
      {
        eventId: created.id,
        memberUserIds: ["usr-wiesiek", "usr-marek", "usr-zbyszek"],
        teamName: "Wydry Galicja",
        status: "FIN",
        officialTimeSeconds: 11400,
        placeTeam: 3,
        totalTeams: 24,
      },
      "usr-wiesiek",
    );

    await repo.setParticipation(created.id, "usr-zbyszek", "jade", "usr-zbyszek");

    const snap = await repo.loadSnapshot();
    expect(snap.events).toHaveLength(1);
    expect(snap.individualResults).toHaveLength(3);
    expect(snap.teamResults).toHaveLength(1);
    expect(
      snap.participations.find((p) => p.eventId === created.id && p.userId === "usr-zbyszek")
        ?.status,
    ).toBe("jade");

    // Eksport i import kopii zapasowej
    const exported = await repo.exportSnapshot();
    const repo2 = new LocalSnapshotRepository(new MemorySnapshotBackend());
    await repo2.importSnapshot(exported);
    const restored = await repo2.loadSnapshot();
    expect(restored.events).toHaveLength(1);
    expect(restored.individualResults[1].officialTimeSeconds).toBe(10800);

    // Miękkie usuwanie i przywrócenie
    await repo.softDeleteEvent(created.id, "usr-marek");
    expect((await repo.loadSnapshot()).events[0].deletedAt).not.toBeNull();
    await repo.restoreEvent(created.id, "usr-marek");
    expect((await repo.loadSnapshot()).events[0].deletedAt).toBeNull();

    // Duplikowanie kolejnej edycji i generowanie ICS
    const dup = await repo.duplicateEventAsNextEdition(created.id, "usr-wiesiek");
    expect(dup.seasonYear).toBe(2027);
    expect(generateEventIcs(dup)).toContain("BEGIN:VEVENT");
  });
});
