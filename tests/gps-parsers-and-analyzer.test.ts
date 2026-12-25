import { describe, expect, it } from "vitest";
import { analyzeGpsTrack } from "@/gps/analyzer";
import { compactAnalyzedTrack, estimateJsonByteSize, expandCompactTrack } from "@/gps/compact";
import { detectGpsFormat, parseGpxString, parseTcxString } from "@/gps/parsers";

const SAMPLE_GPX = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1">
  <metadata><name>Testowa Pętla</name></metadata>
  <wpt lat="49.4222" lon="20.9594"><name>PK1</name></wpt>
  <trk>
    <trkseg>
      <trkpt lat="49.4200" lon="20.9500"><ele>500</ele><time>2026-10-17T08:00:00Z</time><extensions><hr>135</hr></extensions></trkpt>
      <trkpt lat="49.4245" lon="20.9500"><ele>540</ele><time>2026-10-17T08:04:00Z</time><extensions><hr>145</hr></extensions></trkpt>
      <!-- Nierealistyczny skok GPS (ponad 100 km w 1 sekundę) -->
      <trkpt lat="50.5000" lon="22.0000"><ele>200</ele><time>2026-10-17T08:04:01Z</time></trkpt>
      <!-- Postój 60 s w tym samym miejscu -->
      <trkpt lat="49.4245" lon="20.9500"><ele>540</ele><time>2026-10-17T08:05:00Z</time><extensions><hr>118</hr></extensions></trkpt>
      <trkpt lat="49.4300" lon="20.9500"><ele>520</ele><time>2026-10-17T08:10:00Z</time><extensions><hr>142</hr></extensions></trkpt>
    </trkseg>
  </trk>
</gpx>`;

const SAMPLE_TCX = `<?xml version="1.0" encoding="UTF-8"?>
<TrainingCenterDatabase>
  <Activities><Activity><Id>Bieg TCX</Id><Lap><Track>
    <Trackpoint>
      <Time>2026-09-01T07:00:00Z</Time>
      <Position><LatitudeDegrees>49.6800</LatitudeDegrees><LongitudeDegrees>21.7700</LongitudeDegrees></Position>
      <AltitudeMeters>310</AltitudeMeters>
      <HeartRateBpm><Value>140</Value></HeartRateBpm>
    </Trackpoint>
    <Trackpoint>
      <Time>2026-09-01T07:05:00Z</Time>
      <Position><LatitudeDegrees>49.6890</LatitudeDegrees><LongitudeDegrees>21.7700</LongitudeDegrees></Position>
      <AltitudeMeters>330</AltitudeMeters>
      <HeartRateBpm><Value>152</Value></HeartRateBpm>
    </Trackpoint>
  </Track></Lap></Activity></Activities>
</TrainingCenterDatabase>`;

const GPX_WITHOUT_TIME_OR_ELE = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1">
  <trk><trkseg>
    <trkpt lat="49.4200" lon="20.9500"></trkpt>
    <trkpt lat="49.4290" lon="20.9500"></trkpt>
  </trkseg></trk>
</gpx>`;

describe("Parsery i analizator tras GPS", () => {
  it("rozpoznaje formaty plików z zegarków", () => {
    expect(detectGpsFormat("bieg.gpx")).toBe("GPX");
    expect(detectGpsFormat("trening.TCX")).toBe("TCX");
    expect(detectGpsFormat("garmin.fit")).toBe("FIT");
  });

  it("parsuje GPX, odfiltrowuje skok GPS, wykrywa postoje i wylicza metryki", () => {
    const raw = parseGpxString(SAMPLE_GPX);
    expect(raw.trackName).toBe("Testowa Pętla");
    expect(raw.waypoints).toHaveLength(1);

    const analyzed = analyzeGpsTrack(raw);
    expect(analyzed.metrics.filteredJumpCount).toBe(1);
    expect(analyzed.metrics.hasTimestamps).toBe(true);
    expect(analyzed.metrics.hasElevation).toBe(true);
    expect(analyzed.metrics.hasHeartRate).toBe(true);
    expect(analyzed.metrics.totalTimeSeconds).toBe(600);
    expect(analyzed.metrics.stops.length).toBeGreaterThanOrEqual(1);
    expect(analyzed.metrics.distanceMeters).toBeGreaterThan(1000);
    expect(analyzed.metrics.distanceMeters).toBeLessThan(1500);
    expect(analyzed.metrics.kmSplits.length).toBeGreaterThanOrEqual(1);
  });

  it("parsuje TCX i wylicza dystans, czas oraz tętno", () => {
    const raw = parseTcxString(SAMPLE_TCX);
    const analyzed = analyzeGpsTrack(raw);
    expect(analyzed.format).toBe("TCX");
    expect(analyzed.metrics.totalTimeSeconds).toBe(300);
    expect(analyzed.metrics.distanceMeters).toBeGreaterThan(950);
    expect(analyzed.metrics.avgHeartRate).toBe(146);
    expect(analyzed.metrics.maxHeartRate).toBe(152);
  });

  it("nie generuje fałszywych metryk czasu ani wysokości, gdy plik ich nie posiada", () => {
    const raw = parseGpxString(GPX_WITHOUT_TIME_OR_ELE);
    const analyzed = analyzeGpsTrack(raw);
    expect(analyzed.metrics.hasTimestamps).toBe(false);
    expect(analyzed.metrics.hasElevation).toBe(false);
    expect(analyzed.metrics.totalTimeSeconds).toBeNull();
    expect(analyzed.metrics.movingTimeSeconds).toBeNull();
    expect(analyzed.metrics.avgSpeedKmh).toBeNull();
    expect(analyzed.metrics.elevationGainMeters).toBeNull();
    expect(analyzed.metrics.distanceMeters).toBeGreaterThan(900);
  });

  it("odchudza długą trasę do małego JSON i odtwarza ją poprawnie dla mapy oraz odtwarzacza", () => {
    const startMs = Date.parse("2026-10-17T08:00:00Z");
    const ptsXml: string[] = [];
    for (let i = 0; i < 3000; i++) {
      const lat = 49.42 + i * 0.00003;
      const lon = 20.95 + Math.sin(i / 50) * 0.001;
      const ele = 550 + Math.round(Math.sin(i / 100) * 80);
      const iso = new Date(startMs + i * 5000).toISOString();
      ptsXml.push(`<trkpt lat="${lat.toFixed(6)}" lon="${lon.toFixed(6)}"><ele>${ele}</ele><time>${iso}</time></trkpt>`);
    }
    const bigGpx = `<?xml version="1.0"?><gpx version="1.1"><trk><trkseg>${ptsXml.join("")}</trkseg></trk></gpx>`;
    const analyzed = analyzeGpsTrack(parseGpxString(bigGpx));
    const compact = compactAnalyzedTrack(analyzed, 600);
    const jsonBytes = estimateJsonByteSize(compact);

    expect(compact.rawPointCount).toBe(3000);
    expect(compact.pts.length).toBeLessThanOrEqual(602);
    expect(jsonBytes).toBeLessThan(bigGpx.length / 4);

    const expanded = expandCompactTrack(compact);
    expect(expanded.points.length).toBe(compact.pts.length);
    expect(expanded.metrics.distanceMeters).toBe(analyzed.metrics.distanceMeters);
    expect(expanded.points[expanded.points.length - 1].elapsedSeconds).toBe(
      analyzed.metrics.totalTimeSeconds,
    );
  });
});
