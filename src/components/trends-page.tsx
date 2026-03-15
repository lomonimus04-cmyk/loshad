"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Flame,
  ExternalLink,
  Music,
  Hash,
  RefreshCw,
  TrendingUp,
  TrendingDown,
  Minus,
  Loader2,
  AlertTriangle,
  ArrowUp,
  ArrowDown,
  Sparkles,
  Globe,
  Calendar,
  Video,
} from "lucide-react";
import type { StudioPreFill } from "@/components/studio-page";

/* ---------- constants -------------------------------------------- */

const COUNTRIES: { code: string; label: string }[] = [
  { code: "", label: "🌍 Все страны" },
  { code: "US", label: "🇺🇸 США" },
  { code: "GB", label: "🇬🇧 Великобритания" },
  { code: "DE", label: "🇩🇪 Германия" },
  { code: "FR", label: "🇫🇷 Франция" },
  { code: "BR", label: "🇧🇷 Бразилия" },
  { code: "JP", label: "🇯🇵 Япония" },
  { code: "KR", label: "🇰🇷 Южная Корея" },
  { code: "ID", label: "🇮🇩 Индонезия" },
  { code: "TH", label: "🇹🇭 Таиланд" },
  { code: "VN", label: "🇻🇳 Вьетнам" },
  { code: "PH", label: "🇵🇭 Филиппины" },
  { code: "MY", label: "🇲🇾 Малайзия" },
  { code: "IN", label: "🇮🇳 Индия" },
  { code: "RU", label: "🇷🇺 Россия" },
  { code: "TR", label: "🇹🇷 Турция" },
  { code: "SA", label: "🇸🇦 Саудовская Аравия" },
  { code: "AE", label: "🇦🇪 ОАЭ" },
  { code: "MX", label: "🇲🇽 Мексика" },
  { code: "AR", label: "🇦🇷 Аргентина" },
  { code: "AU", label: "🇦🇺 Австралия" },
  { code: "CA", label: "🇨🇦 Канада" },
  { code: "IT", label: "🇮🇹 Италия" },
  { code: "ES", label: "🇪🇸 Испания" },
  { code: "PL", label: "🇵🇱 Польша" },
  { code: "NL", label: "🇳🇱 Нидерланды" },
  { code: "EG", label: "🇪🇬 Египет" },
  { code: "NG", label: "🇳🇬 Нигерия" },
  { code: "CO", label: "🇨🇴 Колумбия" },
  { code: "CL", label: "🇨🇱 Чили" },
];

const PERIODS: { value: number; label: string }[] = [
  { value: 7, label: "7 дней" },
  { value: 30, label: "30 дней" },
  { value: 120, label: "120 дней" },
];

/* ---------- types ------------------------------------------------ */

type TrendType = "hashtag" | "sound";

type Trend = {
  id: string;
  platform: string;
  type: TrendType;
  title: string;
  description: string;
  score: number;
  relevance: string;
  source_url: string;
  video_count: number;
  view_count: number;
  creator_count: number;
  trend_direction: string;
  raw_data: string;
  created_at: number;
};

function formatNumber(n: number): string {
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

/* ---------- mini sparkline --------------------------------------- */

function Sparkline({ data }: { data: { value: number }[] }) {
  if (!data || data.length < 2) return null;
  const max = Math.max(...data.map((d) => d.value));
  const min = Math.min(...data.map((d) => d.value));
  const range = max - min || 1;
  const w = 60;
  const h = 20;
  const points = data
    .map((d, i) => {
      const x = (i / (data.length - 1)) * w;
      const y = h - ((d.value - min) / range) * h;
      return `${x},${y}`;
    })
    .join(" ");

  const rising = data[data.length - 1].value > data[0].value;
  return (
    <svg width={w} height={h} className="inline-block">
      <polyline
        points={points}
        fill="none"
        stroke={rising ? "var(--success)" : "var(--danger)"}
        strokeWidth="1.5"
      />
    </svg>
  );
}

/* ---------- component -------------------------------------------- */

export function TrendsPage({ onCreateVideo }: { onCreateVideo?: (preFill: StudioPreFill) => void }) {
  const [trends, setTrends] = useState<Trend[]>([]);
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [typeFilter, setTypeFilter] = useState<"all" | TrendType>("all");
  const [fetchLock, setFetchLock] = useState(false);
  const [fetchResult, setFetchResult] = useState<{
    hashtags: number;
    sounds: number;
  } | null>(null);
  const [country, setCountry] = useState("");
  const [period, setPeriod] = useState(7);

  /* Load cached trends from DB */
  const loadTrends = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/trends");
      const data = await res.json();
      setTrends(data.trends ?? []);
    } catch {
      setTrends([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTrends();
  }, [loadTrends]);

  /* Fetch fresh trends */
  const fetchFresh = async () => {
    if (fetchLock) return;
    setFetchLock(true);
    setFetching(true);
    setErrors([]);
    setFetchResult(null);
    try {
      const res = await fetch("/api/trends", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ country, period }),
      });
      const data = await res.json();
      setTrends(data.trends ?? []);
      setErrors(data.errors ?? []);
      setFetchResult(data.fetched ?? null);
    } catch (e) {
      setErrors([
        `Ошибка сети: ${e instanceof Error ? e.message : String(e)}`,
      ]);
    } finally {
      setFetching(false);
      setFetchLock(false);
    }
  };

  const filtered = trends.filter((t) => {
    if (typeFilter !== "all" && t.type !== typeFilter) return false;
    return true;
  });

  const hashtagCount = trends.filter((t) => t.type === "hashtag").length;
  const soundCount = trends.filter((t) => t.type === "sound").length;

  /* Parse raw_data for sparkline */
  const getSparkline = (t: Trend): { value: number }[] => {
    try {
      const raw = JSON.parse(t.raw_data);
      return raw.trend ?? [];
    } catch {
      return [];
    }
  };

  /* Parse rank change from raw_data */
  const getRankChange = (
    t: Trend,
  ): { text: string; icon: React.ReactNode } => {
    try {
      const raw = JSON.parse(t.raw_data);
      const type = raw.rankDiffType ?? raw.rank_diff_type;
      const diff = raw.rankDiff ?? raw.rank_diff;
      if (type === 4)
        return {
          text: "Новый",
          icon: (
            <Sparkles size={12} className="text-[var(--accent)]" />
          ),
        };
      if (type === 1 && diff > 0)
        return {
          text: `+${diff}`,
          icon: (
            <ArrowUp size={12} className="text-[var(--success)]" />
          ),
        };
      if (type === 2 && diff)
        return {
          text: `-${Math.abs(diff)}`,
          icon: (
            <ArrowDown size={12} className="text-[var(--danger)]" />
          ),
        };
    } catch {}
    return {
      text: "—",
      icon: <Minus size={12} className="text-[var(--text-muted)]" />,
    };
  };

  const getRank = (t: Trend): number => {
    try {
      return JSON.parse(t.raw_data).rank ?? 0;
    } catch {
      return 0;
    }
  };

  const DirectionIcon = ({ dir }: { dir: string }) => {
    if (dir === "rising")
      return <TrendingUp size={14} className="text-[var(--success)]" />;
    if (dir === "falling")
      return <TrendingDown size={14} className="text-[var(--danger)]" />;
    return <Minus size={14} className="text-[var(--text-muted)]" />;
  };

  return (
    <div>
      {/* Header */}
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-[var(--text)]">
            Тренды TikTok
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Топ-100 хештегов и звуков из TikTok Creative Center
          </p>
        </div>
        <button
          onClick={fetchFresh}
          disabled={fetching}
          className="btn btn-primary"
        >
          {fetching ? (
            <>
              <Loader2 size={16} className="animate-spin" /> Загрузка...
            </>
          ) : (
            <>
              <RefreshCw size={16} /> Обновить тренды
            </>
          )}
        </button>
      </div>

      {/* Country & Period selectors */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <Globe size={14} className="text-[var(--text-muted)]" />
          <select
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            className="input input-sm min-w-[160px]"
          >
            {COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-2">
          <Calendar size={14} className="text-[var(--text-muted)]" />
          <div className="flex gap-1">
            {PERIODS.map((p) => (
              <button
                key={p.value}
                onClick={() => setPeriod(p.value)}
                className={`btn btn-sm ${period === p.value ? "btn-primary" : "btn-ghost"}`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Type filter — only show if both types exist */}
      {hashtagCount > 0 && soundCount > 0 && (
        <div className="mb-6 flex gap-2">
          <button
            onClick={() => setTypeFilter(typeFilter === "hashtag" ? "all" : "hashtag")}
            className={`btn btn-sm ${typeFilter === "hashtag" ? "btn-primary" : "btn-ghost"}`}
          >
            <Hash size={14} /> Только хештеги ({hashtagCount})
          </button>
          <button
            onClick={() => setTypeFilter(typeFilter === "sound" ? "all" : "sound")}
            className={`btn btn-sm ${typeFilter === "sound" ? "btn-primary" : "btn-ghost"}`}
          >
            <Music size={14} /> Только звуки ({soundCount})
          </button>
        </div>
      )}

      {/* Fetch result */}
      {fetchResult && (
        <div className="card mb-4 border border-[var(--success)] bg-[var(--success)]/10">
          <p className="text-sm text-[var(--text)]">
            ✅ Загружено: {fetchResult.hashtags} хештегов, {fetchResult.sounds}{" "}
            звуков
          </p>
        </div>
      )}

      {/* Errors */}
      {errors.length > 0 && (
        <div className="card mb-4 border border-[var(--warning)] bg-[var(--warning)]/10">
          <div className="flex items-start gap-2">
            <AlertTriangle
              size={16}
              className="mt-0.5 text-[var(--warning)]"
            />
            <div>
              <p className="text-sm font-medium text-[var(--text)]">
                Ошибки при загрузке:
              </p>
              {errors.map((e, i) => (
                <p key={i} className="text-sm text-[var(--text-secondary)]">
                  {e}
                </p>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Loading */}
      {(loading || fetching) && trends.length === 0 && (
        <div className="empty-state">
          <Loader2 size={40} className="animate-spin text-[var(--accent)]" />
          <p>
            {fetching
              ? "Загружаем тренды из TikTok Creative Center..."
              : "Загрузка..."}
          </p>
        </div>
      )}

      {/* ===== HASHTAGS TABLE ===== */}
      {filtered.some((t) => t.type === "hashtag") && (
        <>
          <h2 className="mb-3 text-lg font-medium text-[var(--text)]">
            <Hash size={18} className="mb-0.5 mr-1 inline" />
            Топ хештеги
          </h2>
          <div className="card mb-6 overflow-hidden p-0">
            <table className="w-full">
              <thead>
                <tr className="border-b border-[var(--border)] text-left text-xs text-[var(--text-muted)]">
                  <th className="w-12 px-4 py-3 text-center font-medium">#</th>
                  <th className="px-4 py-3 font-medium">Хештег</th>
                  <th className="px-4 py-3 font-medium text-right">
                    Просмотры
                  </th>
                  <th className="px-4 py-3 font-medium text-right">Видео</th>
                  <th className="px-4 py-3 font-medium text-center">
                    Динамика
                  </th>
                  <th className="px-4 py-3 font-medium text-center">
                    Изменение
                  </th>
                  <th className="w-12 px-4 py-3 text-center font-medium">↗</th>
                  <th className="w-24 px-4 py-3 text-center font-medium">Видео</th>
                </tr>
              </thead>
              <tbody>
                {filtered
                  .filter((t) => t.type === "hashtag")
                  .map((trend) => {
                    const rank = getRank(trend);
                    const change = getRankChange(trend);
                    const sparkData = getSparkline(trend);
                    return (
                      <tr
                        key={trend.id}
                        className="border-b border-[var(--border)] transition-colors hover:bg-[var(--bg-input)]"
                      >
                        <td className="px-4 py-3 text-center text-sm font-semibold text-[var(--text-muted)]">
                          {rank}
                        </td>
                        <td className="px-4 py-3">
                          <span className="text-sm font-medium text-[var(--text)]">
                            {trend.title}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right text-sm text-[var(--text)]">
                          {trend.view_count > 0
                            ? formatNumber(trend.view_count)
                            : "—"}
                        </td>
                        <td className="px-4 py-3 text-right text-sm text-[var(--text-secondary)]">
                          {trend.video_count > 0
                            ? formatNumber(trend.video_count)
                            : "—"}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <Sparkline data={sparkData} />
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-center gap-1">
                            {change.icon}
                            <span className="text-xs text-[var(--text-secondary)]">
                              {change.text}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-center">
                          {trend.source_url && (
                            <a
                              href={trend.source_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[var(--accent)] hover:text-[var(--accent-hover)]"
                            >
                              <ExternalLink size={14} />
                            </a>
                          )}
                        </td>
                        <td className="px-4 py-3 text-center">
                          {onCreateVideo && (
                            <button
                              onClick={() => onCreateVideo({
                                prompt: `Trending TikTok video using ${trend.title}. Create engaging, viral-worthy content that fits this trending hashtag.`,
                              })}
                              className="btn btn-sm btn-ghost text-[var(--accent)] hover:text-[var(--accent-hover)]"
                              title="Создать видео по этому тренду"
                            >
                              <Video size={14} />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* ===== SOUNDS TABLE ===== */}
      {filtered.some((t) => t.type === "sound") && (
        <>
          <h2 className="mb-3 text-lg font-medium text-[var(--text)]">
            <Music size={18} className="mb-0.5 mr-1 inline" />
            Топ звуки
          </h2>
          <div className="card mb-6 overflow-hidden p-0">
            <table className="w-full">
              <thead>
                <tr className="border-b border-[var(--border)] text-left text-xs text-[var(--text-muted)]">
                  <th className="w-12 px-4 py-3 text-center font-medium">#</th>
                  <th className="w-12 px-4 py-3 font-medium"></th>
                  <th className="px-4 py-3 font-medium">Название</th>
                  <th className="px-4 py-3 font-medium">Автор</th>
                  <th className="px-4 py-3 font-medium text-center">
                    Динамика
                  </th>
                  <th className="px-4 py-3 font-medium text-center">
                    Изменение
                  </th>
                  <th className="w-12 px-4 py-3 text-center font-medium">↗</th>
                  <th className="w-24 px-4 py-3 text-center font-medium">Видео</th>
                </tr>
              </thead>
              <tbody>
                {filtered
                  .filter((t) => t.type === "sound")
                  .map((trend) => {
                    const rank = getRank(trend);
                    const change = getRankChange(trend);
                    const sparkData = getSparkline(trend);
                    let cover = "";
                    try {
                      cover = JSON.parse(trend.raw_data).cover ?? "";
                    } catch {}
                    let author = "";
                    try {
                      author = JSON.parse(trend.raw_data).author ?? "";
                    } catch {}
                    return (
                      <tr
                        key={trend.id}
                        className="border-b border-[var(--border)] transition-colors hover:bg-[var(--bg-input)]"
                      >
                        <td className="px-4 py-3 text-center text-sm font-semibold text-[var(--text-muted)]">
                          {rank}
                        </td>
                        <td className="px-4 py-3">
                          {cover && (
                            <img
                              src={cover}
                              alt=""
                              className="h-8 w-8 rounded object-cover"
                            />
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span className="text-sm font-medium text-[var(--text)]">
                            {trend.title}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-sm text-[var(--text-secondary)]">
                          {author || "—"}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <Sparkline data={sparkData} />
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-center gap-1">
                            {change.icon}
                            <span className="text-xs text-[var(--text-secondary)]">
                              {change.text}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-center">
                          {trend.source_url && (
                            <a
                              href={trend.source_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[var(--accent)] hover:text-[var(--accent-hover)]"
                            >
                              <ExternalLink size={14} />
                            </a>
                          )}
                        </td>
                        <td className="px-4 py-3 text-center">
                          {onCreateVideo && (
                            <button
                              onClick={() => onCreateVideo({
                                prompt: `Trending TikTok video with sound "${trend.title}"${author ? ` by ${author}` : ""}. Create engaging, viral-worthy content matching this trending audio.`,
                              })}
                              className="btn btn-sm btn-ghost text-[var(--accent)] hover:text-[var(--accent-hover)]"
                              title="Создать видео по этому тренду"
                            >
                              <Video size={14} />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Empty state */}
      {!loading && !fetching && filtered.length === 0 && (
        <div className="empty-state">
          <Flame size={40} />
          <p>Нет данных о трендах</p>
          <p className="text-sm text-[var(--text-muted)]">
            Нажмите «Обновить тренды» чтобы загрузить актуальные данные из TikTok
            Creative Center
          </p>
        </div>
      )}

      {/* Stats cards */}
      {trends.length > 0 && (
        <div className="grid gap-4 md:grid-cols-3">
          <div className="card">
            <div className="text-sm text-[var(--text-muted)]">Топ хештег</div>
            {(() => {
              const top = trends
                .filter((t) => t.type === "hashtag")
                .sort((a, b) => b.view_count - a.view_count)[0];
              return top ? (
                <div className="mt-1">
                  <div className="text-lg font-semibold text-[var(--text)]">
                    {top.title}
                  </div>
                  <div className="text-sm text-[var(--text-secondary)]">
                    {formatNumber(top.view_count)} просмотров
                  </div>
                </div>
              ) : (
                <div className="mt-1 text-sm text-[var(--text-muted)]">—</div>
              );
            })()}
          </div>
          <div className="card">
            <div className="text-sm text-[var(--text-muted)]">Топ звук</div>
            {(() => {
              const top = trends.filter((t) => t.type === "sound")[0];
              return top ? (
                <div className="mt-1">
                  <div className="text-lg font-semibold text-[var(--text)]">
                    {top.title}
                  </div>
                  <div className="text-sm text-[var(--text-secondary)]">
                    {top.description}
                  </div>
                </div>
              ) : (
                <div className="mt-1 text-sm text-[var(--text-muted)]">—</div>
              );
            })()}
          </div>
          <div className="card">
            <div className="text-sm text-[var(--text-muted)]">
              Растущие тренды
            </div>
            <div className="mt-1">
              <div className="flex items-center gap-2">
                <TrendingUp size={20} className="text-[var(--success)]" />
                <span className="text-lg font-semibold text-[var(--success)]">
                  {trends.filter((t) => t.trend_direction === "rising").length}
                </span>
                <span className="text-sm text-[var(--text-secondary)]">
                  из {trends.length}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Info */}
      <div className="card mt-6">
        <h3 className="mb-2 text-sm font-medium text-[var(--text)]">
          Источник данных
        </h3>
        <p className="text-sm leading-6 text-[var(--text-secondary)]">
          Данные парсятся из{" "}
          <a
            href="https://ads.tiktok.com/business/creativecenter/inspiration/popular/hashtag/pc/en"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[var(--accent)] hover:underline"
          >
            TikTok Creative Center
          </a>{" "}
          — официальной платформы TikTok. Показан топ-100 хештегов и звуков
          с фильтрами по стране и периоду. Данные кэшируются в локальной базе.
        </p>
      </div>
    </div>
  );
}
