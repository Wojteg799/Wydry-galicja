import { NextResponse } from "next/server";
import { z } from "zod";
import {
  isSupabaseConfigured,
  mapGpsMetaFromDb,
  supabaseRest,
  type DbGpsActivityRow,
} from "@/lib/supabase-server";

const patchBodySchema = z.object({
  actorUserId: z.string().min(1),
  sharedWithTeam: z.boolean().optional(),
  addCheckpoint: z
    .object({
      id: z.string(),
      name: z.string(),
      lat: z.number(),
      lon: z.number(),
    })
    .optional(),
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
    const body = patchBodySchema.parse(await req.json());
    const now = new Date().toISOString();

    const rows = await supabaseRest<DbGpsActivityRow[]>(
      `wydry_gps_activities?select=*&id=eq.${encodeURIComponent(id)}&deleted_at=is.null`,
    );
    const existing = rows[0];
    if (!existing) {
      return NextResponse.json({ error: "Nie znaleziono trasy GPS." }, { status: 404 });
    }

    const nextPayload = body.addCheckpoint
      ? {
          ...existing.compact_payload,
          checkpoints: [...(existing.compact_payload.checkpoints ?? []), body.addCheckpoint],
        }
      : existing.compact_payload;

    const updated = await supabaseRest<DbGpsActivityRow[]>(
      `wydry_gps_activities?id=eq.${encodeURIComponent(id)}&version=eq.${existing.version}`,
      {
        method: "PATCH",
        prefer: "return=representation",
        body: JSON.stringify({
          ...(body.sharedWithTeam !== undefined ? { shared_with_team: body.sharedWithTeam } : {}),
          compact_payload: nextPayload,
          updated_at: now,
          updated_by: body.actorUserId,
          version: existing.version + 1,
        }),
      },
    );

    const row = updated[0];
    if (!row) {
      return NextResponse.json(
        { error: "Konflikt wersji: trasa GPS została zaktualizowana przez innego użytkownika." },
        { status: 409 },
      );
    }
    return NextResponse.json({
      track: { id: row.id, meta: mapGpsMetaFromDb(row), compact: row.compact_payload },
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { error: err.issues[0]?.message ?? "Niepoprawne dane trasy GPS." },
        { status: 400 },
      );
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Błąd aktualizacji trasy GPS." },
      { status: 500 },
    );
  }
}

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
      `wydry_gps_activities?id=eq.${encodeURIComponent(id)}&deleted_at=is.null`,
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
      return NextResponse.json({ error: "Nie znaleziono trasy GPS." }, { status: 404 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Błąd usuwania trasy GPS." },
      { status: 500 },
    );
  }
}
