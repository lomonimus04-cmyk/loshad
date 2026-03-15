import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { v4 as uuid } from "uuid";
import path from "node:path";

const UPLOAD_DIR = path.join(process.cwd(), "data", "uploads");

const VISION_PROMPT = `Ты — AI-аналитик. Перед тобой скриншот аналитики из социальной сети (TikTok или Instagram).

Извлеки все метрики, которые видишь на скриншоте. Верни ТОЛЬКО JSON без markdown-обёртки.

Формат ответа:
{
  "platform": "tiktok" или "instagram",
  "metrics": {
    "views": число или null,
    "likes": число или null,
    "comments": число или null,
    "shares": число или null,
    "followers": число или null,
    "engagement_rate": число (в процентах) или null
  },
  "posts": [
    {
      "title": "название/описание видео если видно",
      "views": число или null,
      "likes": число или null,
      "comments": число или null,
      "shares": число или null,
      "date": "дата если видна (формат YYYY-MM-DD)" или null
    }
  ],
  "period": "период если указан на скриншоте" или null,
  "confidence": "high" или "medium" или "low"
}

Правила:
- Числа типа "1.2K" → 1200, "45.3K" → 45300, "1.5M" → 1500000
- Если метрика не видна на скриншоте — ставь null
- Если видишь таблицу постов — заполни массив posts
- confidence: high если чётко видны цифры, low если скриншот размытый/обрезанный
- Верни ТОЛЬКО JSON, без объяснений`;

type ScreenshotRow = {
  id: string;
  model_id: string | null;
  platform: string;
  filename: string;
  original_name: string;
  parsed_data: string;
  status: string;
  created_at: number;
};

export async function POST(request: Request) {
  const body = await request.json();
  const screenshotId = body.screenshot_id as string;

  if (!screenshotId) {
    return NextResponse.json({ error: "screenshot_id is required" }, { status: 400 });
  }

  const db = getDb();
  const screenshot = db
    .prepare("SELECT * FROM analytics_screenshots WHERE id = ?")
    .get(screenshotId) as ScreenshotRow | undefined;

  if (!screenshot) {
    return NextResponse.json({ error: "screenshot not found" }, { status: 404 });
  }

  const filePath = path.join(UPLOAD_DIR, screenshot.filename);
  if (!filePath.startsWith(UPLOAD_DIR) || !existsSync(filePath)) {
    return NextResponse.json({ error: "file not found on disk" }, { status: 404 });
  }

  const apiKey = process.env.CLAUDE_API_KEY;
  if (!apiKey) {
    // Mock parsing for development without API key
    const mockData = generateMockParsedData(screenshot.platform);
    saveParsedData(db, screenshot, mockData);
    return NextResponse.json({
      screenshot_id: screenshotId,
      status: "parsed",
      parsed_data: mockData,
      mock: true,
    });
  }

  // Real Claude Vision parsing
  const imageBuffer = await readFile(filePath);
  const base64Image = imageBuffer.toString("base64");
  const ext = screenshot.filename.split(".").pop()?.toLowerCase() || "png";
  const mediaType = ext === "jpg" || ext === "jpeg"
    ? "image/jpeg"
    : ext === "webp"
      ? "image/webp"
      : "image/png";

  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 2048,
        messages: [
          {
            role: "user",
            content: [
              {
                type: "image",
                source: {
                  type: "base64",
                  media_type: mediaType,
                  data: base64Image,
                },
              },
              {
                type: "text",
                text: VISION_PROMPT,
              },
            ],
          },
        ],
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error("Claude Vision API error:", response.status, errText);
      return NextResponse.json(
        { error: `Claude API error: ${response.status}` },
        { status: 502 },
      );
    }

    const data = (await response.json()) as {
      content: Array<{ type: string; text: string }>;
    };

    const rawText = data.content?.[0]?.text || "";
    const parsedData = parseVisionResponse(rawText);

    if (!parsedData) {
      return NextResponse.json(
        { error: "Failed to parse Claude Vision response", raw: rawText },
        { status: 422 },
      );
    }

    saveParsedData(db, screenshot, parsedData);

    return NextResponse.json({
      screenshot_id: screenshotId,
      status: "parsed",
      parsed_data: parsedData,
      mock: false,
    });
  } catch (error) {
    console.error("Vision parsing error:", error);
    return NextResponse.json(
      { error: "Vision parsing failed" },
      { status: 500 },
    );
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function parseVisionResponse(text: string): any {
  // Try to extract JSON from the response
  let cleaned = text.trim();

  // Remove markdown code fences if present
  if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/, "").replace(/\s*```$/, "");
  }

  try {
    return JSON.parse(cleaned);
  } catch {
    // Try to find JSON object in the text
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        return JSON.parse(match[0]);
      } catch {
        return null;
      }
    }
    return null;
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function saveParsedData(db: ReturnType<typeof getDb>, screenshot: ScreenshotRow, parsedData: any) {
  const metrics = parsedData.metrics || {};

  // Update screenshot record
  db.prepare(
    `UPDATE analytics_screenshots SET parsed_data = ?, status = 'parsed' WHERE id = ?`,
  ).run(JSON.stringify(parsedData), screenshot.id);

  // Save to analytics_snapshots for charts
  const today = new Date().toISOString().split("T")[0];
  const snapshotId = uuid();

  db.prepare(
    `INSERT INTO analytics_snapshots (id, model_id, platform, followers, views, likes, comments, shares, engagement_rate, extra, snapshot_date)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    snapshotId,
    screenshot.model_id || null,
    parsedData.platform || screenshot.platform,
    metrics.followers || 0,
    metrics.views || 0,
    metrics.likes || 0,
    metrics.comments || 0,
    metrics.shares || 0,
    metrics.engagement_rate || 0,
    JSON.stringify({ screenshot_id: screenshot.id, confidence: parsedData.confidence, period: parsedData.period }),
    today,
  );

  // Save individual posts if found
  if (Array.isArray(parsedData.posts) && parsedData.posts.length > 0) {
    const insertPost = db.prepare(
      `INSERT INTO content_posts (id, model_id, platform, caption, views, likes, comments, shares, posted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );

    for (const post of parsedData.posts) {
      insertPost.run(
        uuid(),
        screenshot.model_id || null,
        parsedData.platform || screenshot.platform,
        post.title || "",
        post.views || 0,
        post.likes || 0,
        post.comments || 0,
        post.shares || 0,
        post.date || today,
      );
    }
  }

  // Auto-update goals for this model
  if (screenshot.model_id) {
    autoUpdateGoals(db, screenshot.model_id);
  }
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

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function generateMockParsedData(platform: string): any {
  const isTiktok = platform === "tiktok";
  const base = isTiktok
    ? { views: 45200, likes: 5890, comments: 342, shares: 189, followers: 12400 }
    : { views: 12300, likes: 1850, comments: 124, shares: 67, followers: 5200 };

  // Add some randomness
  const rand = (n: number) => Math.round(n * (0.7 + Math.random() * 0.6));

  return {
    platform,
    metrics: {
      views: rand(base.views),
      likes: rand(base.likes),
      comments: rand(base.comments),
      shares: rand(base.shares),
      followers: rand(base.followers),
      engagement_rate: parseFloat((((rand(base.likes) + rand(base.comments)) / rand(base.views)) * 100).toFixed(1)),
    },
    posts: [
      {
        title: isTiktok ? "AI Girl утренняя рутина" : "Outfit of the day",
        views: rand(base.views),
        likes: rand(base.likes),
        comments: rand(base.comments),
        shares: rand(base.shares),
        date: new Date().toISOString().split("T")[0],
      },
    ],
    period: "7 дней",
    confidence: "high",
  };
}
