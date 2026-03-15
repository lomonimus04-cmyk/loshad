"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import {
  TrendingUp,
  TrendingDown,
  BarChart3,
  Eye,
  Heart,
  MessageCircle,
  Share2,
  Upload,
  Image,
  Loader2,
  Sparkles,
  CheckCircle2,
  GitCompareArrows,
  User,
  ChevronDown,
  Link2,
} from "lucide-react";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";

type TimeRange = "7d" | "30d" | "90d";
type Platform = "tiktok" | "instagram" | "all";

type ModelItem = {
  id: string;
  name: string;
};

type Screenshot = {
  id: string;
  model_id: string | null;
  post_id: string | null;
  platform: string;
  filename: string;
  original_name: string;
  parsed_data: string;
  status: string;
  created_at: number;
  model_name: string | null;
  post_caption: string | null;
  post_url: string | null;
  post_platform: string | null;
  post_published_at: string | null;
};

type DailyMetric = {
  date: string;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  followers: number;
  engagement_rate: number;
};

type PostPerf = {
  id: string;
  title: string;
  platform: string;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  date: string;
};

type MetricsData = {
  totals: {
    views: number;
    likes: number;
    comments: number;
    shares: number;
    followers: number;
    engagement_rate: number;
    snapshot_count: number;
  };
  changes: {
    views: number;
    likes: number;
    comments: number;
    shares: number;
  };
  daily: DailyMetric[];
  posts: PostPerf[];
};

const DAYS_MAP: Record<TimeRange, number> = { "7d": 7, "30d": 30, "90d": 90 };

export function AnalyticsPage() {
  const [timeRange, setTimeRange] = useState<TimeRange>("30d");
  const [platform, setPlatform] = useState<Platform>("all");
  const [screenshots, setScreenshots] = useState<Screenshot[]>([]);
  const [metrics, setMetrics] = useState<MetricsData | null>(null);
  const [uploading, setUploading] = useState(false);
  const [parsing, setParsing] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [uploadPlatform, setUploadPlatform] = useState<"tiktok" | "instagram">("tiktok");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Models
  const [models, setModels] = useState<ModelItem[]>([]);
  const [uploadModelId, setUploadModelId] = useState<string>("");
  const [filterModelId, setFilterModelId] = useState<string>("");

  // Posts for linking screenshots
  const [posts, setPosts] = useState<Array<{ id: string; platform: string; caption: string; published_at: string; model_id: string }>>([]);
  const [uploadPostId, setUploadPostId] = useState<string>("");

  // Comparison mode
  const [compareMode, setCompareMode] = useState(false);
  const [compareModelA, setCompareModelA] = useState<string>("");
  const [compareModelB, setCompareModelB] = useState<string>("");
  const [metricsA, setMetricsA] = useState<MetricsData | null>(null);
  const [metricsB, setMetricsB] = useState<MetricsData | null>(null);

  const loadModels = useCallback(async () => {
    try {
      const [res, postsRes] = await Promise.all([fetch("/api/models"), fetch("/api/posts?limit=100")]);
      const data = (await res.json()) as ModelItem[];
      setModels(data);
      if (data.length > 0 && !uploadModelId) {
        setUploadModelId(data[0].id);
      }
      const postsData = await postsRes.json();
      setPosts(postsData.rows || []);
    } catch {
      /* ignore */
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadScreenshots = useCallback(async () => {
    try {
      const res = await fetch("/api/analytics/screenshots");
      const data = (await res.json()) as Screenshot[];
      setScreenshots(data);
    } catch {
      /* ignore */
    }
  }, []);

  const loadMetrics = useCallback(async () => {
    try {
      const days = DAYS_MAP[timeRange];
      const modelParam = filterModelId ? `&model_id=${filterModelId}` : "";
      const res = await fetch(
        `/api/analytics/metrics?platform=${platform}&days=${days}${modelParam}`,
      );
      const data = (await res.json()) as MetricsData;
      setMetrics(data);
    } catch {
      /* ignore */
    }
  }, [timeRange, platform, filterModelId]);

  const loadCompareMetrics = useCallback(async () => {
    if (!compareMode || !compareModelA || !compareModelB) {
      setMetricsA(null);
      setMetricsB(null);
      return;
    }
    const days = DAYS_MAP[timeRange];
    const base = `/api/analytics/metrics?platform=${platform}&days=${days}`;
    try {
      const [resA, resB] = await Promise.all([
        fetch(`${base}&model_id=${compareModelA}`),
        fetch(`${base}&model_id=${compareModelB}`),
      ]);
      setMetricsA((await resA.json()) as MetricsData);
      setMetricsB((await resB.json()) as MetricsData);
    } catch {
      /* ignore */
    }
  }, [compareMode, compareModelA, compareModelB, timeRange, platform]);

  useEffect(() => {
    loadScreenshots();
    loadModels();
  }, [loadScreenshots, loadModels]);

  useEffect(() => {
    loadMetrics();
  }, [loadMetrics]);

  useEffect(() => {
    loadCompareMetrics();
  }, [loadCompareMetrics]);

  const uploadFile = async (file: File) => {
    if (uploading || !uploadModelId) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("platform", uploadPlatform);
      formData.append("model_id", uploadModelId);
      if (uploadPostId) formData.append("post_id", uploadPostId);
      const res = await fetch("/api/analytics/screenshots", {
        method: "POST",
        body: formData,
      });
      if (res.ok) await loadScreenshots();
    } catch {
      /* ignore */
    }
    setUploading(false);
  };

  const parseScreenshot = async (screenshotId: string) => {
    if (parsing) return;
    setParsing(screenshotId);
    try {
      const res = await fetch("/api/analytics/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ screenshot_id: screenshotId }),
      });
      if (res.ok) {
        await loadScreenshots();
        await loadMetrics();
      }
    } catch {
      /* ignore */
    }
    setParsing(null);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) uploadFile(file);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) uploadFile(file);
    e.target.value = "";
  };

  const formatNum = (n: number) => {
    if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M";
    if (n >= 1_000) return (n / 1_000).toFixed(1) + "K";
    return String(n);
  };

  const formatDateShort = (date: string) => {
    const d = new Date(date + "T00:00:00");
    return d.toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
  };

  const hasData = metrics && metrics.totals.snapshot_count > 0;

  const metricCards = hasData
    ? [
        {
          label: "Просмотры",
          value: formatNum(metrics.totals.views),
          change: metrics.changes.views,
          icon: <Eye size={18} />,
        },
        {
          label: "Подписчиков",
          value: formatNum(metrics.totals.followers),
          change: 0,
          icon: <BarChart3 size={18} />,
        },
        {
          label: "Лайков",
          value: formatNum(metrics.totals.likes),
          change: metrics.changes.likes,
          icon: <Heart size={18} />,
        },
        {
          label: "Комментариев",
          value: formatNum(metrics.totals.comments),
          change: metrics.changes.comments,
          icon: <MessageCircle size={18} />,
        },
        {
          label: "Репостов",
          value: formatNum(metrics.totals.shares),
          change: metrics.changes.shares,
          icon: <Share2 size={18} />,
        },
        {
          label: "Engagement Rate",
          value: metrics.totals.engagement_rate + "%",
          change: 0,
          icon: <TrendingUp size={18} />,
        },
      ]
    : null;

  const chartData = metrics?.daily.map((d) => ({
    ...d,
    date: formatDateShort(d.date),
  })) || [];

  const tooltipStyle = {
    contentStyle: {
      background: "var(--bg-card)",
      border: "1px solid var(--border)",
      borderRadius: "8px",
      color: "var(--text)",
      fontSize: "12px",
    },
    labelStyle: { color: "var(--text-secondary)" },
  };

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-[var(--text)]">
            Аналитика
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Загрузите скриншот аналитики → парсинг через Claude Vision → реальные графики
          </p>
        </div>
        <div className="flex gap-2">
          {(["7d", "30d", "90d"] as const).map((range) => (
            <button
              key={range}
              onClick={() => setTimeRange(range)}
              className={`btn btn-sm ${timeRange === range ? "btn-primary" : "btn-ghost"}`}
            >
              {range === "7d" ? "7 дней" : range === "30d" ? "30 дней" : "90 дней"}
            </button>
          ))}
        </div>
      </div>

      {/* Platform filter */}
      <div className="mb-6 flex flex-wrap items-center gap-4">
        <div className="flex gap-2">
          {(["all", "tiktok", "instagram"] as const).map((p) => (
            <button
              key={p}
              onClick={() => setPlatform(p)}
              className={`btn btn-sm ${platform === p ? "btn-primary" : "btn-ghost"}`}
            >
              {p === "all"
                ? "Все платформы"
                : p === "tiktok"
                  ? "TikTok"
                  : "Instagram"}
            </button>
          ))}
        </div>

        {/* Model filter */}
        {models.length > 0 && !compareMode && (
          <div className="relative">
            <select
              value={filterModelId}
              onChange={(e) => setFilterModelId(e.target.value)}
              className="appearance-none rounded-lg border border-[var(--border)] bg-[var(--bg-input)] px-3 py-1.5 pr-8 text-sm text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
            >
              <option value="">Все модели</option>
              {models.map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
            <ChevronDown size={14} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          </div>
        )}

        {/* Compare toggle */}
        {models.length >= 2 && (
          <button
            onClick={() => {
              setCompareMode(!compareMode);
              if (!compareMode) setFilterModelId("");
            }}
            className={`btn btn-sm flex items-center gap-1.5 ${compareMode ? "btn-primary" : "btn-ghost"}`}
          >
            <GitCompareArrows size={14} />
            Сравнение
          </button>
        )}
      </div>

      {/* Compare selectors */}
      {compareMode && models.length >= 2 && (
        <div className="mb-6 flex flex-wrap items-center gap-3">
          <div className="relative">
            <select
              value={compareModelA}
              onChange={(e) => setCompareModelA(e.target.value)}
              className="appearance-none rounded-lg border border-[var(--accent)] bg-[var(--bg-input)] px-3 py-1.5 pr-8 text-sm text-[var(--text)] focus:outline-none"
            >
              <option value="">Модель A</option>
              {models.filter((m) => m.id !== compareModelB).map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
            <ChevronDown size={14} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          </div>
          <span className="text-sm font-medium text-[var(--text-muted)]">vs</span>
          <div className="relative">
            <select
              value={compareModelB}
              onChange={(e) => setCompareModelB(e.target.value)}
              className="appearance-none rounded-lg border border-[var(--accent)] bg-[var(--bg-input)] px-3 py-1.5 pr-8 text-sm text-[var(--text)] focus:outline-none"
            >
              <option value="">Модель B</option>
              {models.filter((m) => m.id !== compareModelA).map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
            <ChevronDown size={14} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          </div>
        </div>
      )}

      {/* Comparison view */}
      {compareMode && metricsA && metricsB && compareModelA && compareModelB ? (
        <CompareView
          nameA={models.find((m) => m.id === compareModelA)?.name || "A"}
          nameB={models.find((m) => m.id === compareModelB)?.name || "B"}
          metricsA={metricsA}
          metricsB={metricsB}
          formatNum={formatNum}
          formatDateShort={formatDateShort}
          tooltipStyle={tooltipStyle}
        />
      ) : (
      <>
      {/* Metrics grid */}
      {metricCards ? (
        <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {metricCards.map((metric) => (
            <div key={metric.label} className="stat-card">
              <div className="flex items-center justify-between">
                <span className="text-[var(--text-muted)]">{metric.icon}</span>
                {metric.change !== 0 && (
                  <span
                    className={`flex items-center gap-1 text-sm font-medium ${
                      metric.change >= 0 ? "metric-up" : "metric-down"
                    }`}
                  >
                    {metric.change >= 0 ? (
                      <TrendingUp size={14} />
                    ) : (
                      <TrendingDown size={14} />
                    )}
                    {Math.abs(metric.change)}%
                  </span>
                )}
              </div>
              <p className="mt-3 text-2xl font-semibold text-[var(--text)]">
                {metric.value}
              </p>
              <p className="mt-1 text-sm text-[var(--text-muted)]">
                {metric.label}
              </p>
            </div>
          ))}
        </div>
      ) : (
        <div className="mb-8 rounded-xl border border-dashed border-[var(--border)] p-8 text-center">
          <BarChart3
            size={32}
            className="mx-auto mb-3 text-[var(--text-muted)]"
          />
          <p className="text-[var(--text-secondary)]">
            Нет данных. Загрузите скриншот аналитики и нажмите «Распарсить» для
            получения реальных метрик.
          </p>
        </div>
      )}

      {/* Charts */}
      {chartData.length > 0 && (
        <div className="mb-8 grid gap-6 lg:grid-cols-2">
          {/* Views & Likes chart */}
          <div className="card">
            <h3 className="mb-4 text-lg font-medium text-[var(--text)]">
              Просмотры и лайки
            </h3>
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="gradViews" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#818cf8" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#818cf8" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="gradLikes" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f472b6" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#f472b6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="var(--border)"
                  opacity={0.5}
                />
                <XAxis
                  dataKey="date"
                  tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={formatNum}
                />
                <Tooltip {...tooltipStyle} />
                <Legend
                  wrapperStyle={{ fontSize: "12px", color: "var(--text-muted)" }}
                />
                <Area
                  type="monotone"
                  dataKey="views"
                  name="Просмотры"
                  stroke="#818cf8"
                  fill="url(#gradViews)"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="likes"
                  name="Лайки"
                  stroke="#f472b6"
                  fill="url(#gradLikes)"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {/* Engagement chart */}
          <div className="card">
            <h3 className="mb-4 text-lg font-medium text-[var(--text)]">
              Вовлечённость
            </h3>
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={chartData}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="var(--border)"
                  opacity={0.5}
                />
                <XAxis
                  dataKey="date"
                  tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={formatNum}
                />
                <Tooltip {...tooltipStyle} />
                <Legend
                  wrapperStyle={{ fontSize: "12px", color: "var(--text-muted)" }}
                />
                <Bar
                  dataKey="comments"
                  name="Комментарии"
                  fill="#34d399"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="shares"
                  name="Репосты"
                  fill="#fbbf24"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Content performance table */}
      {metrics && metrics.posts.length > 0 && (
        <div className="mb-6 card">
          <h3 className="mb-4 text-lg font-medium text-[var(--text)]">
            Перформанс контента
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border)]">
                  <th className="pb-3 text-left text-xs uppercase tracking-[0.1em] text-[var(--text-muted)]">
                    Контент
                  </th>
                  <th className="pb-3 text-left text-xs uppercase tracking-[0.1em] text-[var(--text-muted)]">
                    Платформа
                  </th>
                  <th className="pb-3 text-right text-xs uppercase tracking-[0.1em] text-[var(--text-muted)]">
                    Просмотры
                  </th>
                  <th className="pb-3 text-right text-xs uppercase tracking-[0.1em] text-[var(--text-muted)]">
                    Лайки
                  </th>
                  <th className="pb-3 text-right text-xs uppercase tracking-[0.1em] text-[var(--text-muted)]">
                    Комменты
                  </th>
                  <th className="pb-3 text-right text-xs uppercase tracking-[0.1em] text-[var(--text-muted)]">
                    ER
                  </th>
                  <th className="pb-3 text-right text-xs uppercase tracking-[0.1em] text-[var(--text-muted)]">
                    Дата
                  </th>
                </tr>
              </thead>
              <tbody>
                {metrics.posts.map((item) => {
                  const er =
                    item.views > 0
                      ? (
                          ((item.likes + item.comments) / item.views) *
                          100
                        ).toFixed(1)
                      : "0";
                  return (
                    <tr
                      key={item.id}
                      className="border-b border-[var(--border)] last:border-0"
                    >
                      <td className="py-3 text-[var(--text)]">
                        {item.title || "—"}
                      </td>
                      <td className="py-3">
                        <span
                          className={`badge ${item.platform === "tiktok" ? "badge-info" : "badge-success"}`}
                        >
                          {item.platform === "tiktok" ? "TikTok" : "Instagram"}
                        </span>
                      </td>
                      <td className="py-3 text-right text-[var(--text)]">
                        {formatNum(item.views)}
                      </td>
                      <td className="py-3 text-right text-[var(--text)]">
                        {formatNum(item.likes)}
                      </td>
                      <td className="py-3 text-right text-[var(--text)]">
                        {formatNum(item.comments)}
                      </td>
                      <td className="py-3 text-right text-[var(--success)]">
                        {er}%
                      </td>
                      <td className="py-3 text-right text-[var(--text-muted)]">
                        {item.date ? formatDateShort(item.date) : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
      </>
      )}

      {/* Upload section */}
      <div className="card">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-medium text-[var(--text)]">
              Загрузить скриншот аналитики
            </h3>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Скриншот TikTok/Instagram → парсинг через Claude Vision → автоматические метрики и графики
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setUploadPlatform("tiktok")}
              className={`btn btn-sm ${uploadPlatform === "tiktok" ? "btn-primary" : "btn-ghost"}`}
            >
              TikTok
            </button>
            <button
              onClick={() => setUploadPlatform("instagram")}
              className={`btn btn-sm ${uploadPlatform === "instagram" ? "btn-primary" : "btn-ghost"}`}
            >
              Instagram
            </button>
            <div className="relative">
              <select
                value={uploadModelId}
                onChange={(e) => setUploadModelId(e.target.value)}
                className="appearance-none rounded-lg border border-[var(--border)] bg-[var(--bg-input)] px-3 py-1.5 pr-8 text-sm text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
              >
                {models.length === 0 && <option value="">Нет моделей</option>}
                {models.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
              <User size={14} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
            </div>
            {posts.filter((p) => !uploadModelId || p.model_id === uploadModelId).length > 0 && (
              <select
                value={uploadPostId}
                onChange={(e) => setUploadPostId(e.target.value)}
                className="appearance-none rounded-lg border border-[var(--border)] bg-[var(--bg-input)] px-3 py-1.5 text-sm text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
              >
                <option value="">Без привязки к посту</option>
                {posts
                  .filter((p) => !uploadModelId || p.model_id === uploadModelId)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.platform} · {p.published_at} · {(p.caption || "").slice(0, 30)}
                    </option>
                  ))}
              </select>
            )}
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={handleFileSelect}
          className="hidden"
        />

        <div
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          className={`flex h-32 cursor-pointer items-center justify-center rounded-xl border-2 border-dashed transition-colors ${
            dragOver
              ? "border-[var(--accent)] bg-[var(--accent-soft)]"
              : "border-[var(--border)] bg-[var(--bg-input)] hover:border-[var(--accent)]"
          }`}
        >
          {uploading ? (
            <div className="flex items-center gap-2 text-[var(--accent)]">
              <Loader2 size={20} className="animate-spin" />
              <span className="text-sm">Загрузка...</span>
            </div>
          ) : !uploadModelId ? (
            <div className="flex items-center gap-2 text-[var(--text-muted)]">
              <User size={20} />
              <span className="text-sm">Сначала создайте модель в разделе «Модели»</span>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-[var(--text-muted)]">
              <Upload size={20} />
              <span className="text-sm">
                Перетащите скриншот сюда или нажмите для загрузки
              </span>
            </div>
          )}
        </div>

        <p className="mt-2 text-xs text-[var(--text-muted)]">
          PNG, JPEG, WEBP · до 10 MB · Без CLAUDE_API_KEY парсинг работает в mock-режиме
        </p>
      </div>

      {/* Uploaded screenshots */}
      {screenshots.length > 0 && (
        <div className="mt-6 card">
          <h3 className="mb-4 text-lg font-medium text-[var(--text)]">
            <Image size={18} className="mr-2 inline" />
            Загруженные скриншоты ({screenshots.length})
          </h3>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {screenshots.map((s) => {
              const isParsed = s.status === "parsed";
              const isParsingThis = parsing === s.id;
              let parsedInfo: { metrics?: Record<string, number | null>; confidence?: string } | null = null;

              if (isParsed && s.parsed_data) {
                try {
                  parsedInfo = JSON.parse(s.parsed_data);
                } catch {
                  /* ignore */
                }
              }

              return (
                <div
                  key={s.id}
                  className="group relative overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-input)]"
                >
                  <img
                    src={`/api/analytics/screenshots/${s.filename}`}
                    alt={s.original_name}
                    className="h-48 w-full object-cover"
                  />
                  <div className="p-3">
                    <p className="truncate text-sm text-[var(--text)]">
                      {s.original_name}
                    </p>
                    <div className="mt-1 flex items-center justify-between">
                      <span
                        className={`badge ${s.platform === "tiktok" ? "badge-info" : "badge-success"}`}
                      >
                        {s.platform === "tiktok" ? "TikTok" : "Instagram"}
                      </span>
                      <span
                        className={`badge ${isParsed ? "badge-success" : "badge-warning"}`}
                      >
                        {isParsed ? "Распарсено" : "Не распарсено"}
                      </span>
                    </div>

                    {/* Model & Post linkage */}
                    {(s.model_name || s.post_id) && (
                      <div className="mt-1.5 space-y-1">
                        {s.model_name && (
                          <div className="flex items-center gap-1 text-xs text-[var(--text-muted)]">
                            <User size={10} /> {s.model_name}
                          </div>
                        )}
                        {s.post_id && (
                          <div className="flex items-center gap-1 text-xs text-[var(--accent)]">
                            <Link2 size={10} />
                            <span className="truncate">
                              {s.post_platform === "tiktok" ? "TikTok" : "IG"} · {s.post_published_at || "—"} · {(s.post_caption || "").slice(0, 25) || "Пост"}
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Parsed metrics preview */}
                    {isParsed && parsedInfo?.metrics && (
                      <div className="mt-2 grid grid-cols-2 gap-1 text-xs">
                        {parsedInfo.metrics.views != null && (
                          <div className="flex items-center gap-1 text-[var(--text-secondary)]">
                            <Eye size={10} /> {formatNum(parsedInfo.metrics.views)}
                          </div>
                        )}
                        {parsedInfo.metrics.likes != null && (
                          <div className="flex items-center gap-1 text-[var(--text-secondary)]">
                            <Heart size={10} /> {formatNum(parsedInfo.metrics.likes)}
                          </div>
                        )}
                        {parsedInfo.metrics.comments != null && (
                          <div className="flex items-center gap-1 text-[var(--text-secondary)]">
                            <MessageCircle size={10} /> {formatNum(parsedInfo.metrics.comments)}
                          </div>
                        )}
                        {parsedInfo.metrics.shares != null && (
                          <div className="flex items-center gap-1 text-[var(--text-secondary)]">
                            <Share2 size={10} /> {formatNum(parsedInfo.metrics.shares)}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Parse button */}
                    {!isParsed && (
                      <button
                        onClick={() => parseScreenshot(s.id)}
                        disabled={!!parsing}
                        className="btn btn-sm btn-primary mt-2 w-full"
                      >
                        {isParsingThis ? (
                          <>
                            <Loader2
                              size={14}
                              className="mr-1 inline animate-spin"
                            />
                            Парсинг...
                          </>
                        ) : (
                          <>
                            <Sparkles size={14} className="mr-1 inline" />
                            Распарсить через Vision
                          </>
                        )}
                      </button>
                    )}
                    {isParsed && (
                      <div className="mt-2 flex items-center gap-1 text-xs text-[var(--success)]">
                        <CheckCircle2 size={12} />
                        Данные сохранены в аналитику
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/* ─── Comparison view ─── */

type CompareViewProps = {
  nameA: string;
  nameB: string;
  metricsA: MetricsData;
  metricsB: MetricsData;
  formatNum: (n: number) => string;
  formatDateShort: (d: string) => string;
  tooltipStyle: {
    contentStyle: Record<string, string>;
    labelStyle: Record<string, string>;
  };
};

function CompareView({
  nameA,
  nameB,
  metricsA,
  metricsB,
  formatNum,
  formatDateShort,
  tooltipStyle,
}: CompareViewProps) {
  const rows: { label: string; keyA: number; keyB: number; icon: React.ReactNode }[] = [
    { label: "Просмотры", keyA: metricsA.totals.views, keyB: metricsB.totals.views, icon: <Eye size={16} /> },
    { label: "Подписчики", keyA: metricsA.totals.followers, keyB: metricsB.totals.followers, icon: <BarChart3 size={16} /> },
    { label: "Лайки", keyA: metricsA.totals.likes, keyB: metricsB.totals.likes, icon: <Heart size={16} /> },
    { label: "Комментарии", keyA: metricsA.totals.comments, keyB: metricsB.totals.comments, icon: <MessageCircle size={16} /> },
    { label: "Репосты", keyA: metricsA.totals.shares, keyB: metricsB.totals.shares, icon: <Share2 size={16} /> },
    { label: "Engagement Rate", keyA: metricsA.totals.engagement_rate, keyB: metricsB.totals.engagement_rate, icon: <TrendingUp size={16} /> },
  ];

  const hasAnyData = metricsA.totals.snapshot_count > 0 || metricsB.totals.snapshot_count > 0;

  if (!hasAnyData) {
    return (
      <div className="mb-8 rounded-xl border border-dashed border-[var(--border)] p-8 text-center">
        <GitCompareArrows size={32} className="mx-auto mb-3 text-[var(--text-muted)]" />
        <p className="text-[var(--text-secondary)]">
          Нет данных для сравнения. Загрузите скриншоты аналитики для выбранных моделей.
        </p>
      </div>
    );
  }

  // Merge daily data for overlay chart
  const allDates = new Set<string>();
  metricsA.daily.forEach((d) => allDates.add(d.date));
  metricsB.daily.forEach((d) => allDates.add(d.date));
  const sortedDates = Array.from(allDates).sort();

  const mapA = Object.fromEntries(metricsA.daily.map((d) => [d.date, d]));
  const mapB = Object.fromEntries(metricsB.daily.map((d) => [d.date, d]));

  const overlayData = sortedDates.map((date) => ({
    date: formatDateShort(date),
    viewsA: mapA[date]?.views || 0,
    viewsB: mapB[date]?.views || 0,
    likesA: mapA[date]?.likes || 0,
    likesB: mapB[date]?.likes || 0,
  }));

  return (
    <>
      {/* Comparison table */}
      <div className="mb-8 card">
        <h3 className="mb-4 text-lg font-medium text-[var(--text)]">
          <GitCompareArrows size={18} className="mr-2 inline" />
          Сравнение: {nameA} vs {nameB}
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[var(--border)]">
                <th className="pb-3 text-left text-xs uppercase tracking-[0.1em] text-[var(--text-muted)]">Метрика</th>
                <th className="pb-3 text-right text-xs uppercase tracking-[0.1em] text-[var(--accent)]">{nameA}</th>
                <th className="pb-3 text-right text-xs uppercase tracking-[0.1em] text-[#f472b6]">{nameB}</th>
                <th className="pb-3 text-right text-xs uppercase tracking-[0.1em] text-[var(--text-muted)]">Разница</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const diff = row.keyA - row.keyB;
                const isER = row.label === "Engagement Rate";
                const fmtA = isER ? row.keyA + "%" : formatNum(row.keyA);
                const fmtB = isER ? row.keyB + "%" : formatNum(row.keyB);
                const fmtDiff = isER
                  ? (diff >= 0 ? "+" : "") + diff.toFixed(1) + " п.п."
                  : (diff >= 0 ? "+" : "") + formatNum(diff);

                return (
                  <tr key={row.label} className="border-b border-[var(--border)] last:border-0">
                    <td className="py-3 text-[var(--text)]">
                      <span className="mr-2 inline-block text-[var(--text-muted)]">{row.icon}</span>
                      {row.label}
                    </td>
                    <td className="py-3 text-right font-medium text-[var(--text)]">{fmtA}</td>
                    <td className="py-3 text-right font-medium text-[var(--text)]">{fmtB}</td>
                    <td className={`py-3 text-right font-medium ${diff > 0 ? "text-[var(--success)]" : diff < 0 ? "text-[var(--error)]" : "text-[var(--text-muted)]"}`}>
                      {diff === 0 ? "—" : fmtDiff}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Overlay charts */}
      {overlayData.length > 0 && (
        <div className="mb-8 grid gap-6 lg:grid-cols-2">
          <div className="card">
            <h3 className="mb-4 text-lg font-medium text-[var(--text)]">Просмотры</h3>
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={overlayData}>
                <defs>
                  <linearGradient id="gradCmpA" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#818cf8" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#818cf8" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="gradCmpB" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f472b6" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#f472b6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" opacity={0.5} />
                <XAxis dataKey="date" tick={{ fill: "var(--text-muted)", fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "var(--text-muted)", fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={formatNum} />
                <Tooltip {...tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: "12px", color: "var(--text-muted)" }} />
                <Area type="monotone" dataKey="viewsA" name={nameA} stroke="#818cf8" fill="url(#gradCmpA)" strokeWidth={2} />
                <Area type="monotone" dataKey="viewsB" name={nameB} stroke="#f472b6" fill="url(#gradCmpB)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="card">
            <h3 className="mb-4 text-lg font-medium text-[var(--text)]">Лайки</h3>
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={overlayData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" opacity={0.5} />
                <XAxis dataKey="date" tick={{ fill: "var(--text-muted)", fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "var(--text-muted)", fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={formatNum} />
                <Tooltip {...tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: "12px", color: "var(--text-muted)" }} />
                <Bar dataKey="likesA" name={nameA} fill="#818cf8" radius={[4, 4, 0, 0]} />
                <Bar dataKey="likesB" name={nameB} fill="#f472b6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </>
  );
}
