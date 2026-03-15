import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

type Alert = {
  id: string;
  icon: "trend" | "warning" | "idea" | "success" | "video";
  title: string;
  description: string;
  action: string;
  actionTarget: string; // PageId or "chat:<prompt>"
  type: "info" | "warning" | "success";
};

export async function GET() {
  const db = getDb();
  const alerts: Alert[] = [];

  // --- 1. Метрики: последние снапшоты ---
  try {
    const latestSnapshots = db
      .prepare(
        `SELECT snapshot_date, SUM(views) as views, SUM(likes) as likes,
                SUM(comments) as comments, AVG(engagement_rate) as engagement_rate
         FROM analytics_snapshots
         GROUP BY snapshot_date
         ORDER BY snapshot_date DESC
         LIMIT 2`
      )
      .all() as Array<{
        snapshot_date: string;
        views: number;
        likes: number;
        comments: number;
        engagement_rate: number;
      }>;

    if (latestSnapshots.length >= 2) {
      const [latest, prev] = latestSnapshots;
      const viewsChange = prev.views > 0
        ? Math.round(((latest.views - prev.views) / prev.views) * 100)
        : 0;

      if (viewsChange < -15) {
        alerts.push({
          id: "metrics-drop",
          icon: "warning",
          title: "Просмотры упали",
          description: `Просмотры снизились на ${Math.abs(viewsChange)}% (${latest.views.toLocaleString("ru")} vs ${prev.views.toLocaleString("ru")}). Проверьте контент-стратегию.`,
          action: "Аналитика",
          actionTarget: "analytics",
          type: "warning",
        });
      } else if (viewsChange > 20) {
        alerts.push({
          id: "metrics-up",
          icon: "success",
          title: "Рост просмотров!",
          description: `Просмотры выросли на ${viewsChange}% (${latest.views.toLocaleString("ru")}). Продолжайте в том же духе!`,
          action: "Аналитика",
          actionTarget: "analytics",
          type: "success",
        });
      }

      if (latest.engagement_rate > 0) {
        const engChange = prev.engagement_rate > 0
          ? latest.engagement_rate - prev.engagement_rate
          : 0;
        if (engChange < -1) {
          alerts.push({
            id: "engagement-drop",
            icon: "warning",
            title: "Engagement падает",
            description: `ER снизился до ${latest.engagement_rate.toFixed(1)}% (было ${prev.engagement_rate.toFixed(1)}%). Попробуйте формат с вопросами или CTA.`,
            action: "Подробнее",
            actionTarget: "analytics",
            type: "warning",
          });
        }
      }
    } else if (latestSnapshots.length === 0) {
      alerts.push({
        id: "no-metrics",
        icon: "idea",
        title: "Нет данных аналитики",
        description: "Загрузите скриншоты метрик из TikTok/Instagram для отслеживания прогресса.",
        action: "Загрузить",
        actionTarget: "analytics",
        type: "info",
      });
    }
  } catch { /* db not ready */ }

  // --- 2. Тренды ---
  try {
    const freshTrends = db
      .prepare(
        `SELECT title, view_count, type FROM trends
         WHERE type = 'hashtag'
         ORDER BY created_at DESC, rank ASC
         LIMIT 3`
      )
      .all() as Array<{ title: string; view_count: number; type: string }>;

    if (freshTrends.length > 0) {
      const top = freshTrends[0];
      const viewsStr = top.view_count > 1_000_000
        ? `${(top.view_count / 1_000_000).toFixed(1)}M`
        : top.view_count > 1_000
          ? `${(top.view_count / 1_000).toFixed(0)}K`
          : String(top.view_count);
      alerts.push({
        id: "trend-hot",
        icon: "trend",
        title: "Топ тренд: " + top.title,
        description: `${viewsStr} просмотров. Ещё в топе: ${freshTrends.slice(1).map(t => t.title).join(", ") || "—"}`,
        action: "Тренды",
        actionTarget: "trends",
        type: "info",
      });
    }
  } catch { /* ok */ }

  // --- 3. Генерации ---
  try {
    const failedCount = (
      db.prepare(`SELECT COUNT(*) as c FROM generations WHERE status = 'failed'`).get() as { c: number }
    ).c;
    const pendingCount = (
      db.prepare(`SELECT COUNT(*) as c FROM generations WHERE status IN ('pending','generating')`).get() as { c: number }
    ).c;
    const approvedCount = (
      db.prepare(`SELECT COUNT(*) as c FROM generations WHERE status = 'approved'`).get() as { c: number }
    ).c;
    const totalCount = (
      db.prepare(`SELECT COUNT(*) as c FROM generations`).get() as { c: number }
    ).c;

    if (failedCount > 0) {
      alerts.push({
        id: "gen-failed",
        icon: "warning",
        title: `${failedCount} генераций провалились`,
        description: "Проверьте настройки движка или попробуйте другие параметры.",
        action: "Студия",
        actionTarget: "studio",
        type: "warning",
      });
    }

    if (pendingCount > 0) {
      alerts.push({
        id: "gen-pending",
        icon: "video",
        title: `${pendingCount} генераций в процессе`,
        description: "Видео генерируются. Проверьте статус в Студии.",
        action: "Студия",
        actionTarget: "studio",
        type: "info",
      });
    }

    if (approvedCount >= 3) {
      alerts.push({
        id: "gen-ready",
        icon: "success",
        title: `${approvedCount} видео готовы к публикации`,
        description: "Одобренные видео ждут загрузки на платформы.",
        action: "Студия",
        actionTarget: "studio",
        type: "success",
      });
    }

    if (totalCount === 0) {
      alerts.push({
        id: "gen-empty",
        icon: "idea",
        title: "Нет генераций",
        description: "Создайте первое видео в Студии с помощью Kling AI.",
        action: "Создать",
        actionTarget: "studio",
        type: "info",
      });
    }
  } catch { /* ok */ }

  // --- 4. Цели ---
  try {
    const behindGoals = db
      .prepare(
        `SELECT g.title, g.target_value, g.current_value, g.deadline, m.name as model_name
         FROM strategy_goals g
         LEFT JOIN models m ON g.model_id = m.id
         WHERE g.status = 'active' AND g.target_value > 0
           AND g.current_value < g.target_value * 0.5
           AND g.deadline != '' AND g.deadline < date('now', '+7 days')
         LIMIT 2`
      )
      .all() as Array<{
        title: string;
        target_value: number;
        current_value: number;
        deadline: string;
        model_name: string | null;
      }>;

    for (const goal of behindGoals) {
      const pct = Math.round((goal.current_value / goal.target_value) * 100);
      alerts.push({
        id: `goal-behind-${goal.title.slice(0, 10)}`,
        icon: "warning",
        title: `Цель отстаёт: ${goal.title}`,
        description: `${pct}% от цели${goal.model_name ? ` (${goal.model_name})` : ""}. Дедлайн: ${goal.deadline}.`,
        action: "Стратегия",
        actionTarget: "strategy",
        type: "warning",
      });
    }
  } catch { /* ok */ }

  // --- 5. Модели без активности ---
  try {
    const inactiveModels = db
      .prepare(
        `SELECT m.name FROM models m
         WHERE m.id NOT IN (
           SELECT DISTINCT model_id FROM generations WHERE model_id IS NOT NULL AND created_at > unixepoch() - 604800
         )
         LIMIT 3`
      )
      .all() as Array<{ name: string }>;

    if (inactiveModels.length > 0) {
      alerts.push({
        id: "models-inactive",
        icon: "idea",
        title: "Модели без контента",
        description: `${inactiveModels.map(m => m.name).join(", ")} — нет генераций за 7 дней. Пора создать новый контент.`,
        action: "Студия",
        actionTarget: "studio",
        type: "info",
      });
    }
  } catch { /* ok */ }

  // Fallback: если алертов нет вообще
  if (alerts.length === 0) {
    alerts.push({
      id: "all-good",
      icon: "success",
      title: "Всё в порядке",
      description: "Нет срочных уведомлений. Начните работу с генерации видео или загрузки метрик.",
      action: "Студия",
      actionTarget: "studio",
      type: "success",
    });
  }

  return NextResponse.json({ alerts: alerts.slice(0, 5) });
}
