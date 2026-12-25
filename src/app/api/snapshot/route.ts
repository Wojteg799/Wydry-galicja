import { NextResponse, connection } from "next/server";
import { fetchSupabaseSnapshot, isSupabaseConfigured } from "@/lib/supabase-server";

export async function GET() {
  await connection();
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ mode: "local", snapshot: null });
  }

  try {
    const snapshot = await fetchSupabaseSnapshot();
    return NextResponse.json({
      mode: "supabase",
      syncedAt: new Date().toISOString(),
      snapshot,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Nie udało się pobrać danych z Supabase.",
      },
      { status: 500 },
    );
  }
}
