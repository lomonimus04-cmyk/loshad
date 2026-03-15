import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const platform = searchParams.get("platform") || "all";
  const days = parseInt(searchParams.get("days") || "30", 10);
  const modelId = searchParams.get("model_id") || "";

  const db = getDb();

  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - days);
  const cutoff = cutoffDate.toISOString().split("T")[0];

  // Get aggregate metrics
  const platformFilter = platform !== "all" ? "AND platform = ?" : "";
  const modelFilter = modelId ? "AND model_id = ?" : "";
  const params: (string | number)[] = [cutoff];
  if (platform !== "all") params.push(platform);
  if (modelId) params.push(modelId);

  const totals = db
    .prepare(
      `SELECT 
        COALESCE(SUM(views), 0) as total_views,
        COALESCE(SUM(likes), 0) as total_likes,
        COALESCE(SUM(comments), 0) as total_comments,
        COALESCE(SUM(shares), 0) as total_shares,
        COALESCE(MAX(followers), 0) as followers,
        COALESCE(AVG(engagement_rate), 0) as avg_engagement,
        COUNT(*) as snapshot_count
       FROM analytics_snapshots
       WHERE snapshot_date >= ? ${platformFilter} ${modelFilter}`,
    )
    .get(...params) as {
      total_views: number;
      total_likes: number;
      total_comments: number;
      total_shares: number;
      followers: number;
      avg_engagement: number;
      snapshot_count: number;
    };

  // Get daily breakdown for charts
  const daily = db
    .prepare(
      `SELECT 
        snapshot_date as date,
        SUM(views) as views,
        SUM(likes) as likes,
        SUM(comments) as comments,
        SUM(shares) as shares,
        MAX(followers) as followers,
        AVG(engagement_rate) as engagement_rate
       FROM analytics_snapshots
       WHERE snapshot_date >= ? ${platformFilter} ${modelFilter}
       GROUP BY snapshot_date
       ORDER BY snapshot_date ASC`,
    )
    .all(...params) as Array<{
      date: string;
      views: number;
      likes: number;
      comments: number;
      shares: number;
      followers: number;
      engagement_rate: number;
    }>;

  // Get top performing posts
  const posts = db
    .prepare(
      `SELECT id, caption as title, platform, views, likes, comments, shares, posted_at as date
       FROM content_posts
       WHERE posted_at >= ? ${platformFilter} ${modelFilter}
       ORDER BY views DESC
       LIMIT 10`,
    )
    .all(...params) as Array<{
      id: string;
      title: string;
      platform: string;
      views: number;
      likes: number;
      comments: number;
      shares: number;
      date: string;
    }>;

  // Calculate change vs previous period
  const prevCutoff = new Date(cutoffDate);
  prevCutoff.setDate(prevCutoff.getDate() - days);
  const prevCutoffStr = prevCutoff.toISOString().split("T")[0];

  const prevParams: (string | number)[] = [prevCutoffStr, cutoff];
  if (platform !== "all") {
    prevParams.push(platform);
  }
  if (modelId) {
    prevParams.push(modelId);
  }

  const prevTotals = db
    .prepare(
      `SELECT 
        COALESCE(SUM(views), 0) as total_views,
        COALESCE(SUM(likes), 0) as total_likes,
        COALESCE(SUM(comments), 0) as total_comments,
        COALESCE(SUM(shares), 0) as total_shares
       FROM analytics_snapshots
       WHERE snapshot_date >= ? AND snapshot_date < ? ${platformFilter} ${modelFilter}`,

    )
    .get(...prevParams) as {
      total_views: number;
      total_likes: number;
      total_comments: number;
      total_shares: number;
    };

  const calcChange = (current: number, prev: number) => {
    if (prev === 0) return current > 0 ? 100 : 0;
    return parseFloat((((current - prev) / prev) * 100).toFixed(1));
  };

  return NextResponse.json({
    totals: {
      views: totals.total_views,
      likes: totals.total_likes,
      comments: totals.total_comments,
      shares: totals.total_shares,
      followers: totals.followers,
      engagement_rate: parseFloat(totals.avg_engagement.toFixed(1)),
      snapshot_count: totals.snapshot_count,
    },
    changes: {
      views: calcChange(totals.total_views, prevTotals.total_views),
      likes: calcChange(totals.total_likes, prevTotals.total_likes),
      comments: calcChange(totals.total_comments, prevTotals.total_comments),
      shares: calcChange(totals.total_shares, prevTotals.total_shares),
    },
    daily,
    posts,
  });
}
