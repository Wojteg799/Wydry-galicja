import { NextResponse } from "next/server";
import { z } from "zod";
import { appSnapshotSchema } from "@/domain/schemas";
import type { AppSnapshot } from "@/domain/types";
import {
  fetchSupabaseSnapshot,
  isSupabaseConfigured,
  mapEventToDb,
  mapIndividualResultToDb,
  mapParticipationToDb,
  mapTeamResultToDb,
  supabaseRest,
} from "@/lib/supabase-server";

export async function POST(req: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Supabase nie jest skonfigurowany." }, { status: 400 });
  }

  try {
    const raw = (await req.json()) as unknown;
    const parsed = appSnapshotSchema.parse(raw) as AppSnapshot;

    // Upsert zdarzeń, deklaracji i wyników (bez usuwania istniejących, bezpieczne scalanie po ID)
    if (parsed.events.length > 0) {
      await supabaseRest("wydry_events?on_conflict=id", {
        method: "POST",
        prefer: "resolution=merge-duplicates",
        body: JSON.stringify(parsed.events.map(mapEventToDb)),
      });
    }
    if (parsed.participations.length > 0) {
      await supabaseRest("wydry_participations?on_conflict=id", {
        method: "POST",
        prefer: "resolution=merge-duplicates",
        body: JSON.stringify(parsed.participations.map(mapParticipationToDb)),
      });
    }
    if (parsed.individualResults.length > 0) {
      await supabaseRest("wydry_individual_results?on_conflict=id", {
        method: "POST",
        prefer: "resolution=merge-duplicates",
        body: JSON.stringify(parsed.individualResults.map(mapIndividualResultToDb)),
      });
    }
    if (parsed.teamResults.length > 0) {
      await supabaseRest("wydry_team_results?on_conflict=id", {
        method: "POST",
        prefer: "resolution=merge-duplicates",
        body: JSON.stringify(parsed.teamResults.map(mapTeamResultToDb)),
      });
    }

    const snapshot = await fetchSupabaseSnapshot();
    return NextResponse.json({ snapshot, syncedAt: new Date().toISOString() });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { error: err.issues[0]?.message ?? "Niepoprawny format pliku kopii JSON." },
        { status: 400 },
      );
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Nie udało się zaimportować danych do Supabase." },
      { status: 500 },
    );
  }
}
