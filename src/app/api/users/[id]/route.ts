import { NextResponse } from "next/server";
import { z } from "zod";
import {
  isSupabaseConfigured,
  mapUserFromDb,
  supabaseRest,
  type DbUserRow,
} from "@/lib/supabase-server";

const bodySchema = z.object({
  description: z.string().optional(),
  color: z.string().optional(),
  gpsTrackColor: z.string().optional(),
  nickname: z.string().optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Supabase nie jest skonfigurowany." }, { status: 400 });
  }

  try {
    const { id } = await context.params;
    const body = bodySchema.parse(await req.json());
    const now = new Date().toISOString();

    const rows = await supabaseRest<DbUserRow[]>(
      `wydry_users?id=eq.${encodeURIComponent(id)}&deleted_at=is.null`,
      {
        method: "PATCH",
        prefer: "return=representation",
        body: JSON.stringify({
          ...(body.description !== undefined ? { description: body.description } : {}),
          ...(body.color !== undefined ? { color: body.color } : {}),
          ...(body.gpsTrackColor !== undefined ? { gps_track_color: body.gpsTrackColor } : {}),
          ...(body.nickname !== undefined ? { nickname: body.nickname } : {}),
          updated_at: now,
          updated_by: id,
        }),
      },
    );

    if (!rows[0]) {
      return NextResponse.json({ error: "Nie znaleziono użytkownika." }, { status: 404 });
    }
    return NextResponse.json({ user: mapUserFromDb(rows[0]) });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { error: err.issues[0]?.message ?? "Niepoprawne dane profilu." },
        { status: 400 },
      );
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Błąd aktualizacji profilu." },
      { status: 500 },
    );
  }
}
