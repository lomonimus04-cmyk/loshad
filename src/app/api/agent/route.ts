import { NextResponse } from "next/server";
import { callAgent, type AgentMessage } from "@/lib/agent";
import { getDb } from "@/lib/db";

type ChatRequest = {
  message: string;
  history?: Array<{ role: string; content: string }>;
};

// --- Brief context: ~200-400 tokens instead of 5-10K ---
function buildBriefContext(): string {
  try {
    const db = getDb();
    const parts: string[] = [];

    // Models: 1 line each — name, id, angle, has appearance/photos
    const models = db.prepare(
      "SELECT id, name, primary_angle, appearance, photos FROM models ORDER BY created_at DESC"
    ).all() as Array<{ id: string; name: string; primary_angle: string; appearance: string; photos: string }>;

    if (models.length > 0) {
      parts.push("## Модели (" + models.length + ")");
      for (const m of models) {
        const hasAppearance = m.appearance ? "✅" : "❌";
        let photoCount = 0;
        try { photoCount = JSON.parse(m.photos || "[]").length; } catch { /* ignore */ }
        parts.push(`- ${m.name} [id:${m.id}] angle: ${m.primary_angle || "—"} | appearance: ${hasAppearance} | фото: ${photoCount}`);
      }
    } else {
      parts.push("## Модели\nНЕТ МОДЕЛЕЙ.");
    }

    // Generations summary: unreviewed count, approved unpublished
    const genStats = db.prepare(
      `SELECT
        SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as unreviewed,
        SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) as approved_unpublished
       FROM generations`
    ).get() as { unreviewed: number; approved_unpublished: number } | undefined;

    if (genStats && (genStats.unreviewed > 0 || genStats.approved_unpublished > 0)) {
      parts.push(`\n## Генерации: ${genStats.unreviewed || 0} непросмотренных, ${genStats.approved_unpublished || 0} approved (не опубликовано)`);
    }

    // Metrics summary: one line total views 7d
    const sevenDaysAgo = Math.floor(Date.now() / 1000) - 7 * 86400;
    const metricsSummary = db.prepare(
      `SELECT SUM(views) as total_views, COUNT(DISTINCT model_id) as model_count
       FROM analytics_snapshots WHERE created_at >= ?`
    ).get(sevenDaysAgo) as { total_views: number; model_count: number } | undefined;

    if (metricsSummary && metricsSummary.total_views > 0) {
      parts.push(`\n## Метрики: Views за 7д: ${metricsSummary.total_views.toLocaleString()} total (${metricsSummary.model_count} моделей)`);
    }

    // Alert: models that haven't posted in 2+ days
    if (models.length > 0) {
      const twoDaysAgo = Math.floor(Date.now() / 1000) - 2 * 86400;
      const recentPosters = db.prepare(
        `SELECT DISTINCT model_id FROM generations WHERE model_id IS NOT NULL AND created_at >= ?`
      ).all(twoDaysAgo) as Array<{ model_id: string }>;
      const recentPosterIds = new Set(recentPosters.map(r => r.model_id));
      const silent = models.filter(m => !recentPosterIds.has(m.id));
      if (silent.length > 0) {
        parts.push(`\n## ⚠️ Не постили >2 дней: ${silent.map(m => m.name).join(", ")}`);
      }
    }

    return parts.length > 0 ? parts.join("\n") : "";
  } catch (e) {
    console.error("Failed to build brief context:", e);
    return "";
  }
}

// --- Tool executor: each tool returns plain text for Claude ---
function executeTool(name: string, input: Record<string, unknown>): string {
  const db = getDb();

  switch (name) {
    case "get_model_details": {
      const modelId = String(input.model_id || "");
      const m = db.prepare(
        "SELECT id, name, style, platforms, strategy, notes, appearance, best_formats, avoid, location, timezone, photos, photo_descriptions, distinguishing_features, ethnicity_look, clothing_style, photo_quality_notes, primary_angle, secondary_angles, angle_backstory, angle_props FROM models WHERE id = ?"
      ).get(modelId) as Record<string, string> | undefined;
      if (!m) return `Модель с id ${modelId} не найдена.`;

      const lines = [`# ${m.name} [id: ${m.id}]`];
      lines.push(`Стиль: ${m.style || "—"}`);
      lines.push(`Платформы: ${m.platforms || "—"}`);
      lines.push(`Локация: ${m.location || "—"}`);
      if (m.timezone) {
        try {
          const modelTime = new Date().toLocaleString("ru-RU", { timeZone: m.timezone, hour: "2-digit", minute: "2-digit", hour12: false });
          const mskTime = new Date().toLocaleString("ru-RU", { timeZone: "Europe/Moscow", hour: "2-digit", minute: "2-digit", hour12: false });
          lines.push(`Timezone: ${m.timezone} (сейчас ${modelTime} / МСК ${mskTime})`);
        } catch {
          lines.push(`Timezone: ${m.timezone}`);
        }
      }
      lines.push(`Внешность: ${m.appearance || "НЕ ЗАДАНА"}`);
      if (m.ethnicity_look) lines.push(`Этнический тип: ${m.ethnicity_look}`);
      if (m.distinguishing_features) lines.push(`Отличительные черты: ${m.distinguishing_features}`);
      if (m.clothing_style) lines.push(`Стиль одежды: ${m.clothing_style}`);
      lines.push(`Лучшие форматы: ${m.best_formats || "—"}`);
      lines.push(`Чего избегать: ${m.avoid || "—"}`);
      lines.push(`Стратегия: ${m.strategy || "—"}`);
      lines.push(`Заметки: ${m.notes || "—"}`);
      if (m.primary_angle) lines.push(`🎭 PRIMARY ANGLE: ${m.primary_angle}`);
      try {
        const sec = JSON.parse(m.secondary_angles || "[]");
        if (sec.length > 0) lines.push(`Доп. angles: ${sec.join(", ")}`);
      } catch { /* ignore */ }
      if (m.angle_backstory) lines.push(`Backstory: ${m.angle_backstory}`);
      try {
        const props = JSON.parse(m.angle_props || "[]");
        if (props.length > 0) lines.push(`Props: ${props.join(", ")}`);
      } catch { /* ignore */ }
      // Photos with descriptions
      try {
        const urls: string[] = JSON.parse(m.photos || "[]");
        const descs: Record<string, string> = JSON.parse(m.photo_descriptions || "{}");
        if (urls.length > 0) {
          lines.push(`Фото: ${urls.length} шт.`);
          for (const [url, desc] of Object.entries(descs)) {
            lines.push(`  • ${desc} [url: ${url}]`);
          }
        }
      } catch { /* ignore */ }
      return lines.join("\n");
    }

    case "get_model_metrics": {
      const modelId = String(input.model_id || "");
      const days = Number(input.days) || 7;
      const since = Math.floor(Date.now() / 1000) - days * 86400;

      const rows = db.prepare(
        `SELECT platform, snapshot_date, views, likes, comments, shares, engagement_rate
         FROM analytics_snapshots
         WHERE model_id = ? AND created_at >= ?
         ORDER BY created_at DESC`
      ).all(modelId, since) as Array<{ platform: string; snapshot_date: string; views: number; likes: number; comments: number; shares: number; engagement_rate: number }>;

      if (rows.length === 0) return `Нет метрик для модели ${modelId} за последние ${days} дней.`;

      const totalViews = rows.reduce((s, r) => s + (r.views || 0), 0);
      const totalLikes = rows.reduce((s, r) => s + (r.likes || 0), 0);
      const totalComments = rows.reduce((s, r) => s + (r.comments || 0), 0);
      const totalShares = rows.reduce((s, r) => s + (r.shares || 0), 0);
      const avgEr = rows.reduce((s, r) => s + (r.engagement_rate || 0), 0) / rows.length;

      const lines = [`Метрики модели ${modelId} за ${days} дней (${rows.length} записей):`];
      lines.push(`Views: ${totalViews.toLocaleString()} | Likes: ${totalLikes} | Comments: ${totalComments} | Shares: ${totalShares}`);
      lines.push(`Avg ER: ${avgEr.toFixed(2)}%`);
      lines.push("");
      lines.push("Разбивка по постам:");
      for (const r of rows.slice(0, 20)) {
        lines.push(`  ${r.snapshot_date} ${r.platform}: views=${r.views} likes=${r.likes} comments=${r.comments} shares=${r.shares} ER=${r.engagement_rate}%`);
      }
      return lines.join("\n");
    }

    case "get_trends": {
      const trends = db.prepare(
        "SELECT title, type, view_count, video_count, rank, trend_direction FROM trends ORDER BY rank ASC, created_at DESC LIMIT 15"
      ).all() as Array<{ title: string; type: string; view_count: number; video_count: number; rank: number; trend_direction: string }>;

      if (trends.length === 0) return "Нет данных по трендам.";

      const lines = ["Тренды TikTok:"];
      for (const t of trends) {
        lines.push(`#${t.rank} ${t.title} (${t.type}, ${t.trend_direction}): ${t.view_count.toLocaleString()} views, ${t.video_count.toLocaleString()} видео`);
      }
      return lines.join("\n");
    }

    case "get_goals": {
      const goals = db.prepare(
        `SELECT g.title, g.description, g.target_value, g.current_value, g.metric, g.deadline, g.status, g.model_id, m.name as model_name
         FROM strategy_goals g
         LEFT JOIN models m ON g.model_id = m.id
         WHERE g.status = 'active'
         ORDER BY g.created_at DESC LIMIT 20`
      ).all() as Array<{ title: string; description: string; target_value: number; current_value: number; metric: string; deadline: string; status: string; model_id: string; model_name: string }>;

      if (goals.length === 0) return "Нет активных целей.";

      const lines = [`Активные цели (${goals.length}):`];
      for (const g of goals) {
        const pct = g.target_value > 0 ? Math.round((g.current_value / g.target_value) * 100) : 0;
        const behind = pct < 50 ? " ⚠️ ОТСТАЁТ" : "";
        lines.push(`[${g.model_name || "—"}] ${g.title}: ${g.current_value}/${g.target_value} ${g.metric} (${pct}%${behind}) дедлайн: ${g.deadline || "—"}`);
      }
      return lines.join("\n");
    }

    case "get_generations": {
      const conditions: string[] = [];
      const params: unknown[] = [];

      if (input.model_id) { conditions.push("g.model_id = ?"); params.push(String(input.model_id)); }
      if (input.status) { conditions.push("g.status = ?"); params.push(String(input.status)); }
      const limit = Math.min(Number(input.limit) || 20, 50);

      const where = conditions.length > 0 ? "WHERE " + conditions.join(" AND ") : "";
      const rows = db.prepare(
        `SELECT g.id, g.prompt, g.engine, g.status, g.created_at, g.video_url, m.name as model_name
         FROM generations g
         LEFT JOIN models m ON g.model_id = m.id
         ${where}
         ORDER BY g.created_at DESC LIMIT ?`
      ).all(...params, limit) as Array<{ id: string; prompt: string; engine: string; status: string; created_at: number; video_url: string; model_name: string }>;

      if (rows.length === 0) return "Нет генераций по заданным фильтрам.";

      const lines = [`Генерации (${rows.length}):`];
      for (const g of rows) {
        const date = new Date(g.created_at * 1000).toLocaleDateString("ru-RU");
        lines.push(`[${g.model_name || "—"}] ${g.engine} | ${g.status} | ${date} | "${g.prompt.slice(0, 80)}"`);
      }
      return lines.join("\n");
    }

    case "get_model_photos": {
      const modelId = String(input.model_id || "");
      const m = db.prepare("SELECT name, photos, photo_descriptions FROM models WHERE id = ?").get(modelId) as { name: string; photos: string; photo_descriptions: string } | undefined;
      if (!m) return `Модель с id ${modelId} не найдена.`;

      let urls: string[] = [];
      let descs: Record<string, string> = {};
      try { urls = JSON.parse(m.photos || "[]"); } catch { /* ignore */ }
      try { descs = JSON.parse(m.photo_descriptions || "{}"); } catch { /* ignore */ }

      if (urls.length === 0) return `У модели ${m.name} нет фото.`;

      const lines = [`Фото модели ${m.name} (${urls.length} шт.):`];
      for (const url of urls) {
        const desc = descs[url];
        if (desc) {
          lines.push(`• ${desc} [url: ${url}]`);
        } else {
          lines.push(`• (без описания) [url: ${url}]`);
        }
      }
      return lines.join("\n");
    }

    default:
      return `Неизвестный инструмент: ${name}`;
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as ChatRequest;

    const message = typeof body.message === "string" ? body.message.trim() : "";
    if (!message) {
      return NextResponse.json({ error: "Message is required." }, { status: 400 });
    }

    const history: AgentMessage[] = Array.isArray(body.history)
      ? body.history
          .filter((m) => m && typeof m.content === "string" && m.content.trim())
          .slice(-10)
          .map((m) => ({
            role: m.role === "assistant" ? "assistant" : "user",
            content: m.content.trim(),
          }))
      : [];

    const messages: AgentMessage[] = [
      ...history,
      { role: "user", content: message },
    ];

    const briefContext = buildBriefContext();
    const toolExecutor = (toolName: string, toolInput: Record<string, unknown>) =>
      executeTool(toolName, toolInput);
    const reply = await callAgent("producer", messages, briefContext || undefined, toolExecutor);

    return NextResponse.json({ reply });
  } catch (error) {
    console.error("Agent chat error:", error);
    const errMsg = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      { error: "Failed to process agent request.", details: errMsg, reply: "Произошла ошибка при обращении к агенту: " + errMsg },
      { status: 500 },
    );
  }
}
