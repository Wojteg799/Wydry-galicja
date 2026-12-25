import { NextResponse, connection } from "next/server";
import { z } from "zod";
import {
  isSupabaseConfigured,
  mapGpsMetaFromDb,
  supabaseRest,
  type DbGpsActivityRow,
} from "@/lib/supabase-server";

const tupleSchema = z.tuple([
  z.number().min(-90).max(90),
  z.number().min(-180).max(180),
  z.number().nullable(),
  z.number().nullable(),
  z.number().nullable(),
  z.number().int().nonnegative(),
]);

const compactPayloadSchema = z.object({
  v: z.literal(1),
  format: z.enum(["GPX", "TCX", "FIT"]),
  trackName: z.string().optional(),
  startedAt: z.string().nullable(),
  rawPointCount: z.number().int().nonnegative(),
  checkpoints: z.array(z.any()).default([]),
  metrics: z.any(),
  pts: z.array(tupleSchema).min(1).max(6000),
});

const postBodySchema = z.object({
  actorUserId: z.string().min(1),
  eventId: z.string().min(1),
  userId: z.string().min(1),
  fileName: z.string().min(1),
  sharedWithTeam: z.boolean().default(false),
  existingId: z.string().optional(),
  compact: compactPayloadSchema,
});

export async function GET(req: Request) {
  await connection();
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ mode: "local", tracks: [] });
  }

  try {
    const url = new URL(req.url);
    const eventId = url.searchParams.get("eventId");
    const query = eventId
      ? `wydry_gps_activities?select=*&deleted_at=is.null&event_id=eq.${encodeURIComponent(eventId)}&order=created_at.desc`
      : "wydry_gps_activities?select=*&deleted_at=is.null&order=created_at.desc";

    const rows = await supabaseRest<DbGpsActivityRow[]>(query);
    return NextResponse.json({
      mode: "supabase",
      tracks: rows.map((r) => ({
        id: r.id,
        meta: mapGpsMetaFromDb(r),
        compact: r.compact_payload,
      })),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Nie udało się pobrać tras GPS z bazy." },
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Supabase nie jest skonfigurowany." }, { status: 400 });
  }

  try {
    const body = postBodySchema.parse(await req.json());
    const now = new Date().toISOString();
    const m = body.compact.metrics as {
      distanceMeters?: number | null;
      totalTimeSeconds?: number | null;
      movingTimeSeconds?: number | null;
      elevationGainMeters?: number | null;
      elevationLossMeters?: number | null;
      avgHeartRate?: number | null;
      maxHeartRate?: number | null;
    };

    const toOptInt = (v: number | null | undefined) =>
      typeof v === "number" && Number.isFinite(v) ? Math.round(v) : null;

    const existingRows = body.existingId
      ? await supabaseRest<DbGpsActivityRow[]>(
          `wydry_gps_activities?select=*&id=eq.${encodeURIComponent(body.existingId)}`,
        )
      : await supabaseRest<DbGpsActivityRow[]>(
          `wydry_gps_activities?select=*&event_id=eq.${encodeURIComponent(body.eventId)}&user_id=eq.${encodeURIComponent(body.userId)}&deleted_at=is.null`,
        );

    const existing = existingRows[0];

    if (existing) {
      const updated = await supabaseRest<DbGpsActivityRow[]>(
        `wydry_gps_activities?id=eq.${encodeURIComponent(existing.id)}`,
        {
          method: "PATCH",
          prefer: "return=representation",
          body: JSON.stringify({
            file_name: body.fileName,
            format: body.compact.format,
            shared_with_team: body.sharedWithTeam,
            distance_meters: toOptInt(m.distanceMeters),
            total_time_seconds: toOptInt(m.totalTimeSeconds),
            moving_time_seconds: toOptInt(m.movingTimeSeconds),
            elevation_gain_meters: toOptInt(m.elevationGainMeters),
            elevation_loss_meters: toOptInt(m.elevationLossMeters),
            avg_heart_rate: toOptInt(m.avgHeartRate),
            max_heart_rate: toOptInt(m.maxHeartRate),
            compact_payload: body.compact,
            updated_at: now,
            updated_by: body.actorUserId,
            version: existing.version + 1,
          }),
        },
      );
      const row = updated[0];
      return NextResponse.json({
        track: { id: row.id, meta: mapGpsMetaFromDb(row), compact: row.compact_payload },
      });
    }

    const id = crypto.randomUUID();
    const inserted = await supabaseRest<DbGpsActivityRow[]>("wydry_gps_activities", {
      method: "POST",
      prefer: "return=representation",
      body: JSON.stringify({
        id,
        event_id: body.eventId,
        user_id: body.userId,
        file_name: body.fileName,
        format: body.compact.format,
        shared_with_team: body.sharedWithTeam,
        distance_meters: toOptInt(m.distanceMeters),
        total_time_seconds: toOptInt(m.totalTimeSeconds),
        moving_time_seconds: toOptInt(m.movingTimeSeconds),
        elevation_gain_meters: toOptInt(m.elevationGainMeters),
        elevation_loss_meters: toOptInt(m.elevationLossMeters),
        avg_heart_rate: toOptInt(m.avgHeartRate),
        max_heart_rate: toOptInt(m.maxHeartRate),
        compact_payload: body.compact,
        created_at: now,
        updated_at: now,
        created_by: body.actorUserId,
        updated_by: body.actorUserId,
        version: 1,
        deleted_at: null,
      }),
    });

    const row = inserted[0];
    return NextResponse.json(
      { track: { id: row.id, meta: mapGpsMetaFromDb(row), compact: row.compact_payload } },
      { status: 201 },
    );
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { error: err.issues[0]?.message ?? "Niepoprawne dane trasy GPS." },
        { status: 400 },
      );
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Błąd zapisu trasy GPS w bazie." },
      { status: 500 },
    );
  }
}
