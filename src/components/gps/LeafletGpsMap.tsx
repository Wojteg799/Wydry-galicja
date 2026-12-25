"use client";

import React, { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { AnalyzedTrack } from "@/gps/types";
import type { UUID } from "@/domain/types";

export interface RenderedTrackLayer {
  id: UUID;
  label: string;
  color: string;
  visible: boolean;
  analyzed: AnalyzedTrack;
}

export interface PlaybackMarkerState {
  trackId: UUID;
  label: string;
  color: string;
  lat: number;
  lon: number;
}

export interface LeafletGpsMapProps {
  tracks: RenderedTrackLayer[];
  showKmMarkers?: boolean;
  showStops?: boolean;
  showDirectionArrows?: boolean;
  hoverPoint?: { lat: number; lon: number; label?: string } | null;
  playbackMarkers?: PlaybackMarkerState[];
  addCheckpointMode?: boolean;
  onAddCheckpoint?: (lat: number, lon: number) => void;
  heightClassName?: string;
}

function escapeHtml(raw: string): string {
  return raw
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function badgeIcon(text: string, bg: string, size = 22): L.DivIcon {
  return L.divIcon({
    className: "",
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${bg};color:#fff;border:2px solid #fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:10px;box-shadow:0 2px 6px rgba(0,0,0,0.4);">${escapeHtml(text)}</div>`,
  });
}

function arrowIcon(angleDeg: number, color: string): L.DivIcon {
  return L.divIcon({
    className: "",
    iconSize: [16, 16],
    iconAnchor: [8, 8],
    html: `<div style="transform:rotate(${angleDeg}deg);color:${color};font-weight:900;font-size:14px;line-height:16px;text-shadow:0 0 3px #fff;">▲</div>`,
  });
}

function computeBearingDeg(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLon = toRad(lon2 - lon1);
  const y = Math.sin(dLon) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLon);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export function LeafletGpsMap({
  tracks,
  showKmMarkers = true,
  showStops = true,
  showDirectionArrows = true,
  hoverPoint = null,
  playbackMarkers = [],
  addCheckpointMode = false,
  onAddCheckpoint,
  heightClassName = "h-[460px]",
}: LeafletGpsMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const staticLayerRef = useRef<L.LayerGroup | null>(null);
  const dynamicLayerRef = useRef<L.LayerGroup | null>(null);
  const lastFitSigRef = useRef<string>("");

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [49.43, 20.93],
      zoom: 12,
      zoomControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 18,
    }).addTo(map);

    staticLayerRef.current = L.layerGroup().addTo(map);
    dynamicLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      staticLayerRef.current = null;
      dynamicLayerRef.current = null;
    };
  }, []);

  // Tryb dodawania ręcznego punktu kontrolnego
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const onClick = (e: L.LeafletMouseEvent) => {
      if (addCheckpointMode && onAddCheckpoint) {
        onAddCheckpoint(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
      }
    };
    map.on("click", onClick);
    if (containerRef.current) {
      containerRef.current.style.cursor = addCheckpointMode ? "crosshair" : "";
    }
    return () => {
      map.off("click", onClick);
    };
  }, [addCheckpointMode, onAddCheckpoint]);

  // Rysowanie tras, znaczników km, postojów, strzałek i punktów kontrolnych
  useEffect(() => {
    const map = mapRef.current;
    const group = staticLayerRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const allCoords: [number, number][] = [];

    const visibleTracks = tracks.filter((t) => t.visible);

    for (const track of visibleTracks) {
      const { analyzed, color, label } = track;
      const pts = analyzed.points;
      if (pts.length === 0) continue;

      // Rysuj każdy segment osobno (wielosegmentowe trasy bez sztucznej linii prostej między przerwami)
      const segMap = new Map<number, [number, number][]>();
      for (const mp of analyzed.simplifiedMapPoints) {
        const arr = segMap.get(mp.segmentIndex) ?? [];
        arr.push([mp.lat, mp.lon]);
        allCoords.push([mp.lat, mp.lon]);
        segMap.set(mp.segmentIndex, arr);
      }

      for (const segCoords of segMap.values()) {
        if (segCoords.length >= 2) {
          L.polyline(segCoords, { color, weight: 4, opacity: 0.88 })
            .bindTooltip(label)
            .addTo(group);
        }
      }

      // Start i Meta
      const first = pts[0];
      const last = pts[pts.length - 1];
      L.marker([first.lat, first.lon], { icon: badgeIcon("S", "#15803d", 22) })
        .bindTooltip(`Start — ${label}`)
        .addTo(group);
      L.marker([last.lat, last.lon], { icon: badgeIcon("M", "#b91c1c", 22) })
        .bindTooltip(`Meta — ${label}`)
        .addTo(group);

      // Strzałki kierunku (co ~15% trasy)
      if (showDirectionArrows && pts.length > 10) {
        const step = Math.max(4, Math.floor(pts.length / 7));
        for (let i = step; i < pts.length - 2; i += step) {
          const p1 = pts[i];
          const p2 = pts[Math.min(pts.length - 1, i + 2)];
          if (p1.segmentIndex !== p2.segmentIndex) continue;
          const bearing = computeBearingDeg(p1.lat, p1.lon, p2.lat, p2.lon);
          L.marker([p1.lat, p1.lon], {
            icon: arrowIcon(bearing, color),
            interactive: false,
          }).addTo(group);
        }
      }

      // Znaczniki kilometrowe
      if (showKmMarkers) {
        let nextKm = 1000;
        let kmNum = 1;
        for (const p of pts) {
          if (p.cumulativeDistanceMeters >= nextKm) {
            L.marker([p.lat, p.lon], { icon: badgeIcon(String(kmNum), color, 20) })
              .bindTooltip(`${label}: ${kmNum} km`)
              .addTo(group);
            kmNum += 1;
            nextKm += 1000;
          }
        }
      }

      // Wykryte postoje
      if (showStops) {
        for (const st of analyzed.metrics.stops) {
          L.marker([st.lat, st.lon], { icon: badgeIcon("P", "#b45309", 18) })
            .bindTooltip(`${label}: postój ${st.durationSeconds} s`)
            .addTo(group);
        }
      }

      // Punkty kontrolne (z pliku WPT lub dodane ręcznie)
      for (const cp of analyzed.checkpoints) {
        if (cp.lat !== null && cp.lat !== undefined && cp.lon !== null && cp.lon !== undefined) {
          L.marker([cp.lat, cp.lon], { icon: badgeIcon("PK", "#7c3aed", 22) })
            .bindTooltip(`${cp.name} (${label})`)
            .addTo(group);
        }
      }
    }

    const fitSig = visibleTracks.map((t) => `${t.id}:${t.analyzed.points.length}`).join("|");
    if (allCoords.length > 1 && fitSig !== lastFitSigRef.current) {
      lastFitSigRef.current = fitSig;
      map.fitBounds(L.latLngBounds(allCoords), { padding: [35, 35], maxZoom: 15 });
    }
  }, [tracks, showKmMarkers, showStops, showDirectionArrows]);

  // Warstwa dynamiczna: punkt najechany na wykresie wysokościowym + animowane punkty odtwarzania
  useEffect(() => {
    const group = dynamicLayerRef.current;
    if (!group) return;
    group.clearLayers();

    if (hoverPoint) {
      L.circleMarker([hoverPoint.lat, hoverPoint.lon], {
        radius: 8,
        color: "#141c17",
        fillColor: "#f59e0b",
        fillOpacity: 1,
        weight: 2,
      })
        .bindTooltip(hoverPoint.label ?? "Wybrany punkt profilu")
        .addTo(group);
    }

    for (const pm of playbackMarkers) {
      L.marker([pm.lat, pm.lon], {
        icon: L.divIcon({
          className: "",
          iconSize: [26, 26],
          iconAnchor: [13, 13],
          html: `<div style="width:26px;height:26px;border-radius:9999px;background:${pm.color};border:3px solid #ffffff;box-shadow:0 0 0 3px ${pm.color}55;display:flex;align-items:center;justify-content:center;color:#fff;font-size:10px;font-weight:800;">${escapeHtml(pm.label.slice(0, 1))}</div>`,
        }),
      })
        .bindTooltip(pm.label)
        .addTo(group);
    }
  }, [hoverPoint, playbackMarkers]);

  return (
    <div
      ref={containerRef}
      className={`relative z-0 isolate w-full overflow-hidden rounded-2xl border ${heightClassName}`}
      style={{ borderColor: "var(--border-subtle)" }}
    />
  );
}
