import { NextResponse } from "next/server";
import { z } from "zod";
import { individualResultInputSchema } from "@/domain/schemas";
import type { IndividualResult } from "@/domain/types";
import {
  isSupabaseConfigured,
  mapIndividualResultFromDb,
  mapIndividualResultToDb,
  supabaseRest,
  type DbIndividualResultRow,
} from "@/lib/supabase-server";

const bodySchema = z.object({
  actorUserId: z.string().min(1),
  existingId: z.string().optional(),
  expectedVersion: z.number().int().positive().optional(),
  input: individualResultInputSchema,
});

export async function POST(req: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Supabase nie jest skonfigurowany." }, { status: 400 });
  }

  try {
    const body = bodySchema.parse(await req.json());
    const p = body.input;
    const now = new Date().toISOString();

    const lookupQuery = body.existingId
      ? `wydry_individual_results?select=*&id=eq.${encodeURIComponent(body.existingId)}&deleted_at=is.null`
      : `wydry_individual_results?select=*&event_id=eq.${encodeURIComponent(p.eventId)}&user_id=eq.${encodeURIComponent(p.userId)}&deleted_at=is.null`;

    const existingRows = await supabaseRest<DbIndividualResultRow[]>(lookupQuery);
    const existing = existingRows[0];

    if (existing) {
      const targetVersion = body.expectedVersion ?? existing.version;
      const updatedRows = await supabaseRest<DbIndividualResultRow[]>(
        `wydry_individual_results?id=eq.${encodeURIComponent(existing.id)}&version=eq.${targetVersion}`,
        {
          method: "PATCH",
          prefer: "return=representation",
          body: JSON.stringify({
            category_id: p.categoryId ?? null,
            bib_number: p.bibNumber ?? null,
            status: p.status,
            gross_time_seconds: p.grossTimeSeconds ?? null,
            net_time_seconds: p.netTimeSeconds ?? null,
            official_time_seconds: p.officialTimeSeconds ?? null,
            actual_distance_meters: p.actualDistanceMeters ?? null,
            place_open: p.placeOpen ?? null,
            total_classified_open: p.totalClassifiedOpen ?? null,
            place_category: p.placeCategory ?? null,
            total_in_category: p.totalInCategory ?? null,
            points_earned: p.pointsEarned ?? null,
            penalty_points: p.penaltyPoints ?? null,
            checkpoints_found: p.checkpointsFound ?? null,
            checkpoints_missed: p.checkpointsMissed ?? null,
            over_time_limit: p.overTimeLimit ?? null,
            elevation_gain_meters:
              p.elevationGainMeters !== null && p.elevationGainMeters !== undefined
                ? Math.round(p.elevationGainMeters)
                : null,
            avg_heart_rate: p.avgHeartRate ?? null,
            max_heart_rate: p.maxHeartRate ?? null,
            notes: p.notes ?? null,
            updated_at: now,
            updated_by: body.actorUserId,
            version: targetVersion + 1,
          }),
        },
      );

      if (updatedRows.length === 0) {
        return NextResponse.json(
          { error: "Konflikt wersji: ten wynik został już zaktualizowany przez inną osobę." },
          { status: 409 },
        );
      }
      return NextResponse.json({ result: mapIndividualResultFromDb(updatedRows[0]) });
    }

    const created: IndividualResult = {
      id: crypto.randomUUID(),
      ...p,
      createdAt: now,
      updatedAt: now,
      createdBy: body.actorUserId,
      updatedBy: body.actorUserId,
      version: 1,
      deletedAt: null,
    };

    const inserted = await supabaseRest<DbIndividualResultRow[]>("wydry_individual_results", {
      method: "POST",
      prefer: "return=representation",
      body: JSON.stringify(mapIndividualResultToDb(created)),
    });

    return NextResponse.json({ result: mapIndividualResultFromDb(inserted[0]) }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.issues[0]?.message ?? "Błąd walidacji." }, { status: 400 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Błąd zapisu wyniku." },
      { status: 500 },
    );
  }
}
