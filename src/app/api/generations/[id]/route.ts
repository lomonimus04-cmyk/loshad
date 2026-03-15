import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

const ALLOWED_STATUSES = new Set(["generating", "completed", "approved", "rejected", "published", "failed"]);

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = getDb();
  const row = db
    .prepare(
      `SELECT g.*, m.name as model_name
       FROM generations g
       LEFT JOIN models m ON g.model_id = m.id
       WHERE g.id = ?`
    )
    .get(id);

  if (!row) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return NextResponse.json(row);
}

type UpdateBody = {
  status?: string;
  video_url?: string;
  status_msg?: string;
  cost?: number;
};

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = (await request.json()) as UpdateBody;
  const db = getDb();

  const existing = db.prepare("SELECT id FROM generations WHERE id = ?").get(id);
  if (!existing) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const updates: string[] = [];
  const params: unknown[] = [];

  if (body.status && ALLOWED_STATUSES.has(body.status)) {
    updates.push("status = ?");
    params.push(body.status);
  }
  if (typeof body.video_url === "string") {
    updates.push("video_url = ?");
    params.push(body.video_url);
  }
  if (typeof body.status_msg === "string") {
    updates.push("status_msg = ?");
    params.push(body.status_msg);
  }
  if (typeof body.cost === "number") {
    updates.push("cost = ?");
    params.push(body.cost);
  }

  if (updates.length) {
    updates.push("updated_at = unixepoch()");
    params.push(id);
    db.prepare(`UPDATE generations SET ${updates.join(", ")} WHERE id = ?`).run(...params);
  }

  const row = db.prepare("SELECT * FROM generations WHERE id = ?").get(id);
  return NextResponse.json(row);
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = getDb();
  const result = db.prepare("DELETE FROM generations WHERE id = ?").run(id);
  if (result.changes === 0) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
