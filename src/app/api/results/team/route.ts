import { NextResponse } from "next/server";
import { z } from "zod";
import { teamResultInputSchema } from "@/domain/schemas";
import type { TeamResult } from "@/domain/types";
import {
  isSupabaseConfigured,
  mapTeamResultFromDb,
  mapTeamResultToDb,
  supabaseRest,
  type DbTeamResultRow,
} from "@/lib/supabase-server";

const bodySchema = z.object({
  actorUserId: z.string().min(1),
  existingId: z.string().optional(),
  expectedVersion: z.number().int().positive().optional(),
  input: teamResultInputSchema,
});

export async function POST(req: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Supabase nie jest skonfigurowany." }, { status: 400 });
  }

  try {
    const body = bodySchema.parse(await req.json());
    const p = body.input;
    const now = new Date().toISOString();

    const existingRows = body.existingId
      ? await supabaseRest<DbTeamResultRow[]>(
          `wydry_team_results?select=*&id=eq.${encodeURIComponent(body.existingId)}&deleted_at=is.null`,
        )
      : [];
    const existing = existingRows[0];

    if (existing) {
      const targetVersion = body.expectedVersion ?? existing.version;
      const updatedRows = await supabaseRest<DbTeamResultRow[]>(
        `wydry_team_results?id=eq.${encodeURIComponent(existing.id)}&version=eq.${targetVersion}`,
        {
          method: "PATCH",
          prefer: "return=representation",
          body: JSON.stringify({
            category_id: p.categoryId ?? null,
            member_user_ids: p.memberUserIds,
            team_name: p.teamName ?? null,
            status: p.status,
            official_time_seconds: p.officialTimeSeconds ?? null,
            actual_distance_meters: p.actualDistanceMeters ?? null,
            elevation_gain_meters:
              p.elevationGainMeters !== null && p.elevationGainMeters !== undefined
                ? Math.round(p.elevationGainMeters)
                : null,
            place_team: p.placeTeam ?? null,
            total_teams: p.totalTeams ?? null,
            points_earned: p.pointsEarned ?? null,
            penalty_points: p.penaltyPoints ?? null,
            checkpoints_found: p.checkpointsFound ?? null,
            checkpoints_missed: p.checkpointsMissed ?? null,
            over_time_limit: p.overTimeLimit ?? null,
            notes: p.notes ?? null,
            updated_at: now,
            updated_by: body.actorUserId,
            version: targetVersion + 1,
          }),
        },
      );

      if (updatedRows.length === 0) {
        return NextResponse.json(
          { error: "Konflikt wersji: wynik drużynowy został już zmieniony przez inną osobę." },
          { status: 409 },
        );
      }
      return NextResponse.json({ result: mapTeamResultFromDb(updatedRows[0]) });
    }

    const created: TeamResult = {
      id: crypto.randomUUID(),
      ...p,
      createdAt: now,
      updatedAt: now,
      createdBy: body.actorUserId,
      updatedBy: body.actorUserId,
      version: 1,
      deletedAt: null,
    };

    const inserted = await supabaseRest<DbTeamResultRow[]>("wydry_team_results", {
      method: "POST",
      prefer: "return=representation",
      body: JSON.stringify(mapTeamResultToDb(created)),
    });

    return NextResponse.json({ result: mapTeamResultFromDb(inserted[0]) }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.issues[0]?.message ?? "Błąd walidacji." }, { status: 400 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Błąd zapisu wyniku drużynowego." },
      { status: 500 },
    );
  }
}
