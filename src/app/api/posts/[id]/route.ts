import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

type RouteParams = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: RouteParams) {
  const { id } = await params;
  const db = getDb();
  const row = db
    .prepare(
      `SELECT p.*, m.name as model_name, g.prompt as generation_prompt, g.video_url
       FROM content_posts p
       LEFT JOIN models m ON p.model_id = m.id
       LEFT JOIN generations g ON p.generation_id = g.id
       WHERE p.id = ?`
    )
    .get(id);

  if (!row) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(row);
}

type UpdateBody = {
  url?: string;
  platform?: string;
  caption?: string;
  hashtags?: string;
  views?: number;
  likes?: number;
  comments?: number;
  shares?: number;
  notes?: string;
  status?: string;
};

export async function PATCH(request: Request, { params }: RouteParams) {
  const { id } = await params;
  const body = (await request.json()) as UpdateBody;
  const db = getDb();

  const existing = db.prepare("SELECT id FROM content_posts WHERE id = ?").get(id);
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const allowed = ["url", "platform", "caption", "hashtags", "views", "likes", "comments", "shares", "notes", "status"];
  const updates: string[] = [];
  const values: unknown[] = [];

  for (const key of allowed) {
    if ((body as Record<string, unknown>)[key] !== undefined) {
      updates.push(`${key} = ?`);
      values.push((body as Record<string, unknown>)[key]);
    }
  }

  if (updates.length) {
    values.push(id);
    db.prepare(`UPDATE content_posts SET ${updates.join(", ")} WHERE id = ?`).run(...values);
  }

  const row = db
    .prepare(
      `SELECT p.*, m.name as model_name
       FROM content_posts p
       LEFT JOIN models m ON p.model_id = m.id
       WHERE p.id = ?`
    )
    .get(id);
  return NextResponse.json(row);
}

export async function DELETE(_request: Request, { params }: RouteParams) {
  const { id } = await params;
  const db = getDb();
  const result = db.prepare("DELETE FROM content_posts WHERE id = ?").run(id);
  if (result.changes === 0) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
