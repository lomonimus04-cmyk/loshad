import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { v4 as uuid } from "uuid";
import { writeFile, mkdir } from "node:fs/promises";
import path from "node:path";

const UPLOAD_DIR = path.join(process.cwd(), "data", "uploads");

export async function GET() {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT s.*, m.name as model_name,
              p.caption as post_caption, p.url as post_url, p.platform as post_platform, p.published_at as post_published_at
       FROM analytics_screenshots s
       LEFT JOIN models m ON s.model_id = m.id
       LEFT JOIN content_posts p ON s.post_id = p.id
       ORDER BY s.created_at DESC`
    )
    .all();
  return NextResponse.json(rows);
}

export async function POST(request: Request) {
  const formData = await request.formData();
  const file = formData.get("file") as File | null;
  const platform = (formData.get("platform") as string) || "tiktok";
  const modelId = (formData.get("model_id") as string) || "";
  const postId = (formData.get("post_id") as string) || "";

  if (!file || !file.size) {
    return NextResponse.json({ error: "file is required" }, { status: 400 });
  }

  const allowedTypes = ["image/png", "image/jpeg", "image/webp"];
  if (!allowedTypes.includes(file.type)) {
    return NextResponse.json({ error: "only PNG, JPEG, WEBP images allowed" }, { status: 400 });
  }

  const maxSize = 10 * 1024 * 1024; // 10 MB
  if (file.size > maxSize) {
    return NextResponse.json({ error: "file too large (max 10MB)" }, { status: 400 });
  }

  await mkdir(UPLOAD_DIR, { recursive: true });

  const id = uuid();
  const ext = file.name.split(".").pop() || "png";
  const safeExt = ext.replace(/[^a-zA-Z0-9]/g, "").slice(0, 5);
  const filename = `${id}.${safeExt}`;
  const filePath = path.join(UPLOAD_DIR, filename);

  const buffer = Buffer.from(await file.arrayBuffer());
  await writeFile(filePath, buffer);

  const db = getDb();
  db.prepare(
    `INSERT INTO analytics_screenshots (id, model_id, platform, filename, original_name, post_id, status)
     VALUES (?, ?, ?, ?, ?, ?, 'uploaded')`
  ).run(id, modelId || null, platform, filename, file.name, postId || null);

  const row = db.prepare("SELECT * FROM analytics_screenshots WHERE id = ?").get(id);
  return NextResponse.json(row, { status: 201 });
}
