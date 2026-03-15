import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { v4 as uuid } from "uuid";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const modelId = searchParams.get("model_id");
  const platform = searchParams.get("platform");
  const generationId = searchParams.get("generation_id");
  const limit = Math.min(Math.max(Number(searchParams.get("limit") || 50), 1), 200);
  const offset = Math.max(Number(searchParams.get("offset") || 0), 0);

  const db = getDb();
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (modelId) {
    conditions.push("p.model_id = ?");
    params.push(modelId);
  }
  if (platform) {
    conditions.push("p.platform = ?");
    params.push(platform);
  }
  if (generationId) {
    conditions.push("p.generation_id = ?");
    params.push(generationId);
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  const rows = db
    .prepare(
      `SELECT p.*, m.name as model_name, g.prompt as generation_prompt, g.video_url
       FROM content_posts p
       LEFT JOIN models m ON p.model_id = m.id
       LEFT JOIN generations g ON p.generation_id = g.id
       ${where}
       ORDER BY p.created_at DESC
       LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset);

  const total = db
    .prepare(`SELECT COUNT(*) as count FROM content_posts p ${where}`)
    .get(...params) as { count: number };

  return NextResponse.json({ rows, total: total.count });
}

type CreatePostBody = {
  model_id?: string;
  generation_id?: string;
  platform?: string;
  url?: string;
  caption?: string;
  hashtags?: string;
  published_at?: string;
  notes?: string;
};

export async function POST(request: Request) {
  const body = (await request.json()) as CreatePostBody;
  const db = getDb();
  const id = uuid();
  const now = new Date().toISOString().split("T")[0];

  db.prepare(
    `INSERT INTO content_posts (id, model_id, generation_id, platform, url, caption, hashtags, published_at, posted_at, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'published')`
  ).run(
    id,
    body.model_id || null,
    body.generation_id || null,
    body.platform || "tiktok",
    body.url || "",
    body.caption || "",
    body.hashtags || "",
    body.published_at || now,
    body.published_at || now
  );

  // If linked to a generation, update its status to 'published'
  if (body.generation_id) {
    db.prepare("UPDATE generations SET status = 'published', updated_at = unixepoch() WHERE id = ?").run(body.generation_id);
  }

  // Auto-update goals for this model
  if (body.model_id) {
    autoUpdateGoals(db, body.model_id);
  }

  const row = db
    .prepare(
      `SELECT p.*, m.name as model_name
       FROM content_posts p
       LEFT JOIN models m ON p.model_id = m.id
       WHERE p.id = ?`
    )
    .get(id);
  return NextResponse.json(row, { status: 201 });
}

/** Auto-update strategy_goals.current_value from aggregated metrics */
function autoUpdateGoals(db: ReturnType<typeof getDb>, modelId: string) {
  const goals = db
    .prepare("SELECT id, metric FROM strategy_goals WHERE model_id = ? AND status = 'active'")
    .all(modelId) as Array<{ id: string; metric: string }>;

  if (!goals.length) return;

  for (const goal of goals) {
    let value: number | null = null;
    const m = goal.metric.toLowerCase();

    if (m === "posts" || m === "видео" || m === "публикации") {
      // Count total posts for this model
      const row = db
        .prepare("SELECT COUNT(*) as cnt FROM content_posts WHERE model_id = ?")
        .get(modelId) as { cnt: number };
      value = row.cnt;
    } else if (["views", "просмотры"].includes(m)) {
      const row = db
        .prepare("SELECT COALESCE(SUM(views), 0) as total FROM analytics_snapshots WHERE model_id = ?")
        .get(modelId) as { total: number };
      value = row.total;
    } else if (["likes", "лайки"].includes(m)) {
      const row = db
        .prepare("SELECT COALESCE(SUM(likes), 0) as total FROM analytics_snapshots WHERE model_id = ?")
        .get(modelId) as { total: number };
      value = row.total;
    } else if (["followers", "подписчики"].includes(m)) {
      const row = db
        .prepare("SELECT COALESCE(MAX(followers), 0) as total FROM analytics_snapshots WHERE model_id = ?")
        .get(modelId) as { total: number };
      value = row.total;
    } else if (["comments", "комментарии"].includes(m)) {
      const row = db
        .prepare("SELECT COALESCE(SUM(comments), 0) as total FROM analytics_snapshots WHERE model_id = ?")
        .get(modelId) as { total: number };
      value = row.total;
    } else if (["shares", "репосты"].includes(m)) {
      const row = db
        .prepare("SELECT COALESCE(SUM(shares), 0) as total FROM analytics_snapshots WHERE model_id = ?")
        .get(modelId) as { total: number };
      value = row.total;
    }

    if (value !== null) {
      db.prepare("UPDATE strategy_goals SET current_value = ?, updated_at = unixepoch() WHERE id = ?").run(value, goal.id);
    }
  }
}
