import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

type RouteParams = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: RouteParams) {
  const { id } = await params;
  const db = getDb();
  const row = db.prepare("SELECT * FROM models WHERE id = ?").get(id);
  if (!row) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json(row);
}

type UpdateModelBody = {
  name?: string;
  style?: string;
  platforms?: string[];
  strategy?: string;
  notes?: string;
  appearance?: string;
  best_formats?: string;
  avoid?: string;
  location?: string;
  timezone?: string;
  photos?: string[];
  avatar_url?: string;
  distinguishing_features?: string;
  ethnicity_look?: string;
  clothing_style?: string;
  photo_quality_notes?: string;
  primary_angle?: string;
  secondary_angles?: string[];
  angle_backstory?: string;
  angle_props?: string[];
};

export async function PUT(request: Request, { params }: RouteParams) {
  const { id } = await params;
  const body = (await request.json()) as UpdateModelBody;
  const db = getDb();

  const existing = db.prepare("SELECT id FROM models WHERE id = ?").get(id);
  if (!existing) return NextResponse.json({ error: "not found" }, { status: 404 });

  const updates: string[] = [];
  const values: unknown[] = [];

  if (body.name !== undefined) { updates.push("name = ?"); values.push(body.name); }
  if (body.style !== undefined) { updates.push("style = ?"); values.push(body.style); }
  if (body.strategy !== undefined) { updates.push("strategy = ?"); values.push(body.strategy); }
  if (body.notes !== undefined) { updates.push("notes = ?"); values.push(body.notes); }
  if (body.platforms !== undefined) { updates.push("platforms = ?"); values.push(JSON.stringify(body.platforms)); }
  if (body.appearance !== undefined) { updates.push("appearance = ?"); values.push(body.appearance); }
  if (body.best_formats !== undefined) { updates.push("best_formats = ?"); values.push(body.best_formats); }
  if (body.avoid !== undefined) { updates.push("avoid = ?"); values.push(body.avoid); }
  if (body.location !== undefined) { updates.push("location = ?"); values.push(body.location); }
  if (body.timezone !== undefined) { updates.push("timezone = ?"); values.push(body.timezone); }
  if (body.photos !== undefined) { updates.push("photos = ?"); values.push(JSON.stringify(body.photos)); }
  if (body.avatar_url !== undefined) { updates.push("avatar_url = ?"); values.push(body.avatar_url); }
  if (body.distinguishing_features !== undefined) { updates.push("distinguishing_features = ?"); values.push(body.distinguishing_features); }
  if (body.ethnicity_look !== undefined) { updates.push("ethnicity_look = ?"); values.push(body.ethnicity_look); }
  if (body.clothing_style !== undefined) { updates.push("clothing_style = ?"); values.push(body.clothing_style); }
  if (body.photo_quality_notes !== undefined) { updates.push("photo_quality_notes = ?"); values.push(body.photo_quality_notes); }
  if (body.primary_angle !== undefined) { updates.push("primary_angle = ?"); values.push(body.primary_angle); }
  if (body.secondary_angles !== undefined) { updates.push("secondary_angles = ?"); values.push(JSON.stringify(body.secondary_angles)); }
  if (body.angle_backstory !== undefined) { updates.push("angle_backstory = ?"); values.push(body.angle_backstory); }
  if (body.angle_props !== undefined) { updates.push("angle_props = ?"); values.push(JSON.stringify(body.angle_props)); }

  if (updates.length > 0) {
    updates.push("updated_at = unixepoch()");
    values.push(id);
    db.prepare(`UPDATE models SET ${updates.join(", ")} WHERE id = ?`).run(...values);
  }

  const row = db.prepare("SELECT * FROM models WHERE id = ?").get(id);
  return NextResponse.json(row);
}

export async function DELETE(_request: Request, { params }: RouteParams) {
  const { id } = await params;
  const db = getDb();
  db.prepare("DELETE FROM models WHERE id = ?").run(id);
  return NextResponse.json({ ok: true });
}
