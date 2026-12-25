import { NextResponse } from "next/server";
import { z } from "zod";
import { eventInputSchema } from "@/domain/schemas";
import {
  isSupabaseConfigured,
  mapEventFromDb,
  supabaseRest,
  type DbEventRow,
} from "@/lib/supabase-server";

const patchBodySchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("update"),
    actorUserId: z.string().min(1),
    expectedVersion: z.number().int().positive(),
    input: eventInputSchema,
  }),
  z.object({
    action: z.literal("soft_delete"),
    actorUserId: z.string().min(1),
    expectedVersion: z.number().int().positive(),
  }),
  z.object({
    action: z.literal("restore"),
    actorUserId: z.string().min(1),
    expectedVersion: z.number().int().positive(),
  }),
]);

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

    const existingRows = await supabaseRest<DbEventRow[]>(
      `wydry_events?select=*&id=eq.${encodeURIComponent(id)}`,
    );
    const existing = existingRows[0];
    if (!existing) {
      return NextResponse.json({ error: "Nie znaleziono wydarzenia." }, { status: 404 });
    }

    let updatePayload: Partial<DbEventRow>;
    if (body.action === "soft_delete") {
      updatePayload = {
        deleted_at: now,
        updated_at: now,
        updated_by: body.actorUserId,
        version: body.expectedVersion + 1,
      };
    } else if (body.action === "restore") {
      updatePayload = {
        deleted_at: null,
        updated_at: now,
        updated_by: body.actorUserId,
        version: body.expectedVersion + 1,
      };
    } else {
      const p = body.input;
      const seasonYear = Number.parseInt(p.startDate.slice(0, 4), 10) || existing.season_year;
      updatePayload = {
        name: p.name,
        edition: p.edition || null,
        start_date: p.startDate,
        end_date: p.endDate ?? null,
        start_time: p.startTime || null,
        date_precision: p.datePrecision,
        season_year: seasonYear,
        discipline: p.discipline,
        format: p.format,
        status: p.status,
        organizer: p.organizer || null,
        series_name: p.seriesName || null,
        description: p.description || null,
        location: {
          ...existing.location,
          locality: p.locality,
          voivodeship: p.voivodeship || undefined,
          country: p.country || "Polska",
          latitude: p.latitude !== undefined ? p.latitude : existing.location.latitude,
          longitude: p.longitude !== undefined ? p.longitude : existing.location.longitude,
        },
        nominal_distance_meters: p.nominalDistanceMeters ?? null,
        elevation_gain_meters:
          p.elevationGainMeters !== null && p.elevationGainMeters !== undefined
            ? Math.round(p.elevationGainMeters)
            : null,
        checkpoints_count: p.checkpointsCount ?? null,
        time_limit_seconds: p.timeLimitSeconds ?? null,
        participants_total: p.participantsTotal ?? null,
        teams_total: p.teamsTotal ?? null,
        website_url: p.websiteUrl || null,
        results_url: p.resultsUrl || null,
        rules_url: p.rulesUrl || null,
        notes: p.notes || null,
        rating: p.rating ?? null,
        logistics: {
          ...existing.logistics,
          departureTime: p.departureTime || undefined,
          meetingPlace: p.meetingPlace || undefined,
          driverUserId: p.driverUserId ?? null,
          transportNotes: p.transportNotes || undefined,
          entryFeePln: p.entryFeePln ?? null,
        },
        updated_at: now,
        updated_by: body.actorUserId,
        version: body.expectedVersion + 1,
      };
    }

    const updatedRows = await supabaseRest<DbEventRow[]>(
      `wydry_events?id=eq.${encodeURIComponent(id)}&version=eq.${body.expectedVersion}`,
      {
        method: "PATCH",
        prefer: "return=representation",
        body: JSON.stringify(updatePayload),
      },
    );

    if (updatedRows.length === 0) {
      return NextResponse.json(
        {
          error:
            "Konflikt wersji: inny zawodnik zapisał już zmiany dla tego wydarzenia. Odśwież dane i spróbuj ponownie.",
        },
        { status: 409 },
      );
    }

    return NextResponse.json({ event: mapEventFromDb(updatedRows[0]) });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.issues[0]?.message ?? "Błąd walidacji." }, { status: 400 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Błąd aktualizacji wydarzenia." },
      { status: 500 },
    );
  }
}
