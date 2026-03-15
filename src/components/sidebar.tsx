"use client";

import {
  BarChart3,
  Bot,
  Flame,
  LayoutDashboard,
  Target,
  Users,
  Video,
} from "lucide-react";

export type PageId =
  | "command"
  | "studio"
  | "models"
  | "analytics"
  | "trends"
  | "strategy";

const NAV_ITEMS: { id: PageId; label: string; icon: React.ReactNode }[] = [
  { id: "command", label: "Command Center", icon: <LayoutDashboard size={18} /> },
  { id: "studio", label: "Студия", icon: <Video size={18} /> },
  { id: "models", label: "Модели", icon: <Users size={18} /> },
  { id: "analytics", label: "Аналитика", icon: <BarChart3 size={18} /> },
  { id: "trends", label: "Тренды", icon: <Flame size={18} /> },
  { id: "strategy", label: "Стратегия", icon: <Target size={18} /> },
];

type SidebarProps = {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
};

export function Sidebar({ activePage, onNavigate }: SidebarProps) {
  return (
    <aside className="sidebar">
      {/* Logo */}
      <div className="flex items-center gap-3 px-5 py-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent)]">
          <Bot size={20} color="white" />
        </div>
        <div>
          <p className="text-sm font-semibold text-[var(--text)]">AI Content Studio</p>
          <p className="text-xs text-[var(--text-muted)]">v0.1.0</p>
        </div>
      </div>

      {/* Divider */}
      <div className="mx-4 border-t border-[var(--border)]" />

      {/* Nav */}
      <nav className="flex flex-col gap-1 px-3 py-4">
        <p className="mb-2 px-3 text-[10px] font-medium uppercase tracking-[0.15em] text-[var(--text-muted)]">
          Навигация
        </p>
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            onClick={() => onNavigate(item.id)}
            className={`nav-item ${activePage === item.id ? "nav-item-active" : ""}`}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </nav>

      {/* Divider */}
      <div className="mx-4 border-t border-[var(--border)]" />

      {/* Agent status */}
      <div className="mt-auto px-4 py-4">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-3">
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 rounded-full bg-[var(--success)]" />
            <span className="text-xs text-[var(--text-secondary)]">Агент активен</span>
          </div>
          <p className="mt-2 text-[10px] text-[var(--text-muted)]">
            3 агента: Стратег · Креатор · Аналитик
          </p>
        </div>

        {/* Engine status */}
        <div className="mt-3 space-y-1.5">
          <p className="text-[10px] font-medium uppercase tracking-[0.15em] text-[var(--text-muted)]">
            Движки
          </p>
          <EngineStatusRow name="Kling" envKey="KLING" />
          <EngineStatusRow name="Sora 2" envKey="SORA" />
          <EngineStatusRow name="Seedance" envKey="SEEDANCE" />
        </div>
      </div>
    </aside>
  );
}

function EngineStatusRow({ name, envKey }: { name: string; envKey: string }) {
  // Client-side we can't check env, so we show status from props
  // For now, Kling is "active" by default, others "no_key"
  const isActive = envKey === "KLING";
  return (
    <div className="flex items-center justify-between px-1">
      <span className="text-xs text-[var(--text-secondary)]">{name}</span>
      <span className={`text-[10px] ${isActive ? "text-[var(--success)]" : "text-[var(--text-muted)]"}`}>
        {isActive ? "Подключен" : "Нет ключа"}
      </span>
    </div>
  );
}
