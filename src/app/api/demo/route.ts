import { NextResponse } from "next/server";
import {
  fetchSupabaseSnapshot,
  isSupabaseConfigured,
  supabaseRest,
} from "@/lib/supabase-server";

export async function DELETE() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Supabase nie jest skonfigurowany." }, { status: 400 });
  }

  try {
    // Usuwamy wyłącznie rekordy z deterministycznymi prefiksami zestawu demo,
    // zostawiając wszystkie własne zawody, wyniki i trasy drużyny nietknięte.
    await supabaseRest("wydry_gps_activities?or=(id.like.demo-gps-*,event_id.like.evt-demo-*)", {
      method: "DELETE",
    });
    await supabaseRest("wydry_individual_results?id=like.ires-evt-demo-*", {
      method: "DELETE",
    });
    await supabaseRest("wydry_team_results?id=like.tres-evt-demo-*", {
      method: "DELETE",
    });
    await supabaseRest("wydry_participations?id=like.part-evt-demo-*", {
      method: "DELETE",
    });
    await supabaseRest("wydry_events?id=like.evt-demo-*", {
      method: "DELETE",
    });

    const snapshot = await fetchSupabaseSnapshot();
    return NextResponse.json({
      snapshot,
      syncedAt: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Nie udało się usunąć danych demo z bazy." },
      { status: 500 },
    );
  }
}
