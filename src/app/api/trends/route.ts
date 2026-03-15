import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { v4 as uuid } from "uuid";
import { scrapeTCC, type RawSound, type RawHashtag } from "@/lib/tcc-scraper";

/* ------------------------------------------------------------------ */
/*  TikTok Creative Center — Playwright scraper API                    */
/*  Получаем до 100 звуков и 100 хештегов с фильтрами по стране/периоду*/
/* ------------------------------------------------------------------ */

/* ---------- helpers ---------------------------------------------- */

type TrendPoint = { time: number; value: number };

function trendDirection(points?: TrendPoint[]): string {
  if (!points || points.length < 2) return "stable";
  const first = points[0].value;
  const last = points[points.length - 1].value;
  if (last > first * 1.2) return "rising";
  if (last < first * 0.8) return "falling";
  return "stable";
}

function scoreFromRank(rank: number, total: number): number {
  const pct = rank / total;
  if (pct <= 0.05) return 10;
  if (pct <= 0.1) return 9;
  if (pct <= 0.2) return 8;
  if (pct <= 0.35) return 7;
  if (pct <= 0.5) return 6;
  if (pct <= 0.7) return 5;
  return 4;
}

function relevanceFromScore(score: number): string {
  if (score >= 8) return "high";
  if (score >= 6) return "medium";
  return "low";
}

/* ------------------------------------------------------------------ */
/*  GET  — return cached trends from DB                                */
/* ------------------------------------------------------------------ */

export async function GET() {
  const db = getDb();
  const rows = db
    .prepare(`SELECT * FROM trends ORDER BY type ASC, rank ASC LIMIT 200`)
    .all();
  return NextResponse.json({ trends: rows });
}

/* ------------------------------------------------------------------ */
/*  POST — fetch fresh data via Playwright scraper                     */
/*  Body: { country?: string, period?: 7|30|120 }                     */
/* ------------------------------------------------------------------ */

const VALID_PERIODS = [7, 30, 120];

let fetchInProgress = false;

export async function POST(req: NextRequest) {
  // Prevent concurrent fetches
  if (fetchInProgress) {
    return NextResponse.json(
      { ok: false, errors: ["Загрузка уже выполняется"], trends: [] },
      { status: 429 },
    );
  }
  fetchInProgress = true;

  try {
    const body = await req.json().catch(() => ({}));
    const country = typeof body.country === "string" ? body.country.toUpperCase() : "";
    const period = VALID_PERIODS.includes(body.period) ? body.period : 7;
    return await doFetch(country, period);
  } finally {
    fetchInProgress = false;
  }
}

async function doFetch(country: string, period: number) {
  const db = getDb();

  let scraped;
  try {
    scraped = await scrapeTCC(country, period);
  } catch (e: unknown) {
    return NextResponse.json(
      { ok: false, errors: [`Scraper: ${e instanceof Error ? e.message : String(e)}`], trends: [] },
      { status: 502 },
    );
  }

  type Row = [string, string, string, string, string, number, string, string, number, number, number, string, number, number, string, string];
  const rows: Row[] = [];

  // --- Hashtags ---
  const total_h = scraped.hashtags.length || 100;
  for (const h of scraped.hashtags as RawHashtag[]) {
    const name = h.hashtag_name;
    if (!name) continue;
    const score = scoreFromRank(h.rank, total_h);
    const dir = trendDirection(h.trend);

    rows.push([
      uuid(), "tiktok", "hashtag",
      `#${name}`,
      "",
      score, relevanceFromScore(score),
      `https://www.tiktok.com/tag/${encodeURIComponent(name)}`,
      h.publish_cnt || 0, h.video_views || 0, h.creators?.length ?? 0,
      country || "ALL", period, h.rank || 0, dir,
      JSON.stringify(h),
    ]);
  }

  // --- Sounds ---
  const total_s = scraped.sounds.length || 100;
  for (const s of scraped.sounds as RawSound[]) {
    if (!s.title) continue;
    const score = scoreFromRank(s.rank, total_s);
    const dir = trendDirection(s.trend);

    rows.push([
      uuid(), "tiktok", "sound",
      s.title,
      s.author || "",
      score, relevanceFromScore(score),
      s.link || `https://www.tiktok.com/music/id-${s.clip_id}`,
      0, 0, 0,
      country || "ALL", period, s.rank || 0, dir,
      JSON.stringify(s),
    ]);
  }

  // Atomic: DELETE + INSERT all in one transaction
  const insertStmt = db.prepare(`
    INSERT INTO trends (id, platform, type, title, description, score, relevance,
      source_url, video_count, view_count, creator_count, country, period,
      rank, trend_direction, raw_data) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `);
  const writeAll = db.transaction(() => {
    db.prepare(`DELETE FROM trends`).run();
    for (const r of rows) insertStmt.run(...r);
  });
  writeAll();

  const result = db
    .prepare(`SELECT * FROM trends ORDER BY type ASC, rank ASC LIMIT 200`)
    .all();

  return NextResponse.json({
    ok: scraped.errors.length === 0,
    fetched: {
      hashtags: scraped.hashtags.length,
      sounds: scraped.sounds.length,
    },
    errors: scraped.errors,
    trends: result,
  });
}
