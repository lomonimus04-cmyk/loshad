import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { v4 as uuid } from "uuid";

export async function GET() {
  const db = getDb();
  const rows = db.prepare("SELECT * FROM models ORDER BY created_at DESC").all();
  return NextResponse.json(rows);
}

type CreateModelBody = {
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

export async function POST(request: Request) {
  const body = (await request.json()) as CreateModelBody;
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) {
    return NextResponse.json({ error: "name is required" }, { status: 400 });
  }

  const db = getDb();
  const id = uuid();
  const platforms = JSON.stringify(Array.isArray(body.platforms) ? body.platforms : ["tiktok", "instagram"]);

  const photos = JSON.stringify(Array.isArray(body.photos) ? body.photos : []);

  const secondaryAngles = JSON.stringify(Array.isArray(body.secondary_angles) ? body.secondary_angles : []);
  const angleProps = JSON.stringify(Array.isArray(body.angle_props) ? body.angle_props : []);

  db.prepare(
    `INSERT INTO models (id, name, style, platforms, strategy, notes, appearance, best_formats, avoid, location, timezone, photos, avatar_url, distinguishing_features, ethnicity_look, clothing_style, photo_quality_notes, primary_angle, secondary_angles, angle_backstory, angle_props)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, name, body.style || "", platforms, body.strategy || "", body.notes || "", body.appearance || "", body.best_formats || "", body.avoid || "", body.location || "", body.timezone || "", photos, body.avatar_url || "", body.distinguishing_features || "", body.ethnicity_look || "", body.clothing_style || "", body.photo_quality_notes || "", body.primary_angle || "", secondaryAngles, body.angle_backstory || "", angleProps);

  const row = db.prepare("SELECT * FROM models WHERE id = ?").get(id);
  return NextResponse.json(row, { status: 201 });
}
