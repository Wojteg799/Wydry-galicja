import { NextResponse } from "next/server";

export interface GeocodeMatch {
  label: string;
  locality: string;
  voivodeship?: string;
  country: string;
  latitude: number;
  longitude: number;
}

const CACHE = new Map<string, GeocodeMatch[]>();
let lastUpstreamRequestMs = 0;

interface NominatimItem {
  display_name: string;
  lat: string;
  lon: string;
  address?: {
    city?: string;
    town?: string;
    village?: string;
    hamlet?: string;
    municipality?: string;
    state?: string;
    country?: string;
  };
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const query = (url.searchParams.get("q") ?? "").trim();

  if (query.length < 2) {
    return NextResponse.json({ results: [] });
  }

  const cacheKey = query.toLowerCase();
  const cached = CACHE.get(cacheKey);
  if (cached) {
    return NextResponse.json({ results: cached, cached: true });
  }

  // Poszanowanie limitu Nominatim (maks. 1 zapytanie na sekundę)
  const now = Date.now();
  const waitMs = Math.max(0, 1100 - (now - lastUpstreamRequestMs));
  if (waitMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, waitMs));
  }
  lastUpstreamRequestMs = Date.now();

  try {
    const nominatimUrl = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&addressdetails=1&accept-language=pl&q=${encodeURIComponent(query)}`;
    const res = await fetch(nominatimUrl, {
      headers: {
        "User-Agent": "WydryGalicjaApp/1.0 (prywatny projekt sportowy)",
        Accept: "application/json",
      },
      cache: "no-store",
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: `Usługa geokodowania zwróciła kod ${res.status}.` },
        { status: 502 },
      );
    }

    const raw = (await res.json()) as NominatimItem[];
    const results: GeocodeMatch[] = raw
      .map((item): GeocodeMatch | null => {
        const lat = Number.parseFloat(item.lat);
        const lon = Number.parseFloat(item.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
        const addr = item.address ?? {};
        const locality =
          addr.city ?? addr.town ?? addr.village ?? addr.hamlet ?? addr.municipality ?? query;
        const voivodeship = addr.state?.replace(/^województwo\s+/i, "");
        return {
          label: item.display_name,
          locality,
          voivodeship,
          country: addr.country ?? "Polska",
          latitude: Number(lat.toFixed(6)),
          longitude: Number(lon.toFixed(6)),
        };
      })
      .filter((x): x is GeocodeMatch => x !== null);

    if (CACHE.size > 300) {
      const firstKey = CACHE.keys().next().value;
      if (firstKey) CACHE.delete(firstKey);
    }
    CACHE.set(cacheKey, results);

    return NextResponse.json({ results, cached: false });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Błąd połączenia z geokodowaniem OSM." },
      { status: 500 },
    );
  }
}
