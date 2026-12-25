import { NextResponse, connection } from "next/server";
import { isSupabaseConfigured, supabaseRest } from "@/lib/supabase-server";

export async function GET() {
  await connection();
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ok: true, mode: "local" });
  }

  try {
    await supabaseRest("wydry_settings?select=id&limit=1");
    return NextResponse.json({
      ok: true,
      mode: "supabase",
      checkedAt: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        mode: "supabase",
        error: err instanceof Error ? err.message : "Błąd połączenia z Supabase.",
      },
      { status: 500 },
    );
  }
}
