import { NextResponse } from "next/server";
import { z } from "zod";
import { participationStatusSchema } from "@/domain/schemas";
import type { Participation } from "@/domain/types";
import {
  isSupabaseConfigured,
  mapParticipationFromDb,
  mapParticipationToDb,
  supabaseRest,
  type DbParticipationRow,
} from "@/lib/supabase-server";

const bodySchema = z.object({
  eventId: z.string().min(1),
  userId: z.string().min(1),
  status: participationStatusSchema,
  actorUserId: z.string().min(1),
});

export async function POST(req: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Supabase nie jest skonfigurowany." }, { status: 400 });
  }

  try {
    const body = bodySchema.parse(await req.json());
    const now = new Date().toISOString();

    const existing = await supabaseRest<DbParticipationRow[]>(
      `wydry_participations?select=*&event_id=eq.${encodeURIComponent(body.eventId)}&user_id=eq.${encodeURIComponent(body.userId)}&deleted_at=is.null`,
    );

    if (existing[0]) {
      const updated = await supabaseRest<DbParticipationRow[]>(
        `wydry_participations?id=eq.${encodeURIComponent(existing[0].id)}`,
        {
          method: "PATCH",
          prefer: "return=representation",
          body: JSON.stringify({
            status: body.status,
            updated_at: now,
            updated_by: body.actorUserId,
            version: existing[0].version + 1,
          }),
        },
      );
      return NextResponse.json({ participation: mapParticipationFromDb(updated[0]) });
    }

    const created: Participation = {
      id: crypto.randomUUID(),
      eventId: body.eventId,
      userId: body.userId,
      status: body.status,
      createdAt: now,
      updatedAt: now,
      createdBy: body.actorUserId,
      updatedBy: body.actorUserId,
      version: 1,
      deletedAt: null,
    };

    const inserted = await supabaseRest<DbParticipationRow[]>("wydry_participations", {
      method: "POST",
      prefer: "return=representation",
      body: JSON.stringify(mapParticipationToDb(created)),
    });

    return NextResponse.json({ participation: mapParticipationFromDb(inserted[0]) }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.issues[0]?.message ?? "Błąd walidacji." }, { status: 400 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Błąd zapisu deklaracji." },
      { status: 500 },
    );
  }
}
