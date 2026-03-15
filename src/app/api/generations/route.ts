import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { v4 as uuid } from "uuid";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const modelId = searchParams.get("model_id");
  const status = searchParams.get("status");
  const engine = searchParams.get("engine");
  const limit = Math.min(Math.max(Number(searchParams.get("limit") || 50), 1), 200);
  const offset = Math.max(Number(searchParams.get("offset") || 0), 0);

  const db = getDb();
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (modelId) {
    conditions.push("g.model_id = ?");
    params.push(modelId);
  }
  if (status) {
    conditions.push("g.status = ?");
    params.push(status);
  }
  if (engine) {
    conditions.push("g.engine = ?");
    params.push(engine);
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  const rows = db
    .prepare(
      `SELECT g.*, m.name as model_name
       FROM generations g
       LEFT JOIN models m ON g.model_id = m.id
       ${where}
       ORDER BY g.created_at DESC
       LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset);

  const total = db
    .prepare(`SELECT COUNT(*) as count FROM generations g ${where}`)
    .get(...params) as { count: number };

  return NextResponse.json({ rows, total: total.count });
}

type CreateGenerationBody = {
  model_id?: string;
  engine?: string;
  task_type?: string;
  prompt?: string;
  negative_prompt?: string;
  params?: Record<string, unknown>;
  external_task_id?: string;
  status?: string;
};

export async function POST(request: Request) {
  const body = (await request.json()) as CreateGenerationBody;
  const db = getDb();
  const id = uuid();

  db.prepare(
    `INSERT INTO generations (id, model_id, engine, task_type, prompt, negative_prompt, params, status, external_task_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    body.model_id || null,
    body.engine || "kling",
    body.task_type || "text2video",
    body.prompt || "",
    body.negative_prompt || "",
    JSON.stringify(body.params || {}),
    body.status || "generating",
    body.external_task_id || ""
  );

  const row = db.prepare("SELECT * FROM generations WHERE id = ?").get(id);
  return NextResponse.json(row, { status: 201 });
}
