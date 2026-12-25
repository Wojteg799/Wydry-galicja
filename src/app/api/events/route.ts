import { NextResponse } from "next/server";
import { z } from "zod";
import { eventInputSchema } from "@/domain/schemas";
import type { Event, Participation } from "@/domain/types";
import {
  isSupabaseConfigured,
  mapEventFromDb,
  mapEventToDb,
  mapParticipationToDb,
  supabaseRest,
  type DbEventRow,
  type DbUserRow,
} from "@/lib/supabase-server";

const createEventBodySchema = z.object({
  actorUserId: z.string().min(1),
  input: eventInputSchema,
});

export async function POST(req: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Supabase nie jest skonfigurowany." }, { status: 400 });
  }

  try {
    const body = createEventBodySchema.parse(await req.json());
    const parsed = body.input;
    const now = new Date().toISOString();
    const seasonYear = Number.parseInt(parsed.startDate.slice(0, 4), 10) || new Date().getFullYear();

    const created: Event = {
      id: crypto.randomUUID(),
      name: parsed.name,
      edition: parsed.edition || undefined,
      startDate: parsed.startDate,
      endDate: parsed.endDate ?? null,
      startTime: parsed.startTime || undefined,
      datePrecision: parsed.datePrecision,
      seasonYear,
      discipline: parsed.discipline,
      format: parsed.format,
      status: parsed.status,
      organizer: parsed.organizer || undefined,
      seriesName: parsed.seriesName || undefined,
      description: parsed.description || undefined,
      location: {
        locality: parsed.locality,
        voivodeship: parsed.voivodeship || undefined,
        country: parsed.country || "Polska",
        latitude: parsed.latitude ?? null,
        longitude: parsed.longitude ?? null,
      },
      categories: [],
      stages: [],
      nominalDistanceMeters: parsed.nominalDistanceMeters ?? null,
      elevationGainMeters: parsed.elevationGainMeters ?? null,
      checkpointsCount: parsed.checkpointsCount ?? null,
      timeLimitSeconds: parsed.timeLimitSeconds ?? null,
      participantsTotal: parsed.participantsTotal ?? null,
      teamsTotal: parsed.teamsTotal ?? null,
      websiteUrl: parsed.websiteUrl || undefined,
      resultsUrl: parsed.resultsUrl || undefined,
      rulesUrl: parsed.rulesUrl || undefined,
      notes: parsed.notes || undefined,
      rating: parsed.rating ?? null,
      logistics: {
        departureTime: parsed.departureTime || undefined,
        meetingPlace: parsed.meetingPlace || undefined,
        driverUserId: parsed.driverUserId ?? null,
        transportNotes: parsed.transportNotes || undefined,
        entryFeePln: parsed.entryFeePln ?? null,
      },
      createdAt: now,
      updatedAt: now,
      createdBy: body.actorUserId,
      updatedBy: body.actorUserId,
      version: 1,
      deletedAt: null,
    };

    const rows = await supabaseRest<DbEventRow[]>("wydry_events", {
      method: "POST",
      prefer: "return=representation",
      body: JSON.stringify(mapEventToDb(created)),
    });

    const users = await supabaseRest<DbUserRow[]>("wydry_users?select=id");
    const defaultParticipations: Participation[] = users.map((u) => ({
      id: crypto.randomUUID(),
      eventId: created.id,
      userId: u.id,
      status: u.id === body.actorUserId && parsed.status !== "zakończone" ? "jade" : "nie_wiem",
      createdAt: now,
      updatedAt: now,
      createdBy: body.actorUserId,
      updatedBy: body.actorUserId,
      version: 1,
      deletedAt: null,
    }));

    if (defaultParticipations.length > 0) {
      await supabaseRest("wydry_participations", {
        method: "POST",
        body: JSON.stringify(defaultParticipations.map(mapParticipationToDb)),
      });
    }

    return NextResponse.json({ event: mapEventFromDb(rows[0]) }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.issues[0]?.message ?? "Błąd walidacji." }, { status: 400 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Błąd zapisu wydarzenia." },
      { status: 500 },
    );
  }
}
