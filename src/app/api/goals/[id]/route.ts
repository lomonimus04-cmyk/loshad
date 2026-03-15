import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

type RouteParams = { params: Promise<{ id: string }> };

export async function PUT(request: Request, { params }: RouteParams) {
  const { id } = await params;
  const body = (await request.json()) as Record<string, unknown>;
  const db = getDb();

  const existing = db.prepare("SELECT id FROM strategy_goals WHERE id = ?").get(id);
  if (!existing) return NextResponse.json({ error: "not found" }, { status: 404 });

  const allowed = ["title", "description", "target_value", "current_value", "metric", "deadline", "status"];
  const updates: string[] = [];
  const values: unknown[] = [];

  for (const key of allowed) {
    if (body[key] !== undefined) {
      updates.push(`${key} = ?`);
      values.push(body[key]);
    }
  }

  if (updates.length > 0) {
    updates.push("updated_at = unixepoch()");
    values.push(id);
    db.prepare(`UPDATE strategy_goals SET ${updates.join(", ")} WHERE id = ?`).run(...values);
  }

  const row = db.prepare("SELECT * FROM strategy_goals WHERE id = ?").get(id);
  return NextResponse.json(row);
}

export async function DELETE(_request: Request, { params }: RouteParams) {
  const { id } = await params;
  const db = getDb();
  db.prepare("DELETE FROM strategy_goals WHERE id = ?").run(id);
  return NextResponse.json({ ok: true });
}
