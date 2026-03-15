import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { v4 as uuid } from "uuid";

export async function GET() {
  const db = getDb();
  const rows = db.prepare("SELECT * FROM chat_messages ORDER BY created_at ASC LIMIT 200").all();
  return NextResponse.json(rows);
}

type SaveMessageBody = {
  role?: string;
  content?: string;
  agent_type?: string;
  model_context?: string;
};

export async function POST(request: Request) {
  const body = (await request.json()) as SaveMessageBody;
  const content = typeof body.content === "string" ? body.content.trim() : "";
  const role = body.role === "user" || body.role === "agent" || body.role === "system" ? body.role : "user";
  if (!content) {
    return NextResponse.json({ error: "content is required" }, { status: 400 });
  }

  const db = getDb();
  const id = uuid();

  db.prepare(
    `INSERT INTO chat_messages (id, role, content, agent_type, model_context)
     VALUES (?, ?, ?, ?, ?)`
  ).run(id, role, content, body.agent_type || "analyst", body.model_context || "");

  return NextResponse.json({ id }, { status: 201 });
}

export async function DELETE() {
  const db = getDb();
  db.prepare("DELETE FROM chat_messages").run();
  return NextResponse.json({ ok: true });
}
