import { describe, expect, it } from "vitest";
import { buildDemoSnapshot } from "@/domain/demo-seed";
import {
  calculateBeatenPercentage,
  computeFullStatistics,
  haversineDistanceKm,
  median,
} from "@/stats/engine";
import type { StatsFilter } from "@/stats/types";

const BASE_FILTER: StatsFilter = {
  scope: "team",
  year: "all",
  discipline: "all",
  format: "all",
  distanceBucket: "all",
  voivodeship: "all",
  seriesName: "all",
  referenceTodayIso: "2026-12-14",
};

describe("Silnik statystyczny — reguły poprawności (sekcja 16)", () => {
  it("rozróżnia dystans wspólnej trasy drużyny (20 km) od sumy osobokilometrów (60 km)", () => {
    const snap = buildDemoSnapshot(new Date("2026-12-14T10:00:00.000Z"));
    snap.events = [
      {
        ...snap.events[0],
        id: "ev-team-20",
        name: "Wspólny Rajd 20 km",
        startDate: "2026-05-10",
        seasonYear: 2026,
        status: "zakończone",
        format: "drużynowe",
        nominalDistanceMeters: 20000,
        deletedAt: null,
      },
    ];
    snap.individualResults = [];
    snap.teamResults = [
      {
        id: "tr-1",
        eventId: "ev-team-20",
        memberUserIds: ["usr-wiesiek", "usr-marek", "usr-zbyszek"],
        status: "FIN",
        officialTimeSeconds: 7200,
        actualDistanceMeters: 20000,
        placeTeam: 2,
        totalTeams: 10,
        createdAt: "2026-05-10T12:00:00.000Z",
        updatedAt: "2026-05-10T12:00:00.000Z",
        createdBy: "usr-wiesiek",
        updatedBy: "usr-wiesiek",
        version: 1,
        deletedAt: null,
      },
    ];

    const stats = computeFullStatistics(snap, BASE_FILTER);
    expect(stats.summary.teamRouteDistanceMeters).toBe(20000);
    expect(stats.summary.personDistanceMeters).toBe(60000);
    expect(stats.summary.startsCount).toBe(1);
    expect(stats.summary.teamStartsCount).toBe(1);
  });

  it("wyklucza DNS oraz przyszłe zawody ze statystyk historycznych", () => {
    const snap = buildDemoSnapshot(new Date("2026-12-14T10:00:00.000Z"));
    snap.events = [
      {
        ...snap.events[0],
        id: "ev-past",
        startDate: "2026-04-01",
        seasonYear: 2026,
        status: "zakończone",
        nominalDistanceMeters: 10000,
        deletedAt: null,
      },
      {
        ...snap.events[0],
        id: "ev-future",
        startDate: "2027-03-01",
        seasonYear: 2027,
        status: "planowane",
        nominalDistanceMeters: 50000,
        deletedAt: null,
      },
    ];
    snap.teamResults = [];
    snap.individualResults = [
      {
        id: "ir-fin",
        eventId: "ev-past",
        userId: "usr-wiesiek",
        status: "FIN",
        officialTimeSeconds: 3600,
        actualDistanceMeters: 10000,
        createdAt: "2026-04-01T12:00:00.000Z",
        updatedAt: "2026-04-01T12:00:00.000Z",
        createdBy: "usr-wiesiek",
        updatedBy: "usr-wiesiek",
        version: 1,
        deletedAt: null,
      },
      {
        id: "ir-dns",
        eventId: "ev-past",
        userId: "usr-marek",
        status: "DNS",
        officialTimeSeconds: null,
        actualDistanceMeters: null,
        createdAt: "2026-04-01T12:00:00.000Z",
        updatedAt: "2026-04-01T12:00:00.000Z",
        createdBy: "usr-marek",
        updatedBy: "usr-marek",
        version: 1,
        deletedAt: null,
      },
      {
        id: "ir-future",
        eventId: "ev-future",
        userId: "usr-wiesiek",
        status: "FIN",
        officialTimeSeconds: 18000,
        actualDistanceMeters: 50000,
        createdAt: "2026-04-01T12:00:00.000Z",
        updatedAt: "2026-04-01T12:00:00.000Z",
        createdBy: "usr-wiesiek",
        updatedBy: "usr-wiesiek",
        version: 1,
        deletedAt: null,
      },
    ];

    const stats = computeFullStatistics(snap, BASE_FILTER);
    expect(stats.summary.startsCount).toBe(1);
    expect(stats.summary.teamRouteDistanceMeters).toBe(10000);
    expect(stats.summary.totalTimeSeconds).toBe(3600);
  });

  it("liczy średnią prędkość łączną jako suma dystansów / suma czasów i obsługuje brak danych bez zamiany na 0", () => {
    const snap = buildDemoSnapshot(new Date("2026-12-14T10:00:00.000Z"));
    snap.events = [
      {
        ...snap.events[0],
        id: "ev-1",
        startDate: "2026-01-10",
        status: "zakończone",
        nominalDistanceMeters: 10000,
        elevationGainMeters: null,
        deletedAt: null,
      },
      {
        ...snap.events[0],
        id: "ev-2",
        startDate: "2026-02-10",
        status: "zakończone",
        nominalDistanceMeters: 30000,
        elevationGainMeters: null,
        deletedAt: null,
      },
    ];
    snap.teamResults = [];
    snap.individualResults = [
      {
        id: "r1",
        eventId: "ev-1",
        userId: "usr-wiesiek",
        status: "FIN",
        officialTimeSeconds: 3600, // 1 h na 10 km
        actualDistanceMeters: 10000,
        elevationGainMeters: null,
        createdAt: "2026-01-10T10:00:00.000Z",
        updatedAt: "2026-01-10T10:00:00.000Z",
        createdBy: "usr-wiesiek",
        updatedBy: "usr-wiesiek",
        version: 1,
        deletedAt: null,
      },
      {
        id: "r2",
        eventId: "ev-2",
        userId: "usr-wiesiek",
        status: "FIN",
        officialTimeSeconds: 10800, // 3 h na 30 km -> łącznie 40 km / 4 h = 10 km/h
        actualDistanceMeters: 30000,
        elevationGainMeters: null,
        createdAt: "2026-02-10T10:00:00.000Z",
        updatedAt: "2026-02-10T10:00:00.000Z",
        createdBy: "usr-wiesiek",
        updatedBy: "usr-wiesiek",
        version: 1,
        deletedAt: null,
      },
    ];

    const stats = computeFullStatistics(snap, BASE_FILTER);
    expect(stats.summary.avgSpeedKmh).toBeCloseTo(10, 5);
    expect(stats.summary.observations.elevation).toBe(0);
    expect(stats.summary.observations.place).toBe(0);
    expect(stats.summary.bestPlace).toBeNull();
    expect(stats.summary.totalPointsEarned).toBeNull();
  });

  it("poprawnie liczy procent pokonanych przeciwników oraz obsługuje N <= 1 i medianę", () => {
    expect(calculateBeatenPercentage(10, 100)).toBeCloseTo((90 / 99) * 100, 4);
    expect(calculateBeatenPercentage(1, 10)).toBe(100);
    expect(calculateBeatenPercentage(1, 1)).toBeNull();
    expect(calculateBeatenPercentage(5, 3)).toBeNull();
    expect(median([10, 2, 30])).toBe(10);
    expect(median([10, 20])).toBe(15);
    expect(median([])).toBeNull();
  });

  it("wylicza pełny zestaw statystyk, porównania H2H i geografii na danych demo (64 wydarzenia)", () => {
    const snap = buildDemoSnapshot(new Date("2026-12-14T10:00:00.000Z"));
    const stats = computeFullStatistics(snap, BASE_FILTER);

    expect(stats.summary.uniqueEventsCount).toBe(58);
    expect(stats.comparison.perAthlete).toHaveLength(3);
    expect(stats.comparison.headToHead).toHaveLength(3);
    expect(stats.records.length).toBeGreaterThanOrEqual(8);
    expect(stats.geography.uniqueLocalities).toBeGreaterThan(5);
    expect(stats.geography.farthestTrip).not.toBeNull();
    expect(haversineDistanceKm(49.6887, 21.7706, 54.1225, 17.9811)).toBeGreaterThan(500);
  });
});
