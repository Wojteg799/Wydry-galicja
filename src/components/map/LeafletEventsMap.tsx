"use client";

import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { formatDistanceKm, formatDurationSeconds } from "@/domain/time";
import type { Event, IndividualResult, TeamResult, User, UUID } from "@/domain/types";

export interface MapMarkerItem {
  event: Event;
  lat: number;
  lon: number;
  isUpcoming: boolean;
  hasPodium: boolean;
  individualResults: IndividualResult[];
  teamResults: TeamResult[];
}

export interface LeafletEventsMapProps {
  items: MapMarkerItem[];
  users: User[];
  layerMode?: "pins" | "intensity";
  enableClustering?: boolean;
  heightClassName?: string;
  pickTargetEventId?: UUID | null;
  focusCenter?: { lat: number; lon: number; zoom?: number } | null;
  fitTrigger?: number;
  onPinMoved?: (eventId: UUID, lat: number, lon: number) => void;
  onSelectEvent?: (eventId: UUID) => void;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildPinIcon(color: string, hasPodium: boolean, draggable: boolean): L.DivIcon {
  const ring = hasPodium ? "border: 3px solid #fbbf24;" : "border: 2px solid #ffffff;";
  const size = draggable ? 24 : 18;
  return L.divIcon({
    className: "",
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${color};${ring}box-shadow:0 2px 6px rgba(0,0,0,0.35);cursor:${draggable ? "grab" : "pointer"};"></div>`,
  });
}

function buildClusterIcon(count: number): L.DivIcon {
  const size = count >= 10 ? 38 : 32;
  return L.divIcon({
    className: "",
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:#005338;color:#ffffff;border:2px solid #ffffff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;box-shadow:0 3px 8px rgba(0,0,0,0.35);">${count}</div>`,
  });
}

function buildPopupHtml(item: MapMarkerItem, users: User[]): string {
  const { event, individualResults, teamResults } = item;
  const dist = formatDistanceKm(event.nominalDistanceMeters, 1);

  const resultLines: string[] = [];
  for (const tr of teamResults) {
    resultLines.push(
      `<div style="margin-top:2px;"><b>Drużyna:</b> ${escapeHtml(
        tr.status === "FIN" ? formatDurationSeconds(tr.officialTimeSeconds) : tr.status,
      )}${tr.placeTeam ? ` (${tr.placeTeam}. m.)` : ""}</div>`,
    );
  }
  for (const r of individualResults) {
    const u = users.find((usr) => usr.id === r.userId);
    resultLines.push(
      `<div style="margin-top:2px;"><b>${escapeHtml(u?.firstName ?? "Zawodnik")}:</b> ${escapeHtml(
        r.status === "FIN" ? formatDurationSeconds(r.officialTimeSeconds) : r.status,
      )}${r.placeOpen ? ` (${r.placeOpen}.)` : ""}</div>`,
    );
  }

  return `
    <div style="min-width:210px;font-family:system-ui,sans-serif;font-size:12px;line-height:1.45;">
      <div style="font-weight:700;font-size:14px;color:#141c17;">${escapeHtml(event.name)}</div>
      <div style="color:#435248;margin-top:2px;">${escapeHtml(event.startDate)} • ${escapeHtml(
        event.location.locality || "Brak miejscowości",
      )}</div>
      <div style="color:#5d6e63;">${escapeHtml(event.discipline)} • ${escapeHtml(dist)}</div>
      ${
        resultLines.length > 0
          ? `<div style="margin-top:6px;padding-top:6px;border-top:1px solid #d6dfd8;">${resultLines.join("")}</div>`
          : ""
      }
      <div style="margin-top:8px;">
        <a href="/zawody/${encodeURIComponent(event.id)}" style="color:#1b4332;font-weight:700;text-decoration:underline;">
          Otwórz szczegóły zawodów →
        </a>
      </div>
    </div>
  `;
}

export function LeafletEventsMap({
  items,
  users,
  layerMode = "pins",
  enableClustering = true,
  heightClassName = "h-[540px]",
  pickTargetEventId = null,
  focusCenter = null,
  fitTrigger = 0,
  onPinMoved,
}: LeafletEventsMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const [zoomLevel, setZoomLevel] = useState<number>(6);
  const lastFitSignatureRef = useRef<string>("");

  // Inicjalizacja mapy raz po zamontowaniu
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [50.2, 19.8],
      zoom: 6,
      zoomControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 18,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    map.on("zoomend", () => {
      setZoomLevel(map.getZoom());
    });

    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  // Obsługa kliknięcia na mapie w trybie wskazywania lokalizacji dla konkretnych zawodów
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const handleClick = (e: L.LeafletMouseEvent) => {
      if (pickTargetEventId && onPinMoved) {
        onPinMoved(
          pickTargetEventId,
          Number(e.latlng.lat.toFixed(6)),
          Number(e.latlng.lng.toFixed(6)),
        );
      }
    };

    map.on("click", handleClick);
    if (containerRef.current) {
      containerRef.current.style.cursor = pickTargetEventId ? "crosshair" : "";
    }
    return () => {
      map.off("click", handleClick);
    };
  }, [pickTargetEventId, onPinMoved]);

  // Automatyczne dopasowanie widoku do widocznych pinezek
  useEffect(() => {
    const map = mapRef.current;
    if (!map || items.length === 0) return;

    const sig = `${items.map((i) => i.event.id).join("|")}#${fitTrigger}`;
    if (sig === lastFitSignatureRef.current) return;
    lastFitSignatureRef.current = sig;

    if (items.length === 1) {
      map.setView([items[0].lat, items[0].lon], 11);
    } else {
      const bounds = L.latLngBounds(items.map((i) => [i.lat, i.lon] as [number, number]));
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 12 });
    }
  }, [items, fitTrigger]);

  // Przeskok do wyszukanego miejsca
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusCenter) return;
    map.setView([focusCenter.lat, focusCenter.lon], focusCenter.zoom ?? 11);
  }, [focusCenter]);

  // Renderowanie warstw (pinezki / klastry / intensywność)
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    if (layerMode === "intensity") {
      // Grupowanie po przybliżonych współrzędnych dla warstwy intensywności
      const buckets = new Map<
        string,
        { lat: number; lon: number; locality: string; count: number }
      >();
      for (const item of items) {
        const key = `${item.lat.toFixed(2)},${item.lon.toFixed(2)}`;
        const prev = buckets.get(key) ?? {
          lat: item.lat,
          lon: item.lon,
          locality: item.event.location.locality || "Lokalizacja",
          count: 0,
        };
        prev.count += 1;
        buckets.set(key, prev);
      }

      for (const b of buckets.values()) {
        const radius = Math.min(34, 9 + b.count * 4);
        const circle = L.circleMarker([b.lat, b.lon], {
          radius,
          color: "#FF6900",
          fillColor: "#FF6900",
          fillOpacity: 0.42,
          weight: 2,
        });
        circle.bindTooltip(`${b.locality}: ${b.count} startów`, { direction: "top" });
        circle.addTo(group);
      }
      return;
    }

    // Tryb pinezek z lekkim klastrowaniem siatkowym przy mniejszym powiększeniu
    const shouldCluster = enableClustering && zoomLevel < 10 && items.length > 1;
    if (!shouldCluster) {
      for (const item of items) {
        const isPicked = pickTargetEventId === item.event.id;
        const color = isPicked
          ? "#dc2626"
          : item.isUpcoming
            ? "#FF6900"
            : "#005338";

        const marker = L.marker([item.lat, item.lon], {
          icon: buildPinIcon(color, item.hasPodium, Boolean(onPinMoved)),
          draggable: Boolean(onPinMoved),
        });

        marker.bindPopup(buildPopupHtml(item, users));

        if (onPinMoved) {
          marker.on("dragend", () => {
            const pos = marker.getLatLng();
            onPinMoved(
              item.event.id,
              Number(pos.lat.toFixed(6)),
              Number(pos.lng.toFixed(6)),
            );
          });
        }
        marker.addTo(group);
      }
      return;
    }

    // Proste grupowanie w komórkach proporcjonalnych do zoomu
    const cellDegrees = 360 / Math.pow(2, zoomLevel + 2);
    const clusters = new Map<string, MapMarkerItem[]>();

    for (const item of items) {
      if (pickTargetEventId === item.event.id) {
        // Aktywnie edytowana pinezka nigdy nie znika w klastrze
        clusters.set(`single-${item.event.id}`, [item]);
        continue;
      }
      const cx = Math.floor(item.lon / cellDegrees);
      const cy = Math.floor(item.lat / cellDegrees);
      const key = `${cx}:${cy}`;
      const list = clusters.get(key) ?? [];
      list.push(item);
      clusters.set(key, list);
    }

    for (const groupItems of clusters.values()) {
      if (groupItems.length === 1) {
        const item = groupItems[0];
        const isPicked = pickTargetEventId === item.event.id;
        const color = isPicked
          ? "#dc2626"
          : item.isUpcoming
            ? "#FF6900"
            : "#005338";
        const marker = L.marker([item.lat, item.lon], {
          icon: buildPinIcon(color, item.hasPodium, Boolean(onPinMoved)),
          draggable: Boolean(onPinMoved),
        });
        marker.bindPopup(buildPopupHtml(item, users));
        if (onPinMoved) {
          marker.on("dragend", () => {
            const pos = marker.getLatLng();
            onPinMoved(
              item.event.id,
              Number(pos.lat.toFixed(6)),
              Number(pos.lng.toFixed(6)),
            );
          });
        }
        marker.addTo(group);
      } else {
        const avgLat = groupItems.reduce((s, i) => s + i.lat, 0) / groupItems.length;
        const avgLon = groupItems.reduce((s, i) => s + i.lon, 0) / groupItems.length;
        const clusterMarker = L.marker([avgLat, avgLon], {
          icon: buildClusterIcon(groupItems.length),
        });
        clusterMarker.bindTooltip(`${groupItems.length} wydarzeń w okolicy — kliknij, aby przybliżyć`);
        clusterMarker.on("click", () => {
          const bounds = L.latLngBounds(groupItems.map((i) => [i.lat, i.lon] as [number, number]));
          map.fitBounds(bounds, { padding: [50, 50], maxZoom: 12 });
        });
        clusterMarker.addTo(group);
      }
    }
  }, [items, users, layerMode, enableClustering, zoomLevel, pickTargetEventId, onPinMoved]);

  return (
    <div
      ref={containerRef}
      className={`relative z-0 isolate w-full overflow-hidden rounded-2xl border ${heightClassName}`}
      style={{ borderColor: "var(--border-subtle)" }}
    />
  );
}
