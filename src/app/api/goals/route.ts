import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { v4 as uuid } from "uuid";

export async function GET() {
  const db = getDb();
  const rows = db.prepare("SELECT * FROM strategy_goals ORDER BY created_at DESC").all();
  return NextResponse.json(rows);
}

type CreateGoalBody = {
  model_id?: string;
  title?: string;
  description?: string;
  target_value?: number;
  current_value?: number;
  metric?: string;
  deadline?: string;
  status?: string;
};

export async function POST(request: Request) {
  const body = (await request.json()) as CreateGoalBody;
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const modelId = typeof body.model_id === "string" ? body.model_id.trim() : "";
  if (!title || !modelId) {
    return NextResponse.json({ error: "title and model_id are required" }, { status: 400 });
  }

  const db = getDb();
  const id = uuid();

  db.prepare(
    `INSERT INTO strategy_goals (id, model_id, title, description, target_value, current_value, metric, deadline, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id, modelId, title,
    body.description || "",
    body.target_value ?? 0,
    body.current_value ?? 0,
    body.metric || "",
    body.deadline || "",
    body.status || "active"
  );

  const row = db.prepare("SELECT * FROM strategy_goals WHERE id = ?").get(id);
  return NextResponse.json(row, { status: 201 });
}
