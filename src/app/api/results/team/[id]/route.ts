import { NextResponse } from "next/server";
import { isSupabaseConfigured, supabaseRest } from "@/lib/supabase-server";

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Supabase nie jest skonfigurowany." }, { status: 400 });
  }

  try {
    const { id } = await context.params;
    const url = new URL(req.url);
    const actorUserId = url.searchParams.get("actorUserId") ?? "usr-wiesiek";
    const now = new Date().toISOString();

    const rows = await supabaseRest<Array<{ id: string }>>(
      `wydry_team_results?id=eq.${encodeURIComponent(id)}&deleted_at=is.null`,
      {
        method: "PATCH",
        prefer: "return=representation",
        body: JSON.stringify({
          deleted_at: now,
          updated_at: now,
          updated_by: actorUserId,
        }),
      },
    );

    if (rows.length === 0) {
      return NextResponse.json({ error: "Nie znaleziono wyniku drużynowego." }, { status: 404 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Błąd usuwania wyniku drużynowego." },
      { status: 500 },
    );
  }
}
