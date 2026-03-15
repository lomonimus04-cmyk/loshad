"use client";

import {
  startTransition,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Play,
  Zap,
  Film,
  Music,
  Download,
  Loader2,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Check,
  Image as ImageIcon,
  Type,
  Layers,
  ThumbsUp,
  ThumbsDown,
  History,
  Filter,
  User,
  X,
  ExternalLink,
  Send,
} from "lucide-react";

// ── Types ──
type EngineId = "kling" | "sora" | "seedance";
type TaskType = "text2video" | "image2video";
type QualityMode = "std" | "pro";
type AspectRatio = "16:9" | "9:16" | "1:1";

type ShotDraft = { prompt: string; duration: number };

type AIModel = {
  id: string;
  name: string;
  style: string;
  platforms: string;
  appearance: string;
  photos: string;
  primary_angle: string;
  angle_backstory: string;
  angle_props: string;
};

type GenerationRow = {
  id: string;
  model_id: string | null;
  model_name: string | null;
  engine: string;
  task_type: string;
  prompt: string;
  negative_prompt: string;
  params: string;
  status: string;
  status_msg: string;
  video_url: string;
  external_task_id: string;
  cost: number;
  created_at: number;
  updated_at: number;
};

type FrameInputState = {
  value: string;
  previewUrl: string;
  label: string;
};

type StudioTask = {
  taskId: string;
  engine: EngineId;
  taskType: TaskType;
  taskStatus: string;
  taskStatusMessage?: string;
  createdAt: number;
  updatedAt: number;
  duration?: number;
  videoUrl?: string;
  prompt?: string;
  generationId?: string;
};

type FormState = {
  modelName: string;
  prompt: string;
  negativePrompt: string;
  duration: number;
  mode: QualityMode;
  aspectRatio: AspectRatio;
  sound: boolean;
  multiShot: boolean;
  shots: ShotDraft[];
  batchCount: number;
  watermark: boolean;
};

// ── Engine configs ──
type EngineUIConfig = {
  id: EngineId;
  name: string;
  tagline: string;
  strengths: string[];
  status: "active" | "no_key";
  models: { value: string; label: string }[];
};

const ENGINES: EngineUIConfig[] = [
  {
    id: "kling",
    name: "Kling",
    tagline: "Быстрая генерация, отличные лица",
    strengths: ["Скорость", "Лица", "Multi-shot"],
    status: "active",
    models: [
      { value: "kling-v3", label: "Kling V3" },
      { value: "kling-v2-6", label: "Kling V2.6" },
      { value: "kling-v2-5-turbo", label: "V2.5 Turbo" },
    ],
  },
  {
    id: "sora",
    name: "Sora 2",
    tagline: "Кинематография, физика, длинные планы",
    strengths: ["Кино", "Физика", "Storyboard"],
    status: "no_key",
    models: [{ value: "sora-2", label: "Sora 2" }],
  },
  {
    id: "seedance",
    name: "Seedance 2.0",
    tagline: "Танцы, хореография, тело",
    strengths: ["Танцы", "Движения", "Энергия"],
    status: "no_key",
    models: [{ value: "seedance-2.0", label: "Seedance 2.0" }],
  },
];

const INITIAL_FORM: FormState = {
  modelName: "kling-v3",
  prompt: "",
  negativePrompt: "",
  duration: 5,
  mode: "pro",
  aspectRatio: "16:9",
  sound: true,
  multiShot: false,
  shots: [
    { prompt: "", duration: 2 },
    { prompt: "", duration: 2 },
    { prompt: "", duration: 1 },
  ],
  batchCount: 1,
  watermark: false,
};

const INITIAL_FRAME: FrameInputState = { value: "", previewUrl: "", label: "" };

type PromptPreset = {
  label: string;
  prompt: string;
  negativePrompt: string;
  duration: number;
  aspectRatio: AspectRatio;
  bestEngine: EngineId;
};

const PRESETS: PromptPreset[] = [
  {
    label: "🎬 Кино",
    prompt: "Cinematic handheld shot: a woman walks onto a wet stage, neon reflections in puddles, realistic motion, natural venue atmosphere.",
    negativePrompt: "blurry, oversaturated, deformed, low detail",
    duration: 5,
    aspectRatio: "16:9",
    bestEngine: "sora",
  },
  {
    label: "💃 Танец",
    prompt: "Full body dance: energetic woman performing choreography in a neon-lit studio, smooth motion, dynamic camera angles.",
    negativePrompt: "stiff motion, blurry, distorted limbs",
    duration: 6,
    aspectRatio: "9:16",
    bestEngine: "seedance",
  },
  {
    label: "🎙 ASMR",
    prompt: "Close-up ASMR: beautiful woman whispering softly into a microphone, soft lighting, intimate studio setting, subtle smile.",
    negativePrompt: "harsh light, blurry face, noise",
    duration: 5,
    aspectRatio: "9:16",
    bestEngine: "kling",
  },
  {
    label: "👗 Lifestyle",
    prompt: "Lifestyle vlog shot: stylish woman walking into a modern cafe, smooth camera follow, natural gestures, warm atmosphere.",
    negativePrompt: "blurry, jittery, warped",
    duration: 5,
    aspectRatio: "9:16",
    bestEngine: "kling",
  },
];

function sanitizeImageValue(rawValue: string) {
  return rawValue.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, "").trim();
}

async function fileToBase64(file: File) {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Не удалось прочитать файл."));
    reader.readAsDataURL(file);
  });
  return {
    raw: sanitizeImageValue(dataUrl),
    previewUrl: dataUrl,
    label: file.name,
  };
}

function formatDate(timestamp: number) {
  if (!timestamp) return "только что";
  return new Intl.DateTimeFormat("ru-RU", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(timestamp);
}

export type StudioPreFill = {
  prompt: string;
  modelId?: string;
};

type StudioTab = "create" | "history";

export function StudioPage({ preFill, onPreFillConsumed }: { preFill?: StudioPreFill | null; onPreFillConsumed?: () => void }) {
  const [activeTab, setActiveTab] = useState<StudioTab>("create");
  const [selectedEngine, setSelectedEngine] = useState<EngineId>("kling");
  const [taskMode, setTaskMode] = useState<TaskType>("text2video");
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const [startFrame, setStartFrame] = useState<FrameInputState>(INITIAL_FRAME);
  const [endFrame, setEndFrame] = useState<FrameInputState>(INITIAL_FRAME);
  const [tasks, setTasks] = useState<StudioTask[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const pollingRef = useRef(false);

  // AI Model (persona) selector
  const [aiModels, setAiModels] = useState<AIModel[]>([]);
  const [selectedModelId, setSelectedModelId] = useState<string>("");
  const [showModelPhotos, setShowModelPhotos] = useState(false);

  // Computed: selected model's data
  const selectedAiModel = useMemo(
    () => aiModels.find((m) => m.id === selectedModelId),
    [aiModels, selectedModelId],
  );

  // Computed: model photos parsed
  const modelPhotos = useMemo(() => {
    if (!selectedAiModel?.photos) return [];
    try { return JSON.parse(selectedAiModel.photos) as string[]; } catch { return []; }
  }, [selectedAiModel]);

  // Computed: final prompt with appearance + angle context prepend
  const finalPrompt = useMemo(() => {
    const appearance = selectedAiModel?.appearance?.trim();
    const userPrompt = form.prompt.trim();
    if (!userPrompt) return userPrompt;

    const parts: string[] = [];
    if (appearance) parts.push(appearance);

    // Add angle context if model has primary_angle
    const angle = selectedAiModel?.primary_angle;
    if (angle) {
      let angleCtx = `[angle context: ${angle}`;
      const backstory = selectedAiModel?.angle_backstory?.trim();
      if (backstory) angleCtx += ` — ${backstory}`;
      angleCtx += "]";
      parts.push(angleCtx);
    }

    parts.push(userPrompt);

    // Add style mods from form if needed
    return parts.join(". ");
  }, [selectedAiModel, form.prompt]);

  // Generation history
  const [historyItems, setHistoryItems] = useState<GenerationRow[]>([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyFilter, setHistoryFilter] = useState({ model_id: "", status: "", engine: "" });

  // Publish dialog
  const [publishDialog, setPublishDialog] = useState<{
    open: boolean;
    generationId: string;
    modelId: string;
    prompt: string;
    taskId?: string;
  } | null>(null);
  const [publishForm, setPublishForm] = useState({ platform: "tiktok", url: "", caption: "" });
  const [publishing, setPublishing] = useState(false);

  const engineConfig = ENGINES.find((e) => e.id === selectedEngine)!;
  const activeTasks = tasks.filter((t) => ["submitted", "processing"].includes(t.taskStatus));
  const totalShotDuration = form.shots.reduce((s, shot) => s + Number(shot.duration || 0), 0);

  // ── Load AI models ──
  useEffect(() => {
    fetch("/api/models")
      .then((r) => r.json())
      .then((data: AIModel[]) => {
        setAiModels(Array.isArray(data) ? data : []);
      })
      .catch(() => {});
  }, []);

  // ── Apply preFill from Trends ──
  useEffect(() => {
    if (!preFill) return;
    setForm((f) => ({ ...f, prompt: preFill.prompt }));
    if (preFill.modelId) setSelectedModelId(preFill.modelId);
    setActiveTab("create");
    onPreFillConsumed?.();
  }, [preFill, onPreFillConsumed]);

  // ── Load generation history ──
  const loadHistory = useEffectEvent(async () => {
    setHistoryLoading(true);
    try {
      const params = new URLSearchParams();
      if (historyFilter.model_id) params.set("model_id", historyFilter.model_id);
      if (historyFilter.status) params.set("status", historyFilter.status);
      if (historyFilter.engine) params.set("engine", historyFilter.engine);
      params.set("limit", "50");
      const res = await fetch(`/api/generations?${params}`);
      const data = await res.json();
      setHistoryItems(data.rows || []);
      setHistoryTotal(data.total || 0);
    } catch {
      // silent
    } finally {
      setHistoryLoading(false);
    }
  });

  // Track filter changes as a stable string for useEffect deps
  const historyFilterKey = `${historyFilter.model_id}|${historyFilter.status}|${historyFilter.engine}`;

  useEffect(() => {
    if (activeTab === "history") {
      void loadHistory();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, historyFilterKey]);

  // ── Polling ──
  const refreshPendingTasks = useEffectEvent(async () => {
    const pending = tasks.filter((t) =>
      t.engine === "kling" && ["submitted", "processing"].includes(t.taskStatus)
    );
    if (!pending.length || pollingRef.current) return;
    pollingRef.current = true;

    try {
      const updates = await Promise.all(
        pending.map(async (task) => {
          const res = await fetch(`/api/kling/tasks/${task.taskId}?type=${task.taskType}`, { cache: "no-store" });
          const payload = (await res.json()) as { task?: StudioTask };
          if (!res.ok || !payload.task) throw new Error("Poll failed");
          const updated = { ...payload.task, engine: "kling" as EngineId, generationId: task.generationId };

          // Update generation in DB when status changes
          if (task.generationId && (updated.taskStatus === "succeed" || updated.taskStatus === "failed")) {
            const dbStatus = updated.taskStatus === "succeed" ? "completed" : "failed";
            fetch(`/api/generations/${task.generationId}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                status: dbStatus,
                video_url: updated.videoUrl || "",
                status_msg: updated.taskStatusMessage || "",
              }),
            }).catch(() => {});
          }

          return updated;
        }),
      );
      startTransition(() => {
        setTasks((current) =>
          current.map((t) => updates.find((u) => u.taskId === t.taskId) ?? t),
        );
      });
    } catch {
      // Silent fail on poll
    } finally {
      pollingRef.current = false;
    }
  });

  useEffect(() => {
    if (!activeTasks.length) return;
    void refreshPendingTasks();
    const interval = window.setInterval(() => void refreshPendingTasks(), 8000);
    return () => window.clearInterval(interval);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTasks.length]);

  // ── Handlers ──
  const selectEngine = (id: EngineId) => {
    setSelectedEngine(id);
    const engine = ENGINES.find((e) => e.id === id)!;
    setForm((f) => ({ ...f, modelName: engine.models[0].value }));
    setError("");
    setNotice("");
  };

  const switchToTextMode = () => {
    setTaskMode("text2video");
    setStartFrame(INITIAL_FRAME);
    setEndFrame(INITIAL_FRAME);
  };

  const switchToImageMode = () => {
    setTaskMode("image2video");
  };

  const handleFrameUpload = async (
    setter: React.Dispatch<React.SetStateAction<FrameInputState>>,
    file: File | null,
  ) => {
    if (!file) return;
    const b64 = await fileToBase64(file);
    setter({ value: b64.raw, previewUrl: b64.previewUrl, label: file.name });
    setTaskMode("image2video");
  };

  const applyPreset = (preset: PromptPreset) => {
    setForm((f) => ({
      ...f,
      prompt: preset.prompt,
      negativePrompt: preset.negativePrompt,
      duration: preset.duration,
      aspectRatio: preset.aspectRatio,
      multiShot: false,
    }));
    if (preset.bestEngine !== selectedEngine) {
      selectEngine(preset.bestEngine);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNotice("");

    if (selectedEngine !== "kling") {
      setError(`Движок ${engineConfig.name} пока не подключен. Добавьте API ключ.`);
      return;
    }

    if (taskMode === "image2video" && !startFrame.value && !endFrame.value) {
      setError("Для image-to-video добавь starting frame или ending frame.");
      return;
    }

    if (taskMode === "text2video" && !form.multiShot && !form.prompt.trim()) {
      setError("Для text-to-video нужен prompt.");
      return;
    }

    if (form.multiShot && totalShotDuration !== form.duration) {
      setError("Сумма длительностей шотов должна совпадать с общей длительностью.");
      return;
    }

    setIsSubmitting(true);

    try {
      const res = await fetch("/api/kling/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          prompt: finalPrompt || form.prompt,
          image: taskMode === "image2video" ? startFrame.value || undefined : undefined,
          imageTail: taskMode === "image2video" ? endFrame.value || undefined : undefined,
        }),
      });

      const payload = (await res.json()) as { message?: string; tasks?: StudioTask[] };
      if (!res.ok || !payload.tasks) throw new Error(payload.message || "Ошибка создания задачи.");

      // Save each task as a generation in DB
      const created = await Promise.all(
        payload.tasks.map(async (t) => {
          let generationId: string | undefined;
          try {
            const genRes = await fetch("/api/generations", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                model_id: selectedModelId || undefined,
                engine: selectedEngine,
                task_type: taskMode,
                prompt: form.prompt,
                negative_prompt: form.negativePrompt,
                params: {
                  modelName: form.modelName,
                  duration: form.duration,
                  mode: form.mode,
                  aspectRatio: form.aspectRatio,
                  sound: form.sound,
                  batchCount: form.batchCount,
                  watermark: form.watermark,
                  multiShot: form.multiShot,
                },
                external_task_id: t.taskId,
                status: "generating",
              }),
            });
            const genData = await genRes.json();
            generationId = genData?.id;
          } catch {
            // DB save failed, still show the task
          }
          return { ...t, engine: "kling" as EngineId, prompt: form.prompt, generationId };
        })
      );

      startTransition(() => setTasks((prev) => [...created, ...prev]));
      setNotice(`Задач отправлено: ${created.length}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка отправки.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const reset = () => {
    setForm(INITIAL_FORM);
    setTaskMode("text2video");
    setStartFrame(INITIAL_FRAME);
    setEndFrame(INITIAL_FRAME);
    setError("");
    setNotice("");
    setShowAdvanced(false);
  };

  const statusLabel: Record<string, { text: string; class: string }> = {
    submitted: { text: "В очереди", class: "badge-warning" },
    processing: { text: "Генерация...", class: "badge-info" },
    succeed: { text: "Готово", class: "badge-success" },
    failed: { text: "Ошибка", class: "badge-danger" },
    approved: { text: "Одобрено ✓", class: "badge-success" },
    rejected: { text: "Отклонено", class: "badge-danger" },
    published: { text: "Опубликовано", class: "badge-info" },
  };

  const generationStatusLabel: Record<string, { text: string; class: string }> = {
    generating: { text: "Генерация...", class: "badge-info" },
    completed: { text: "Готово", class: "badge-success" },
    approved: { text: "Одобрено ✓", class: "badge-success" },
    rejected: { text: "Отклонено", class: "badge-danger" },
    failed: { text: "Ошибка", class: "badge-danger" },
    published: { text: "Опубликовано", class: "badge-info" },
  };

  const handleApproveReject = async (task: StudioTask, action: "approved" | "rejected") => {
    if (!task.generationId) return;
    try {
      await fetch(`/api/generations/${task.generationId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: action }),
      });
      // Update local task to reflect the decision visually
      startTransition(() => {
        setTasks((prev) =>
          prev.map((t) =>
            t.taskId === task.taskId ? { ...t, taskStatus: action === "approved" ? "approved" : "rejected" } : t
          )
        );
      });
    } catch {
      // silent
    }
  };

  const handleHistoryAction = async (gen: GenerationRow, action: "approved" | "rejected") => {
    try {
      await fetch(`/api/generations/${gen.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: action }),
      });
      setHistoryItems((prev) =>
        prev.map((g) => (g.id === gen.id ? { ...g, status: action } : g))
      );
    } catch {
      // silent
    }
  };

  const openPublishDialog = (generationId: string, modelId: string, prompt: string, taskId?: string) => {
    setPublishDialog({ open: true, generationId, modelId, prompt, taskId });
    setPublishForm({ platform: "tiktok", url: "", caption: prompt });
    setPublishing(false);
  };

  const handlePublish = async () => {
    if (!publishDialog) return;
    setPublishing(true);
    try {
      await fetch("/api/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          generation_id: publishDialog.generationId,
          model_id: publishDialog.modelId,
          platform: publishForm.platform,
          url: publishForm.url,
          caption: publishForm.caption,
          published_at: new Date().toISOString().split("T")[0],
        }),
      });
      // Update local state
      if (publishDialog.taskId) {
        startTransition(() => {
          setTasks((prev) =>
            prev.map((t) =>
              t.taskId === publishDialog.taskId ? { ...t, taskStatus: "published" } : t
            )
          );
        });
      }
      setHistoryItems((prev) =>
        prev.map((g) =>
          g.id === publishDialog.generationId ? { ...g, status: "published" } : g
        )
      );
      setPublishDialog(null);
    } catch {
      // silent
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-[var(--text)]">Студия</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Генерация видео через Kling, Sora 2 и Seedance 2.0. Один промпт → все движки.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {/* Tab switcher */}
          <div className="flex rounded-xl bg-[var(--bg-card)] p-1">
            <button
              onClick={() => setActiveTab("create")}
              className={`rounded-lg px-4 py-1.5 text-sm font-medium transition ${activeTab === "create" ? "bg-[var(--accent)] text-white" : "text-[var(--text-muted)] hover:text-[var(--text)]"}`}
            >
              <Play size={14} className="mr-1.5 inline" /> Создать
            </button>
            <button
              onClick={() => setActiveTab("history")}
              className={`rounded-lg px-4 py-1.5 text-sm font-medium transition ${activeTab === "history" ? "bg-[var(--accent)] text-white" : "text-[var(--text-muted)] hover:text-[var(--text)]"}`}
            >
              <History size={14} className="mr-1.5 inline" /> История
            </button>
          </div>
          {activeTab === "create" && (
            <button onClick={reset} className="btn btn-ghost">
              <RotateCcw size={16} /> Сбросить
            </button>
          )}
        </div>
      </div>

      {activeTab === "create" ? (
        CreateTab()
      ) : (
        HistoryTab()
      )}

      {/* Publish Dialog */}
      {publishDialog?.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={() => setPublishDialog(null)}>
          <div className="w-full max-w-md rounded-2xl bg-[var(--bg-card)] p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-semibold text-[var(--text)]">Отметить как опубликованное</h3>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">Укажите платформу и ссылку на пост</p>

            <div className="mt-4 space-y-4">
              <div>
                <label className="field-label">Платформа</label>
                <select
                  value={publishForm.platform}
                  onChange={(e) => setPublishForm((f) => ({ ...f, platform: e.target.value }))}
                  className="field-control mt-1"
                >
                  <option value="tiktok">TikTok</option>
                  <option value="instagram">Instagram</option>
                </select>
              </div>

              <div>
                <label className="field-label">Ссылка на пост (необязательно)</label>
                <input
                  type="url"
                  value={publishForm.url}
                  onChange={(e) => setPublishForm((f) => ({ ...f, url: e.target.value }))}
                  placeholder="https://www.tiktok.com/@user/video/..."
                  className="field-control mt-1"
                />
              </div>

              <div>
                <label className="field-label">Описание / Caption</label>
                <textarea
                  value={publishForm.caption}
                  onChange={(e) => setPublishForm((f) => ({ ...f, caption: e.target.value }))}
                  className="field-control mt-1"
                  rows={3}
                />
              </div>
            </div>

            <div className="mt-6 flex gap-3">
              <button onClick={() => setPublishDialog(null)} className="btn btn-ghost flex-1">
                Отмена
              </button>
              <button
                onClick={handlePublish}
                disabled={publishing}
                className="btn btn-primary flex-1"
              >
                {publishing ? (
                  <><Loader2 size={14} className="animate-spin" /> Сохранение...</>
                ) : (
                  <><Send size={14} /> Опубликовано</>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  // ────────────────── Create Tab ──────────────────
  function CreateTab() {
    return (
      <>
      {/* AI Model selector */}
      {aiModels.length > 0 && (
        <div className="mb-6">
          <p className="field-label mb-2">
            <User size={14} className="mr-1 inline" /> Модель / Аккаунт
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setSelectedModelId("")}
              className={`btn btn-sm ${!selectedModelId ? "btn-primary" : "btn-ghost"}`}
            >
              Без модели
            </button>
            {aiModels.map((m) => (
              <button
                key={m.id}
                onClick={() => setSelectedModelId(m.id)}
                className={`btn btn-sm ${selectedModelId === m.id ? "btn-primary" : "btn-ghost"}`}
              >
                {m.name}
              </button>
            ))}
          </div>
          {/* Angle badge */}
          {selectedAiModel?.primary_angle && (
            <div className="mt-2 flex items-center gap-2">
              <span className="badge badge-info text-xs">🎭 {selectedAiModel.primary_angle}</span>
              {selectedAiModel.angle_backstory && (
                <span className="text-xs text-[var(--text-muted)] italic truncate max-w-[300px]">{selectedAiModel.angle_backstory}</span>
              )}
            </div>
          )}
        </div>
      )}

      {/* Engine selector */}
      <div className="mb-6 grid gap-3 md:grid-cols-3">
        {ENGINES.map((engine) => (
          <button
            key={engine.id}
            onClick={() => selectEngine(engine.id)}
            className={`engine-card text-left ${selectedEngine === engine.id ? "engine-card-active" : ""}`}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[var(--text)]">{engine.name}</h3>
              <span className={`badge ${engine.status === "active" ? "badge-success" : "badge-warning"}`}>
                {engine.status === "active" ? "Активен" : "Нет ключа"}
              </span>
            </div>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">{engine.tagline}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {engine.strengths.map((s) => (
                <span key={s} className="rounded-full bg-[var(--bg-input)] px-2 py-0.5 text-[10px] text-[var(--text-muted)]">
                  {s}
                </span>
              ))}
            </div>
          </button>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_400px]">
        {/* Form */}
        <form onSubmit={handleSubmit} className="card space-y-6">
          {/* Mode */}
          <div>
            <p className="field-label">Режим генерации</p>
            <div className="mt-2 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={switchToTextMode}
                className={`engine-card text-left ${taskMode === "text2video" ? "engine-card-active" : ""}`}
              >
                <div className="flex items-center gap-2">
                  <Type size={16} />
                  <span className="font-medium text-[var(--text)]">Text to Video</span>
                </div>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">Только промпт</p>
              </button>
              <button
                type="button"
                onClick={switchToImageMode}
                className={`engine-card text-left ${taskMode === "image2video" ? "engine-card-active" : ""}`}
              >
                <div className="flex items-center gap-2">
                  <ImageIcon size={16} />
                  <span className="font-medium text-[var(--text)]">Image to Video</span>
                </div>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">Из изображения</p>
              </button>
            </div>
          </div>

          {/* Presets */}
          <div>
            <p className="field-label">Быстрые пресеты</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => applyPreset(p)}
                  className="btn btn-ghost btn-sm"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Prompt */}
          <div>
            <label className="field-label">Prompt</label>
            <textarea
              value={form.prompt}
              onChange={(e) => setForm((f) => ({ ...f, prompt: e.target.value }))}
              placeholder="Опишите сцену для генерации видео..."
              className="field-control mt-1"
              rows={4}
            />
            {/* Final prompt preview — shows appearance + angle prepend */}
            {selectedAiModel?.appearance && form.prompt.trim() && (
              <div className="mt-2 rounded-lg bg-[var(--bg-input)] p-3">
                <p className="text-xs font-medium text-[var(--accent)] mb-1">Финальный промпт (appearance{selectedAiModel?.primary_angle ? " + angle" : ""}):</p>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{finalPrompt}</p>
              </div>
            )}
          </div>

          {/* Core params */}
          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <label className="field-label">Модель</label>
              <select
                value={form.modelName}
                onChange={(e) => setForm((f) => ({ ...f, modelName: e.target.value }))}
                className="field-control mt-1"
              >
                {engineConfig.models.map((m) => (
                  <option key={m.value} value={m.value}>{m.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label">Длительность (сек)</label>
              <input
                type="number"
                min={3}
                max={15}
                value={form.duration}
                onChange={(e) => setForm((f) => ({ ...f, duration: Math.min(Math.max(Number(e.target.value || 5), 3), 15) }))}
                className="field-control mt-1"
              />
            </div>
            <div>
              <label className="field-label">Соотношение сторон</label>
              <select
                value={form.aspectRatio}
                onChange={(e) => setForm((f) => ({ ...f, aspectRatio: e.target.value as AspectRatio }))}
                className="field-control mt-1"
                disabled={taskMode === "image2video"}
              >
                <option value="16:9">16:9</option>
                <option value="9:16">9:16</option>
                <option value="1:1">1:1</option>
              </select>
            </div>
          </div>

          {/* Quick toggles */}
          <div className="flex flex-wrap gap-3">
            {[
              { key: "mode", label: form.mode === "pro" ? "PRO · 1080p" : "STD · 720p", toggle: () => setForm((f) => ({ ...f, mode: f.mode === "pro" ? "std" : "pro" })), active: form.mode === "pro" },
              { key: "sound", label: "Audio", toggle: () => setForm((f) => ({ ...f, sound: !f.sound })), active: form.sound },
              { key: "watermark", label: "Watermark", toggle: () => setForm((f) => ({ ...f, watermark: !f.watermark })), active: form.watermark },
            ].map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={t.toggle}
                className={`btn btn-sm ${t.active ? "btn-primary" : "btn-ghost"}`}
              >
                {t.active && <Check size={14} />} {t.label}
              </button>
            ))}
          </div>

          {/* Image upload for image2video */}
          {taskMode === "image2video" && (
            <div className="space-y-4">
              {/* Model photos selector */}
              {modelPhotos.length > 0 && (
                <div>
                  <button
                    type="button"
                    onClick={() => setShowModelPhotos(!showModelPhotos)}
                    className="btn btn-ghost btn-sm mb-2"
                  >
                    <ImageIcon size={14} /> Из фото модели ({modelPhotos.length})
                  </button>
                  {showModelPhotos && (
                    <div className="grid grid-cols-4 gap-2 rounded-xl bg-[var(--bg-input)] p-3">
                      {modelPhotos.map((url, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={async () => {
                            // Fetch image and convert to base64
                            try {
                              const res = await fetch(url);
                              const blob = await res.blob();
                              const reader = new FileReader();
                              reader.onload = () => {
                                const dataUrl = String(reader.result || "");
                                setStartFrame({
                                  value: sanitizeImageValue(dataUrl),
                                  previewUrl: dataUrl,
                                  label: `Model photo ${i + 1}`,
                                });
                                setShowModelPhotos(false);
                              };
                              reader.readAsDataURL(blob);
                            } catch {
                              // Try direct URL approach
                              setStartFrame({
                                value: url,
                                previewUrl: url,
                                label: `Model photo ${i + 1}`,
                              });
                              setShowModelPhotos(false);
                            }
                          }}
                          className="group relative overflow-hidden rounded-lg"
                        >
                          <img src={url} alt={`Photo ${i + 1}`} className="h-20 w-full rounded-lg object-cover transition group-hover:scale-105" />
                          <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition group-hover:opacity-100">
                            <span className="text-xs text-white font-medium">Выбрать</span>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              <div className="grid gap-4 md:grid-cols-2">
              <FrameUpload
                label="Starting Frame"
                frame={startFrame}
                onUpload={(f) => handleFrameUpload(setStartFrame, f)}
                onClear={() => setStartFrame(INITIAL_FRAME)}
              />
              <FrameUpload
                label="Ending Frame"
                frame={endFrame}
                onUpload={(f) => handleFrameUpload(setEndFrame, f)}
                onClear={() => setEndFrame(INITIAL_FRAME)}
              />
              </div>
            </div>
          )}

          {/* Advanced */}
          <button
            type="button"
            onClick={() => setShowAdvanced(!showAdvanced)}
            className="flex items-center gap-2 text-sm text-[var(--text-muted)] hover:text-[var(--text)]"
          >
            {showAdvanced ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            Расширенные настройки
          </button>

          {showAdvanced && (
            <div className="space-y-4 rounded-xl bg-[var(--bg-input)] p-4">
              <div>
                <label className="field-label">Negative Prompt</label>
                <textarea
                  value={form.negativePrompt}
                  onChange={(e) => setForm((f) => ({ ...f, negativePrompt: e.target.value }))}
                  placeholder="Чего избегать..."
                  className="field-control mt-1"
                  rows={2}
                />
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="field-label">Batch Count</label>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={form.batchCount}
                    onChange={(e) => setForm((f) => ({ ...f, batchCount: Math.min(Math.max(Number(e.target.value || 1), 1), 5) }))}
                    className="field-control mt-1"
                  />
                </div>
              </div>

              {/* Multi-shot */}
              {selectedEngine === "kling" && (
                <div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, multiShot: !f.multiShot }))}
                      className={`btn btn-sm ${form.multiShot ? "btn-primary" : "btn-ghost"}`}
                    >
                      <Layers size={14} /> Multi-shot
                    </button>
                    {form.multiShot && (
                      <span className="text-xs text-[var(--text-muted)]">
                        {totalShotDuration}/{form.duration}с
                      </span>
                    )}
                  </div>

                  {form.multiShot && (
                    <div className="mt-3 space-y-3">
                      {form.shots.map((shot, i) => (
                        <div key={i} className="grid grid-cols-[1fr_80px_40px] gap-2">
                          <input
                            value={shot.prompt}
                            onChange={(e) => {
                              const shots = [...form.shots];
                              shots[i] = { ...shots[i], prompt: e.target.value };
                              setForm((f) => ({ ...f, shots }));
                            }}
                            placeholder={`Шот ${i + 1}`}
                            className="field-control text-sm"
                          />
                          <input
                            type="number"
                            min={1}
                            max={10}
                            value={shot.duration}
                            onChange={(e) => {
                              const shots = [...form.shots];
                              shots[i] = { ...shots[i], duration: Number(e.target.value || 1) };
                              setForm((f) => ({ ...f, shots }));
                            }}
                            className="field-control text-sm"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const shots = form.shots.filter((_, j) => j !== i);
                              setForm((f) => ({ ...f, shots }));
                            }}
                            className="text-[var(--danger)] hover:opacity-70"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                      {form.shots.length < 6 && (
                        <button
                          type="button"
                          onClick={() => setForm((f) => ({ ...f, shots: [...f.shots, { prompt: "", duration: 1 }] }))}
                          className="btn btn-ghost btn-sm w-full"
                        >
                          + Добавить шот
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Errors / notices */}
          {error && (
            <div className="rounded-xl bg-[rgba(248,113,113,0.1)] p-3 text-sm text-[var(--danger)]">
              {error}
            </div>
          )}
          {notice && (
            <div className="rounded-xl bg-[rgba(52,211,153,0.1)] p-3 text-sm text-[var(--success)]">
              {notice}
            </div>
          )}

          {/* Submit */}
          <button
            type="submit"
            disabled={isSubmitting || engineConfig.status === "no_key"}
            className="btn btn-primary w-full py-3 text-base"
          >
            {isSubmitting ? (
              <>
                <Loader2 size={18} className="animate-spin" /> Отправка...
              </>
            ) : engineConfig.status === "no_key" ? (
              `${engineConfig.name} — API ключ не настроен`
            ) : (
              <>
                <Play size={18} /> Создать {form.batchCount > 1 ? `${form.batchCount} задач` : "задачу"} · {engineConfig.name}
              </>
            )}
          </button>
        </form>

        {/* Task queue */}
        <div className="space-y-4">
          <h3 className="text-sm font-medium uppercase tracking-[0.1em] text-[var(--text-muted)]">
            Очередь задач ({tasks.length})
          </h3>

          {tasks.length === 0 ? (
            <div className="card text-center">
              <p className="text-sm text-[var(--text-muted)]">Задач пока нет. Создайте первую генерацию.</p>
            </div>
          ) : (
            tasks.map((task) => {
              const st = statusLabel[task.taskStatus] || { text: task.taskStatus, class: "badge-info" };
              return (
                <div key={task.taskId} className="card">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-[var(--accent)]">{task.engine?.toUpperCase()}</span>
                      <span className={`badge ${st.class}`}>{st.text}</span>
                    </div>
                    <span className="text-xs text-[var(--text-muted)]">{formatDate(task.createdAt)}</span>
                  </div>

                  {task.prompt && (
                    <p className="mt-2 line-clamp-2 text-sm text-[var(--text-secondary)]">{task.prompt}</p>
                  )}

                  {task.taskStatus === "succeed" && task.videoUrl && (
                    <div className="mt-3">
                      <video
                        src={task.videoUrl}
                        controls
                        className="w-full rounded-lg"
                        preload="metadata"
                      />
                      <div className="mt-2 flex gap-2">
                        <a
                          href={task.videoUrl}
                          download
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-ghost btn-sm flex-1"
                        >
                          <Download size={14} /> Скачать
                        </a>
                        {task.generationId && (
                          <>
                            <button
                              onClick={() => handleApproveReject(task, "approved")}
                              className="btn btn-sm flex-1"
                              style={{ background: "rgba(52,211,153,0.15)", color: "var(--success)" }}
                            >
                              <ThumbsUp size={14} /> Одобрить
                            </button>
                            <button
                              onClick={() => handleApproveReject(task, "rejected")}
                              className="btn btn-sm flex-1"
                              style={{ background: "rgba(248,113,113,0.15)", color: "var(--danger)" }}
                            >
                              <ThumbsDown size={14} /> Отклонить
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  )}

                  {(task.taskStatus === "approved") && task.videoUrl && (
                    <div className="mt-3">
                      <video src={task.videoUrl} controls className="w-full rounded-lg" preload="metadata" />
                      <div className="mt-2 flex items-center gap-2">
                        <span className="badge badge-success">Одобрено ✓</span>
                        <a href={task.videoUrl} download target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm flex-1">
                          <Download size={14} /> Скачать
                        </a>
                        <button
                          onClick={() => openPublishDialog(task.generationId!, selectedModelId, task.prompt || "", task.taskId)}
                          className="btn btn-sm flex-1"
                          style={{ background: "rgba(96,165,250,0.15)", color: "var(--accent)" }}
                        >
                          <Send size={14} /> Опубликовано
                        </button>
                      </div>
                    </div>
                  )}

                  {(task.taskStatus === "rejected") && task.videoUrl && (
                    <div className="mt-3">
                      <video src={task.videoUrl} controls className="w-full rounded-lg opacity-50" preload="metadata" />
                      <div className="mt-2">
                        <span className="badge badge-danger">Отклонено</span>
                      </div>
                    </div>
                  )}

                  {(task.taskStatus === "published") && task.videoUrl && (
                    <div className="mt-3">
                      <video src={task.videoUrl} controls className="w-full rounded-lg" preload="metadata" />
                      <div className="mt-2 flex items-center gap-2">
                        <span className="badge badge-info">Опубликовано ✓</span>
                        <a href={task.videoUrl} download target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm flex-1">
                          <Download size={14} /> Скачать
                        </a>
                      </div>
                    </div>
                  )}

                  {task.taskStatus === "failed" && task.taskStatusMessage && (
                    <p className="mt-2 text-xs text-[var(--danger)]">{task.taskStatusMessage}</p>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
      </>
    );
  }

  // ────────────────── History Tab ──────────────────
  function HistoryTab() {
    return (
      <div>
        {/* Filters */}
        <div className="mb-6 flex flex-wrap gap-3">
          <div>
            <label className="field-label text-xs">Модель</label>
            <select
              value={historyFilter.model_id}
              onChange={(e) => setHistoryFilter((f) => ({ ...f, model_id: e.target.value }))}
              className="field-control mt-1 text-sm"
            >
              <option value="">Все модели</option>
              {aiModels.map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="field-label text-xs">Статус</label>
            <select
              value={historyFilter.status}
              onChange={(e) => setHistoryFilter((f) => ({ ...f, status: e.target.value }))}
              className="field-control mt-1 text-sm"
            >
              <option value="">Все статусы</option>
              <option value="generating">Генерация</option>
              <option value="completed">Готово</option>
              <option value="approved">Одобрено</option>
              <option value="published">Опубликовано</option>
              <option value="rejected">Отклонено</option>
              <option value="failed">Ошибка</option>
            </select>
          </div>
          <div>
            <label className="field-label text-xs">Движок</label>
            <select
              value={historyFilter.engine}
              onChange={(e) => setHistoryFilter((f) => ({ ...f, engine: e.target.value }))}
              className="field-control mt-1 text-sm"
            >
              <option value="">Все движки</option>
              <option value="kling">Kling</option>
              <option value="sora">Sora</option>
              <option value="seedance">Seedance</option>
            </select>
          </div>
          {(historyFilter.model_id || historyFilter.status || historyFilter.engine) && (
            <div className="flex items-end">
              <button
                onClick={() => setHistoryFilter({ model_id: "", status: "", engine: "" })}
                className="btn btn-ghost btn-sm"
              >
                <X size={14} /> Сбросить
              </button>
            </div>
          )}
          <div className="ml-auto flex items-end">
            <span className="text-sm text-[var(--text-muted)]">
              {historyTotal} {historyTotal === 1 ? "генерация" : "генераций"}
            </span>
          </div>
        </div>

        {/* History list */}
        {historyLoading ? (
          <div className="card text-center py-12">
            <Loader2 size={24} className="mx-auto animate-spin text-[var(--accent)]" />
            <p className="mt-2 text-sm text-[var(--text-muted)]">Загрузка...</p>
          </div>
        ) : historyItems.length === 0 ? (
          <div className="card text-center py-12">
            <History size={32} className="mx-auto text-[var(--text-muted)] opacity-50" />
            <p className="mt-2 text-sm text-[var(--text-muted)]">
              {historyFilter.model_id || historyFilter.status || historyFilter.engine
                ? "Нет генераций с такими фильтрами"
                : "История генераций пуста. Создайте первое видео!"}
            </p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {historyItems.map((gen) => {
              const st = generationStatusLabel[gen.status] || { text: gen.status, class: "badge-info" };
              return (
                <div key={gen.id} className="card">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-[var(--accent)]">{gen.engine?.toUpperCase()}</span>
                      <span className={`badge ${st.class}`}>{st.text}</span>
                    </div>
                    <span className="text-xs text-[var(--text-muted)]">{formatDate(gen.created_at)}</span>
                  </div>

                  {gen.model_name && (
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <User size={12} className="text-[var(--text-muted)]" />
                      <span className="text-xs text-[var(--text-secondary)]">{gen.model_name}</span>
                    </div>
                  )}

                  {gen.prompt && (
                    <p className="mt-2 line-clamp-2 text-sm text-[var(--text-secondary)]">{gen.prompt}</p>
                  )}

                  {gen.video_url && (
                    <div className="mt-3">
                      <video
                        src={gen.video_url}
                        controls
                        className={`w-full rounded-lg ${gen.status === "rejected" ? "opacity-50" : ""}`}
                        preload="metadata"
                      />
                    </div>
                  )}

                  <div className="mt-3 flex gap-2">
                    {gen.video_url && (
                      <a
                        href={gen.video_url}
                        download
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-ghost btn-sm flex-1"
                      >
                        <Download size={14} /> Скачать
                      </a>
                    )}
                    {gen.status === "completed" && (
                      <>
                        <button
                          onClick={() => handleHistoryAction(gen, "approved")}
                          className="btn btn-sm flex-1"
                          style={{ background: "rgba(52,211,153,0.15)", color: "var(--success)" }}
                        >
                          <ThumbsUp size={14} /> Одобрить
                        </button>
                        <button
                          onClick={() => handleHistoryAction(gen, "rejected")}
                          className="btn btn-sm flex-1"
                          style={{ background: "rgba(248,113,113,0.15)", color: "var(--danger)" }}
                        >
                          <ThumbsDown size={14} /> Отклонить
                        </button>
                      </>
                    )}
                    {gen.status === "approved" && (
                      <button
                        onClick={() => openPublishDialog(gen.id, gen.model_id || "", gen.prompt, undefined)}
                        className="btn btn-sm flex-1"
                        style={{ background: "rgba(96,165,250,0.15)", color: "var(--accent)" }}
                      >
                        <Send size={14} /> Опубликовано
                      </button>
                    )}
                  </div>

                  {gen.status_msg && gen.status === "failed" && (
                    <p className="mt-2 text-xs text-[var(--danger)]">{gen.status_msg}</p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }
}

// ── Frame upload component ──
function FrameUpload({
  label,
  frame,
  onUpload,
  onClear,
}: {
  label: string;
  frame: FrameInputState;
  onUpload: (file: File | null) => void;
  onClear: () => void;
}) {
  return (
    <div>
      <p className="field-label">{label}</p>
      {frame.previewUrl ? (
        <div className="relative mt-1">
          <img src={frame.previewUrl} alt={label} className="h-32 w-full rounded-lg object-cover" />
          <button
            type="button"
            onClick={onClear}
            className="absolute right-2 top-2 rounded-full bg-black/60 p-1 text-white hover:bg-black/80"
          >
            ×
          </button>
          <p className="mt-1 text-xs text-[var(--text-muted)]">{frame.label}</p>
        </div>
      ) : (
        <label className="mt-1 flex h-32 cursor-pointer items-center justify-center rounded-xl border-2 border-dashed border-[var(--border)] bg-[var(--bg-input)] text-sm text-[var(--text-muted)] hover:border-[var(--accent)]">
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => onUpload(e.target.files?.[0] ?? null)}
          />
          Загрузить изображение
        </label>
      )}
    </div>
  );
}
