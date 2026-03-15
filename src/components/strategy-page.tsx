"use client";

import { useState, useEffect, useCallback } from "react";
import { Target, Plus, CheckCircle, Clock, AlertTriangle, Calendar, Trash2 } from "lucide-react";

type GoalStatus = "active" | "completed" | "at_risk";

type DbGoal = {
  id: string;
  model_id: string;
  title: string;
  description: string;
  target_value: number;
  current_value: number;
  metric: string;
  deadline: string;
  status: string;
};

type Goal = {
  id: string;
  modelId: string;
  modelName: string;
  title: string;
  description: string;
  metric: string;
  targetValue: number;
  currentValue: number;
  deadline: string;
  status: GoalStatus;
};

type DbModel = { id: string; name: string };

type ContentPlanItem = {
  id: string;
  day: string;
  model: string;
  concept: string;
  platform: string;
  engine: string;
  status: "planned" | "generated" | "posted";
};



const DEMO_CONTENT_PLAN: ContentPlanItem[] = [
  { id: "cp1", day: "Пн 17 мар", model: "Model A", concept: "POV: утренняя рутина", platform: "TikTok", engine: "Kling", status: "planned" },
  { id: "cp2", day: "Пн 17 мар", model: "Model B", concept: "Dance challenge Espresso", platform: "TikTok", engine: "Seedance", status: "planned" },
  { id: "cp3", day: "Вт 18 мар", model: "Model A", concept: "ASMR шёпот + неон", platform: "TikTok", engine: "Kling", status: "planned" },
  { id: "cp4", day: "Вт 18 мар", model: "Model A", concept: "Outfit of the day carousel", platform: "Instagram", engine: "Sora", status: "planned" },
  { id: "cp5", day: "Ср 19 мар", model: "Model A", concept: "Behind the scenes vlog", platform: "TikTok", engine: "Kling", status: "planned" },
  { id: "cp6", day: "Чт 20 мар", model: "Model B", concept: "Fitness routine", platform: "TikTok", engine: "Seedance", status: "planned" },
  { id: "cp7", day: "Пт 21 мар", model: "Model A", concept: "AI girlfriend cooking", platform: "TikTok", engine: "Sora", status: "planned" },
];

export function StrategyPage() {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [models, setModels] = useState<DbModel[]>([]);
  const [contentPlan] = useState<ContentPlanItem[]>(DEMO_CONTENT_PLAN);
  const [activeTab, setActiveTab] = useState<"goals" | "plan" | "insights">("goals");
  const [showCreateGoal, setShowCreateGoal] = useState(false);
  const [newGoal, setNewGoal] = useState({ model_id: "", title: "", description: "", metric: "", target_value: 0, deadline: "" });

  const loadData = useCallback(async () => {
    try {
      const [goalsRes, modelsRes] = await Promise.all([fetch("/api/goals"), fetch("/api/models")]);
      const goalsData = (await goalsRes.json()) as DbGoal[];
      const modelsData = (await modelsRes.json()) as DbModel[];
      setModels(modelsData);
      const modelMap = new Map(modelsData.map((m) => [m.id, m.name]));
      setGoals(goalsData.map((g) => ({
        id: g.id, modelId: g.model_id, modelName: modelMap.get(g.model_id) || "—",
        title: g.title, description: g.description, metric: g.metric,
        targetValue: g.target_value, currentValue: g.current_value,
        deadline: g.deadline, status: (g.status as GoalStatus) || "active",
      })));
    } catch { /* ignore */ }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const createGoal = async () => {
    if (!newGoal.title.trim() || !newGoal.model_id) return;
    await fetch("/api/goals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newGoal),
    });
    setNewGoal({ model_id: "", title: "", description: "", metric: "", target_value: 0, deadline: "" });
    setShowCreateGoal(false);
    await loadData();
  };

  const deleteGoal = async (id: string) => {
    await fetch(`/api/goals/${id}`, { method: "DELETE" });
    await loadData();
  };

  const statusConfig: Record<GoalStatus, { icon: React.ReactNode; label: string; badgeClass: string }> = {
    active: { icon: <Clock size={14} />, label: "В процессе", badgeClass: "badge-info" },
    completed: { icon: <CheckCircle size={14} />, label: "Достигнуто", badgeClass: "badge-success" },
    at_risk: { icon: <AlertTriangle size={14} />, label: "Под угрозой", badgeClass: "badge-danger" },
  };

  const planStatusConfig: Record<string, { label: string; badgeClass: string }> = {
    planned: { label: "Запланировано", badgeClass: "badge-warning" },
    generated: { label: "Сгенерировано", badgeClass: "badge-info" },
    posted: { label: "Опубликовано", badgeClass: "badge-success" },
  };

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-[var(--text)]">Стратегия</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Цели, контент-план и стратегические рекомендации агента.
          </p>
        </div>
        <button onClick={() => setShowCreateGoal(true)} className="btn btn-primary">
          <Plus size={16} /> Новая цель
        </button>
      </div>

      {/* Tabs */}
      <div className="mb-6 flex gap-2 border-b border-[var(--border)] pb-3">
        {([
          { id: "goals", label: "Цели и KPI", icon: <Target size={16} /> },
          { id: "plan", label: "Контент-план", icon: <Calendar size={16} /> },
          { id: "insights", label: "Инсайты агента", icon: <AlertTriangle size={16} /> },
        ] as const).map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`btn btn-sm ${activeTab === tab.id ? "btn-primary" : "btn-ghost"}`}
          >
            {tab.icon} {tab.label}
          </button>
        ))}
      </div>

      {/* Goals tab */}
      {activeTab === "goals" && (
        <div>
          {showCreateGoal && (
            <div className="card mb-6">
              <h3 className="mb-4 text-lg font-medium text-[var(--text)]">Новая цель</h3>
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="field-label">Модель</label>
                  <select value={newGoal.model_id} onChange={(e) => setNewGoal((g) => ({ ...g, model_id: e.target.value }))} className="field-control">
                    <option value="">Выберите модель</option>
                    {models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="field-label">Название цели</label>
                  <input value={newGoal.title} onChange={(e) => setNewGoal((g) => ({ ...g, title: e.target.value }))} className="field-control" placeholder="50K подписчиков TikTok" />
                </div>
                <div>
                  <label className="field-label">Описание</label>
                  <input value={newGoal.description} onChange={(e) => setNewGoal((g) => ({ ...g, description: e.target.value }))} className="field-control" />
                </div>
                <div>
                  <label className="field-label">Метрика</label>
                  <input value={newGoal.metric} onChange={(e) => setNewGoal((g) => ({ ...g, metric: e.target.value }))} className="field-control" placeholder="Подписчики TikTok" />
                </div>
                <div>
                  <label className="field-label">Целевое значение</label>
                  <input type="number" value={newGoal.target_value} onChange={(e) => setNewGoal((g) => ({ ...g, target_value: Number(e.target.value) }))} className="field-control" />
                </div>
                <div>
                  <label className="field-label">Дедлайн</label>
                  <input type="date" value={newGoal.deadline} onChange={(e) => setNewGoal((g) => ({ ...g, deadline: e.target.value }))} className="field-control" />
                </div>
              </div>
              <div className="mt-4 flex gap-3">
                <button onClick={createGoal} className="btn btn-primary">Создать</button>
                <button onClick={() => setShowCreateGoal(false)} className="btn btn-ghost">Отмена</button>
              </div>
            </div>
          )}

          {goals.length === 0 && !showCreateGoal && (
            <div className="card text-center py-12 text-[var(--text-muted)]">
              <Target size={40} className="mx-auto mb-3 opacity-50" />
              <p>Целей пока нет. Создайте первую.</p>
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-2">
          {goals.map((goal) => {
            const progress = Math.min((goal.currentValue / goal.targetValue) * 100, 100);
            const config = statusConfig[goal.status];
            return (
              <div key={goal.id} className="card">
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-xs text-[var(--text-muted)]">{goal.modelName}</span>
                    <h3 className="mt-1 text-base font-medium text-[var(--text)]">{goal.title}</h3>
                  </div>
                  <span className={`badge ${config.badgeClass}`}>
                    {config.icon} {config.label}
                  </span>
                  <button onClick={() => deleteGoal(goal.id)} className="btn btn-ghost btn-sm text-[var(--danger)]"><Trash2 size={14} /></button>
                </div>

                <p className="mt-2 text-sm text-[var(--text-secondary)]">{goal.description}</p>

                {/* Progress bar */}
                <div className="mt-4">
                  <div className="flex justify-between text-sm">
                    <span className="text-[var(--text-muted)]">{goal.metric}</span>
                    <span className="text-[var(--text)]">
                      {goal.currentValue.toLocaleString()} / {goal.targetValue.toLocaleString()}
                    </span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--bg-input)]">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${progress}%`,
                        background: progress >= 90 ? "var(--success)" :
                                   progress >= 50 ? "var(--accent)" :
                                   "var(--warning)",
                      }}
                    />
                  </div>
                  <div className="mt-1 flex justify-between text-xs text-[var(--text-muted)]">
                    <span>{Math.round(progress)}%</span>
                    <span>Дедлайн: {goal.deadline}</span>
                  </div>
                </div>
              </div>
            );
          })}
          </div>
        </div>
      )}

      {/* Content plan tab */}
      {activeTab === "plan" && (
        <div className="card">
          <h3 className="mb-4 text-lg font-medium text-[var(--text)]">Контент-план на неделю</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border)]">
                  <th className="pb-3 text-left text-xs uppercase tracking-[0.1em] text-[var(--text-muted)]">День</th>
                  <th className="pb-3 text-left text-xs uppercase tracking-[0.1em] text-[var(--text-muted)]">Модель</th>
                  <th className="pb-3 text-left text-xs uppercase tracking-[0.1em] text-[var(--text-muted)]">Концепт</th>
                  <th className="pb-3 text-left text-xs uppercase tracking-[0.1em] text-[var(--text-muted)]">Платформа</th>
                  <th className="pb-3 text-left text-xs uppercase tracking-[0.1em] text-[var(--text-muted)]">Движок</th>
                  <th className="pb-3 text-left text-xs uppercase tracking-[0.1em] text-[var(--text-muted)]">Статус</th>
                </tr>
              </thead>
              <tbody>
                {contentPlan.map((item) => (
                  <tr key={item.id} className="border-b border-[var(--border)] last:border-0">
                    <td className="py-3 text-[var(--text-muted)]">{item.day}</td>
                    <td className="py-3 text-[var(--text)]">{item.model}</td>
                    <td className="py-3 text-[var(--text)]">{item.concept}</td>
                    <td className="py-3">
                      <span className={`badge ${item.platform === "TikTok" ? "badge-info" : "badge-success"}`}>
                        {item.platform}
                      </span>
                    </td>
                    <td className="py-3 text-[var(--text-secondary)]">{item.engine}</td>
                    <td className="py-3">
                      <span className={`badge ${planStatusConfig[item.status].badgeClass}`}>
                        {planStatusConfig[item.status].label}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Insights tab */}
      {activeTab === "insights" && (
        <div className="space-y-4">
          <div className="card">
            <h3 className="mb-3 text-base font-medium text-[var(--text)]">
              🧠 Рекомендации стратега
            </h3>
            <div className="space-y-3 text-sm leading-6 text-[var(--text-secondary)]">
              <p>
                <strong className="text-[var(--text)]">1. Диверсификация форматов (Model A):</strong> Последние 5 видео — одинаковый формат (POV).
                Рекомендую чередовать: POV → ASMR → Dance → Lifestyle. Это повысит retention и покажет алгоритму разнообразие.
              </p>
              <p>
                <strong className="text-[var(--text)]">2. Время публикации:</strong> Анализ показывает, что оптимальное время для TikTok — 18:00-21:00 MSK (пн-пт) и 12:00-15:00 (сб-вс).
                Instagram Reels лучше всего в 19:00-20:00.
              </p>
              <p>
                <strong className="text-[var(--text)]">3. Model B — запуск Instagram:</strong> Цель под угрозой.
                Рекомендую начать с cross-posting лучших TikTok видео + 2 уникальных Reels в неделю.
                Используйте Sora 2 для более кинематографичного стиля на Instagram.
              </p>
              <p>
                <strong className="text-[var(--text)]">4. Движки:</strong> Для Model A (lifestyle/ASMR) — Kling V3 + Sora 2.
                Для Model B (fitness/dance) — Seedance 2.0 приоритет.
                Рекомендую A/B тест: одна идея → 3 движка → публикация лучшего.
              </p>
            </div>
          </div>

          <div className="card">
            <p className="text-sm text-[var(--text-secondary)]">
              Эти рекомендации сгенерированы в демо-режиме. Подключите <code className="rounded bg-[var(--bg-input)] px-1.5 py-0.5 text-xs text-[var(--accent)]">CLAUDE_API_KEY</code> для
              персонализированных инсайтов на основе ваших реальных данных.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
