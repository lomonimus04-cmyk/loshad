"use client";

import {
  startTransition,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from "react";

type TaskType = "text2video" | "image2video";
type QualityMode = "std" | "pro";
type AspectRatio = "16:9" | "9:16" | "1:1";

type ShotDraft = {
  prompt: string;
  duration: number;
};

type FrameInputState = {
  value: string;
  previewUrl: string;
  label: string;
};

type StudioTask = {
  taskId: string;
  taskType: TaskType;
  taskStatus: string;
  taskStatusMessage?: string;
  createdAt: number;
  updatedAt: number;
  externalTaskId?: string;
  duration?: number;
  videoUrl?: string;
  watermarkUrl?: string;
  finalUnitDeduction?: string;
  resultDuration?: string;
  watermarkEnabled?: boolean;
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

type PromptPreset = {
  label: string;
  prompt: string;
  negativePrompt: string;
  duration: number;
  aspectRatio: AspectRatio;
  sound: boolean;
};

const INITIAL_FORM: FormState = {
  modelName: "kling-v3",
  prompt:
    "Кинематографичный handheld-кадр: певица выходит на мокрую сцену, в лужах отражается неон, реалистичное движение, естественная атмосфера зала.",
  negativePrompt: "blurry, oversaturated, deformed hands, extra limbs, low detail",
  duration: 5,
  mode: "pro",
  aspectRatio: "16:9",
  sound: true,
  multiShot: false,
  shots: [
    { prompt: "Общий план ночной улицы с мягким неоновым светом.", duration: 2 },
    { prompt: "Средний план персонажа, который уверенно идет в камеру.", duration: 2 },
    { prompt: "Финальный плавный наезд камеры с бликами на мокром асфальте.", duration: 1 },
  ],
  batchCount: 1,
  watermark: false,
};

const INITIAL_FRAME: FrameInputState = {
  value: "",
  previewUrl: "",
  label: "",
};

const MODEL_OPTIONS = [
  { value: "kling-v3", label: "Kling V3", note: "Актуальная 3.0 модель" },
  { value: "kling-v2-6", label: "Kling V2.6", note: "Надежная предыдущая версия" },
  { value: "kling-v2-5-turbo", label: "Kling V2.5 Turbo", note: "Более быстрый режим" },
  { value: "kling-v2-1-master", label: "Kling V2.1 Master", note: "Старый премиум-вариант" },
  { value: "kling-v1-6", label: "Kling V1.6", note: "Для совместимости" },
];

const OFFICIAL_V3_PRICING = {
  text2video: {
    std: { off: 0.084, on: 0.112 },
    pro: { off: 0.112, on: 0.14 },
  },
  image2video: {
    std: { off: 0.126 },
    pro: { off: 0.168 },
  },
} as const;

const PROMPT_PRESETS: PromptPreset[] = [
  {
    label: "Кино",
    prompt:
      "Кинематографичный handheld-кадр: певица выходит на мокрую сцену, в лужах отражается неон, реалистичное движение, естественная атмосфера зала.",
    negativePrompt: "blurry, oversaturated, deformed hands, extra limbs, low detail",
    duration: 5,
    aspectRatio: "16:9",
    sound: true,
  },
  {
    label: "Продукт",
    prompt:
      "Премиальный рекламный кадр: дорогие часы медленно вращаются на каменном постаменте, мягкий студийный свет, чистые отражения, высокая детализация.",
    negativePrompt: "cheap materials, dust, blur, distorted geometry, low detail",
    duration: 5,
    aspectRatio: "1:1",
    sound: false,
  },
  {
    label: "Вертикалка",
    prompt:
      "Вертикальный lifestyle-видео-кадр: стильный человек заходит в современное кафе, плавное движение камеры, аккуратные жесты, натуральная атмосфера.",
    negativePrompt: "blurry face, jittery motion, low resolution, warped limbs",
    duration: 6,
    aspectRatio: "9:16",
    sound: true,
  },
];

function formatMoney(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 3,
  }).format(value);
}

function formatDate(timestamp: number) {
  if (!timestamp) {
    return "только что";
  }

  return new Intl.DateTimeFormat("ru-RU", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(timestamp);
}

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

function StatPill({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-full border border-[var(--line)] bg-white/70 px-4 py-2 text-sm backdrop-blur-sm">
      <span className="text-[var(--muted)]">{label}</span>
      <span className="ml-2 font-medium text-[var(--ink)]">{value}</span>
    </div>
  );
}

function SectionHint({ children }: { children: React.ReactNode }) {
  return <p className="text-sm leading-6 text-[var(--muted)]">{children}</p>;
}

export function KlingStudio() {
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

  const activeTasks = tasks.filter((task) => ["submitted", "processing"].includes(task.taskStatus));
  const totalShotDuration = form.shots.reduce((sum, shot) => sum + Number(shot.duration || 0), 0);

  const currentPricing = useMemo(() => {
    if (form.modelName !== "kling-v3") {
      return null;
    }

    if (taskMode === "text2video") {
      const rate = OFFICIAL_V3_PRICING.text2video[form.mode][form.sound ? "on" : "off"];
      return {
        rate,
        total: rate * form.duration * form.batchCount,
        note: "Официальная опубликованная цена Kling V3 для text-to-video.",
      };
    }

    if (form.sound) {
      return {
        rate: null,
        total: null,
        note: "Для image-to-video с аудио у Kling нет отдельной публичной таблицы цены.",
      };
    }

    const rate = OFFICIAL_V3_PRICING.image2video[form.mode].off;
    return {
      rate,
      total: rate * form.duration * form.batchCount,
      note: "Официальная опубликованная цена Kling V3 для image-to-video без аудио.",
    };
  }, [form.batchCount, form.duration, form.mode, form.modelName, form.sound, taskMode]);

  const refreshPendingTasks = useEffectEvent(async () => {
    const pendingTasks = tasks.filter((task) => ["submitted", "processing"].includes(task.taskStatus));

    if (!pendingTasks.length || pollingRef.current) {
      return;
    }

    pollingRef.current = true;

    try {
      const updates = await Promise.all(
        pendingTasks.map(async (task) => {
          const response = await fetch(`/api/kling/tasks/${task.taskId}?type=${task.taskType}`, {
            cache: "no-store",
          });
          const payload = (await response.json()) as { message?: string; task?: StudioTask };

          if (!response.ok || !payload.task) {
            throw new Error(payload.message || `Не удалось обновить задачу ${task.taskId}`);
          }

          return payload.task;
        }),
      );

      startTransition(() => {
        setTasks((current) =>
          current.map((task) => updates.find((update) => update.taskId === task.taskId) ?? task),
        );
      });
    } catch (pollError) {
      setError(pollError instanceof Error ? pollError.message : "Не удалось обновить статус.");
    } finally {
      pollingRef.current = false;
    }
  });

  useEffect(() => {
    if (!activeTasks.length) {
      return;
    }

    void refreshPendingTasks();
    const interval = window.setInterval(() => {
      void refreshPendingTasks();
    }, 8000);

    return () => window.clearInterval(interval);
  }, [activeTasks.length, refreshPendingTasks, tasks]);

  const setFrameFromText = (
    setter: React.Dispatch<React.SetStateAction<FrameInputState>>,
    label: string,
    value: string,
  ) => {
    setter({
      value: sanitizeImageValue(value),
      previewUrl: value.startsWith("http") ? value : "",
      label,
    });
    setTaskMode("image2video");
  };

  const handleFrameUpload = async (
    setter: React.Dispatch<React.SetStateAction<FrameInputState>>,
    file: File | null,
  ) => {
    if (!file) {
      return;
    }

    const base64 = await fileToBase64(file);
    setter({
      value: base64.raw,
      previewUrl: base64.previewUrl,
      label: file.name,
    });
    setTaskMode("image2video");
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setNotice("");

    if (form.multiShot && totalShotDuration !== form.duration) {
      setError("Сумма длительностей всех шотов должна совпадать с общей длительностью видео.");
      return;
    }

    if (taskMode === "image2video" && !startFrame.value && !endFrame.value) {
      setError("Для режима image-to-video добавь хотя бы starting frame или ending frame.");
      return;
    }

    if (taskMode === "text2video" && !form.multiShot && !form.prompt.trim()) {
      setError("Для text-to-video нужен prompt.");
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await fetch("/api/kling/tasks", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...form,
          image: taskMode === "image2video" ? startFrame.value || undefined : undefined,
          imageTail: taskMode === "image2video" ? endFrame.value || undefined : undefined,
        }),
      });

      const payload = (await response.json()) as { message?: string; tasks?: StudioTask[] };

      if (!response.ok || !payload.tasks) {
        throw new Error(payload.message || "Не удалось создать задачу Kling.");
      }

      const createdTasks = payload.tasks;

      startTransition(() => {
        setTasks((current) => [...createdTasks, ...current]);
      });

      setNotice(
        createdTasks.length > 1
          ? `Отправлено задач: ${createdTasks.length}.`
          : "Задача отправлена в Kling.",
      );
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Ошибка отправки задачи.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const applyPreset = (preset: PromptPreset) => {
    setForm((current) => ({
      ...current,
      prompt: preset.prompt,
      negativePrompt: preset.negativePrompt,
      duration: preset.duration,
      aspectRatio: preset.aspectRatio,
      sound: preset.sound,
      multiShot: false,
    }));
  };

  const switchToTextMode = () => {
    setTaskMode("text2video");
    setStartFrame(INITIAL_FRAME);
    setEndFrame(INITIAL_FRAME);
    setNotice("Включен режим text-to-video.");
    setError("");
  };

  const switchToImageMode = () => {
    setTaskMode("image2video");
    setNotice("Включен режим image-to-video. Теперь можно добавить starting frame.");
    setError("");
  };

  const resetAll = () => {
    setTaskMode("text2video");
    setForm(INITIAL_FORM);
    setStartFrame(INITIAL_FRAME);
    setEndFrame(INITIAL_FRAME);
    setError("");
    setNotice("");
    setShowAdvanced(false);
  };

  const estimatedOutput = `${form.duration}с · ${form.mode === "pro" ? "1080p" : "720p"}${
    form.sound ? " · аудио вкл" : " · аудио выкл"
  }`;

  const submitLabel = isSubmitting
    ? "Отправка..."
    : form.batchCount > 1
      ? `Создать ${form.batchCount} задач`
      : "Создать задачу";

  return (
    <div className="relative overflow-hidden">
      <div className="aurora aurora-left" />
      <div className="aurora aurora-right" />

      <main className="relative z-10 mx-auto flex min-h-screen w-full max-w-[1760px] flex-col gap-10 px-4 py-6 md:px-8 xl:px-12 2xl:px-20">
        <section className="glass-panel relative overflow-hidden rounded-[32px] px-6 py-7 md:px-8 md:py-8 xl:px-10">
          <div className="dot-grid absolute inset-0 opacity-35" />
          <div className="relative grid gap-8 xl:grid-cols-[minmax(0,1.3fr)_380px] xl:items-start">
            <div className="space-y-6">
              <span className="inline-flex rounded-full border border-[var(--line)] bg-white/80 px-3 py-1 text-xs uppercase tracking-[0.28em] text-[var(--accent-strong)]">
                Локальная студия Kling
              </span>
              <div className="space-y-4">
                <h1 className="max-w-4xl text-4xl font-semibold leading-tight tracking-[-0.04em] text-[var(--ink)] md:text-5xl 2xl:text-6xl">
                  Официальный Kling API в локальном интерфейсе, которым реально удобно пользоваться.
                </h1>
                <p className="max-w-3xl text-base leading-7 text-[var(--muted)] md:text-lg">
                  Здесь есть явный выбор режима, starting frame, ending frame, prompt, multiple shot, native audio,
                  качество, batch и очередь задач. Секретный ключ остается только на сервере.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <StatPill label="API" value="Official Kling" />
                <StatPill label="Регион" value="Singapore" />
                <StatPill label="Режим" value={taskMode === "text2video" ? "Text to video" : "Image to video"} />
                <StatPill label="Активных задач" value={String(activeTasks.length)} />
              </div>
            </div>

            <aside className="rounded-[28px] border border-[var(--line)] bg-[var(--paper-strong)]/90 p-5 shadow-[0_24px_80px_rgba(38,24,18,0.08)] xl:sticky xl:top-8">
              <p className="text-sm uppercase tracking-[0.22em] text-[var(--muted)]">Оценка стоимости</p>
              <p className="mt-3 text-3xl font-semibold tracking-[-0.04em] text-[var(--ink)]">
                {currentPricing?.total != null ? formatMoney(currentPricing.total) : "Зависит от режима"}
              </p>
              <p className="mt-2 text-sm leading-6 text-[var(--muted)]">{currentPricing?.note}</p>
              <div className="mt-5 grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-2xl border border-[var(--line)] bg-white/80 p-4">
                  <p className="text-[var(--muted)]">Цена / сек</p>
                  <p className="mt-1 text-xl font-semibold text-[var(--ink)]">
                    {currentPricing?.rate != null ? formatMoney(currentPricing.rate) : "n/a"}
                  </p>
                </div>
                <div className="rounded-2xl border border-[var(--line)] bg-white/80 p-4">
                  <p className="text-[var(--muted)]">Batch</p>
                  <p className="mt-1 text-xl font-semibold text-[var(--ink)]">{form.batchCount}x</p>
                </div>
              </div>
              <div className="mt-4 rounded-2xl border border-dashed border-[var(--line)] bg-white/75 p-4 text-sm leading-6 text-[var(--muted)]">
                Положи `KLING_ACCESS_KEY` и `KLING_SECRET_KEY` в `.env.local`. Браузер их не увидит.
              </div>
            </aside>
          </div>
        </section>

        <section className="grid gap-8 xl:grid-cols-[minmax(0,1.18fr)_minmax(360px,0.82fr)] 2xl:grid-cols-[minmax(0,1.24fr)_minmax(400px,0.76fr)]">
          <form onSubmit={handleSubmit} className="glass-panel rounded-[32px] px-6 py-7 md:px-8 md:py-8 xl:px-10">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl font-semibold tracking-[-0.03em] text-[var(--ink)]">Создание видео</h2>
                <p className="mt-1 text-sm text-[var(--muted)]">Сначала выбираешь режим, потом заполняешь только нужные поля.</p>
              </div>
              <button
                type="button"
                onClick={resetAll}
                className="rounded-full border border-[var(--line)] px-4 py-2 text-sm text-[var(--ink)] transition hover:bg-white/80"
              >
                Сбросить
              </button>
            </div>

            <div className="mt-8 grid gap-6">
              <section className="grid gap-3">
                <div>
                  <h3 className="text-lg font-semibold text-[var(--ink)]">1. С чего начинаем</h3>
                  <SectionHint>
                    Здесь режим выбирается явно. Кнопки действительно переключают сценарий работы, а не просто меняют цвет.
                  </SectionHint>
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  <button
                    type="button"
                    onClick={switchToTextMode}
                    className={`mode-card ${taskMode === "text2video" ? "mode-card-active" : "mode-card-idle"}`}
                  >
                    <span className="text-base font-semibold text-[var(--ink)]">Text to video</span>
                    <span className="mt-2 text-sm leading-6 text-[var(--muted)]">
                      Если у тебя только идея и prompt, этого режима достаточно.
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={switchToImageMode}
                    className={`mode-card ${taskMode === "image2video" ? "mode-card-active" : "mode-card-idle"}`}
                  >
                    <span className="text-base font-semibold text-[var(--ink)]">Image to video</span>
                    <span className="mt-2 text-sm leading-6 text-[var(--muted)]">
                      Если у тебя уже есть starting frame или нужна привязка к конкретному кадру.
                    </span>
                  </button>
                </div>
              </section>

              <section className="grid gap-3">
                <div>
                  <h3 className="text-lg font-semibold text-[var(--ink)]">2. Быстрый старт</h3>
                  <SectionHint>Шаблоны просто подставляют хороший стартовый prompt и несколько безопасных параметров.</SectionHint>
                </div>
                <div className="flex flex-wrap gap-3">
                  {PROMPT_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => applyPreset(preset)}
                      className="rounded-full border border-[var(--line)] bg-white/80 px-4 py-2 text-sm text-[var(--ink)] transition hover:border-[var(--accent-strong)] hover:bg-white"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </section>

              <section className="grid gap-4 rounded-[28px] border border-[var(--line)] bg-white/55 p-4 md:p-5">
                <div>
                  <h3 className="text-lg font-semibold text-[var(--ink)]">3. Основные параметры</h3>
                  <SectionHint>Это блок, который ты чаще всего реально меняешь перед генерацией.</SectionHint>
                </div>

                <div className="grid gap-4 md:grid-cols-3">
                  <label className="field-shell">
                    <span className="field-label">Качество</span>
                    <select
                      value={form.mode}
                      onChange={(event) => setForm((current) => ({ ...current, mode: event.target.value as QualityMode }))}
                      className="field-control"
                    >
                      <option value="std">std · 720p</option>
                      <option value="pro">pro · 1080p</option>
                    </select>
                  </label>

                  <label className="field-shell">
                    <span className="field-label">Длительность</span>
                    <input
                      type="number"
                      min={3}
                      max={15}
                      value={form.duration}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          duration: Math.min(Math.max(Number(event.target.value || 5), 3), 15),
                        }))
                      }
                      className="field-control"
                    />
                  </label>

                  <label className="field-shell">
                    <span className="field-label">Соотношение сторон</span>
                    <select
                      value={form.aspectRatio}
                      onChange={(event) => setForm((current) => ({ ...current, aspectRatio: event.target.value as AspectRatio }))}
                      className="field-control"
                      disabled={taskMode === "image2video"}
                    >
                      <option value="16:9">16:9</option>
                      <option value="9:16">9:16</option>
                      <option value="1:1">1:1</option>
                    </select>
                  </label>
                </div>

                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {[
                    {
                      key: "sound",
                      title: "Native audio",
                      description: "Генерировать звук вместе с видео, если режим это поддерживает.",
                      value: form.sound,
                      onToggle: () => setForm((current) => ({ ...current, sound: !current.sound })),
                    },
                    {
                      key: "multiShot",
                      title: "Multiple shot",
                      description: "Разбить ролик на несколько сцен с разными prompt внутри одной задачи.",
                      value: form.multiShot,
                      onToggle: () => setForm((current) => ({ ...current, multiShot: !current.multiShot })),
                    },
                    {
                      key: "watermark",
                      title: "Watermark result",
                      description: "Также запросить у Kling вариант с водяным знаком, если он доступен.",
                      value: form.watermark,
                      onToggle: () => setForm((current) => ({ ...current, watermark: !current.watermark })),
                    },
                  ].map((toggle) => (
                    <button
                      key={toggle.key}
                      type="button"
                      onClick={toggle.onToggle}
                      className={`flex items-start justify-between gap-3 rounded-[22px] border px-4 py-4 text-left transition ${
                        toggle.value
                          ? "border-[var(--accent-strong)] bg-[var(--accent-soft)] text-[var(--ink)]"
                          : "border-[var(--line)] bg-white/80 text-[var(--muted)] hover:bg-white"
                      }`}
                    >
                      <span>
                        <span className="block text-sm font-medium">{toggle.title}</span>
                        <span className="mt-1 block text-xs leading-5 opacity-80">{toggle.description}</span>
                      </span>
                      <span className="rounded-full border border-current/15 px-3 py-1 text-xs uppercase tracking-[0.18em]">
                        {toggle.value ? "On" : "Off"}
                      </span>
                    </button>
                  ))}
                </div>
              </section>

              <section className="grid gap-4 rounded-[28px] border border-[var(--line)] bg-white/55 p-4 md:p-5">
                <div>
                  <h3 className="text-lg font-semibold text-[var(--ink)]">4. Starting / ending frame</h3>
                  <SectionHint>
                    Для text-to-video этот блок можно игнорировать. Для image-to-video достаточно добавить starting frame.
                  </SectionHint>
                </div>

                <div className="grid gap-4 xl:grid-cols-2">
                  <div className="rounded-[26px] border border-[var(--line)] bg-white/75 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium text-[var(--ink)]">Starting frame</p>
                        <p className="text-xs text-[var(--muted)]">URL или локальный файл. Локальный файл автоматически переводится в raw base64.</p>
                      </div>
                      {startFrame.label ? <span className="text-xs text-[var(--muted)]">{startFrame.label}</span> : null}
                    </div>
                    <input
                      type="text"
                      value={startFrame.previewUrl.startsWith("http") ? startFrame.previewUrl : startFrame.value}
                      onChange={(event) => setFrameFromText(setStartFrame, "manual", event.target.value)}
                      placeholder="https://... или raw base64"
                      className="field-control mt-4"
                    />
                    <div className="mt-3 flex items-center gap-3">
                      <label className="rounded-full border border-[var(--line)] px-4 py-2 text-sm text-[var(--ink)] transition hover:bg-[var(--paper)]">
                        Загрузить изображение
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/jpg"
                          className="hidden"
                          onChange={(event) => {
                            void handleFrameUpload(setStartFrame, event.target.files?.[0] ?? null);
                          }}
                        />
                      </label>
                      {startFrame.value ? (
                        <button
                          type="button"
                          onClick={() => setStartFrame(INITIAL_FRAME)}
                          className="text-sm text-[var(--muted)] underline-offset-4 hover:underline"
                        >
                          Очистить
                        </button>
                      ) : null}
                    </div>
                    {startFrame.previewUrl ? (
                      <img
                        src={startFrame.previewUrl}
                        alt="Starting frame preview"
                        className="mt-4 h-48 w-full rounded-[20px] object-cover"
                      />
                    ) : null}
                  </div>

                  <div className="rounded-[26px] border border-[var(--line)] bg-white/75 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium text-[var(--ink)]">Ending frame</p>
                        <p className="text-xs text-[var(--muted)]">Опционально. Полезно, если хочешь точнее зафиксировать конец ролика.</p>
                      </div>
                      {endFrame.label ? <span className="text-xs text-[var(--muted)]">{endFrame.label}</span> : null}
                    </div>
                    <input
                      type="text"
                      value={endFrame.previewUrl.startsWith("http") ? endFrame.previewUrl : endFrame.value}
                      onChange={(event) => setFrameFromText(setEndFrame, "manual", event.target.value)}
                      placeholder="https://... или raw base64"
                      className="field-control mt-4"
                    />
                    <div className="mt-3 flex items-center gap-3">
                      <label className="rounded-full border border-[var(--line)] px-4 py-2 text-sm text-[var(--ink)] transition hover:bg-[var(--paper)]">
                        Загрузить изображение
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/jpg"
                          className="hidden"
                          onChange={(event) => {
                            void handleFrameUpload(setEndFrame, event.target.files?.[0] ?? null);
                          }}
                        />
                      </label>
                      {endFrame.value ? (
                        <button
                          type="button"
                          onClick={() => setEndFrame(INITIAL_FRAME)}
                          className="text-sm text-[var(--muted)] underline-offset-4 hover:underline"
                        >
                          Очистить
                        </button>
                      ) : null}
                    </div>
                    {endFrame.previewUrl ? (
                      <img
                        src={endFrame.previewUrl}
                        alt="Ending frame preview"
                        className="mt-4 h-48 w-full rounded-[20px] object-cover"
                      />
                    ) : null}
                  </div>
                </div>
              </section>

              <section className="grid gap-4 rounded-[28px] border border-[var(--line)] bg-white/55 p-4 md:p-5">
                <div>
                  <h3 className="text-lg font-semibold text-[var(--ink)]">5. Что должно происходить в кадре</h3>
                  <SectionHint>
                    Для single-shot просто опиши сцену и движение. Для multi-shot задай короткие prompts для каждой части.
                  </SectionHint>
                </div>

                {!form.multiShot ? (
                  <label className="field-shell">
                    <span className="field-label">Prompt</span>
                    <textarea
                      rows={6}
                      value={form.prompt}
                      onChange={(event) => setForm((current) => ({ ...current, prompt: event.target.value }))}
                      className="field-control min-h-40 resize-y"
                      placeholder="Опиши сцену, движение камеры, атмосферу и детали, которые важны для результата."
                    />
                  </label>
                ) : (
                  <div className="rounded-[26px] border border-[var(--line)] bg-white/75 p-4">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-medium text-[var(--ink)]">Лента шотов</p>
                        <p className="text-xs text-[var(--muted)]">До 6 шотов. Сумма длительностей должна совпадать с общей длительностью ролика.</p>
                      </div>
                      <div className="text-sm text-[var(--muted)]">{totalShotDuration}с / {form.duration}с</div>
                    </div>

                    <div className="mt-4 grid gap-3">
                      {form.shots.map((shot, index) => (
                        <div key={`${index + 1}-${shot.prompt.slice(0, 12)}`} className="rounded-[22px] border border-[var(--line)] bg-[var(--paper)]/80 p-4">
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-medium text-[var(--ink)]">Шот {index + 1}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setForm((current) => ({
                                  ...current,
                                  shots: current.shots.filter((_, shotIndex) => shotIndex !== index),
                                }))
                              }
                              className="text-xs uppercase tracking-[0.18em] text-[var(--muted)] hover:text-[var(--ink)]"
                            >
                              Удалить
                            </button>
                          </div>
                          <textarea
                            rows={3}
                            value={shot.prompt}
                            onChange={(event) =>
                              setForm((current) => ({
                                ...current,
                                shots: current.shots.map((currentShot, shotIndex) =>
                                  shotIndex === index
                                    ? { ...currentShot, prompt: event.target.value }
                                    : currentShot,
                                ),
                              }))
                            }
                            className="field-control mt-3 min-h-28 resize-y"
                          />
                          <input
                            type="number"
                            min={1}
                            max={15}
                            value={shot.duration}
                            onChange={(event) =>
                              setForm((current) => ({
                                ...current,
                                shots: current.shots.map((currentShot, shotIndex) =>
                                  shotIndex === index
                                    ? {
                                        ...currentShot,
                                        duration: Math.min(Math.max(Number(event.target.value || 1), 1), 15),
                                      }
                                    : currentShot,
                                ),
                              }))
                            }
                            className="field-control mt-3 max-w-32"
                          />
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      disabled={form.shots.length >= 6}
                      onClick={() =>
                        setForm((current) => ({
                          ...current,
                          shots: [...current.shots, { prompt: "", duration: 1 }],
                        }))
                      }
                      className="mt-4 rounded-full border border-[var(--line)] px-4 py-2 text-sm text-[var(--ink)] transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      Добавить шот
                    </button>
                  </div>
                )}

                <label className="field-shell">
                  <span className="field-label">Negative prompt</span>
                  <textarea
                    rows={3}
                    value={form.negativePrompt}
                    onChange={(event) => setForm((current) => ({ ...current, negativePrompt: event.target.value }))}
                    className="field-control min-h-24 resize-y"
                    placeholder="Опционально. Например: blur, low quality, deformed hands, artifacts."
                  />
                </label>
              </section>

              <section className="rounded-[28px] border border-[var(--line)] bg-[var(--paper)]/60 p-4 md:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-semibold text-[var(--ink)]">6. Продвинутые настройки</h3>
                    <SectionHint>Спрятаны отдельно, чтобы основной экран не выглядел перегруженным.</SectionHint>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAdvanced((current) => !current)}
                    className="rounded-full border border-[var(--line)] bg-white/75 px-4 py-2 text-sm text-[var(--ink)] transition hover:bg-white"
                  >
                    {showAdvanced ? "Скрыть" : "Показать"}
                  </button>
                </div>

                {showAdvanced ? (
                  <div className="mt-4 grid gap-4 md:grid-cols-2">
                    <label className="field-shell">
                      <span className="field-label">Модель</span>
                      <select
                        value={form.modelName}
                        onChange={(event) => setForm((current) => ({ ...current, modelName: event.target.value }))}
                        className="field-control"
                      >
                        {MODEL_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label} · {option.note}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="field-shell">
                      <span className="field-label">Batch count</span>
                      <input
                        type="number"
                        min={1}
                        max={5}
                        value={form.batchCount}
                        onChange={(event) =>
                          setForm((current) => ({
                            ...current,
                            batchCount: Math.min(Math.max(Number(event.target.value || 1), 1), 5),
                          }))
                        }
                        className="field-control"
                      />
                    </label>
                  </div>
                ) : null}
              </section>

              {error ? (
                <div className="rounded-[22px] border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>
              ) : null}
              {notice ? (
                <div className="rounded-[22px] border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{notice}</div>
              ) : null}

              <section className="rounded-[28px] border border-[var(--line)] bg-white/80 p-4 md:p-5">
                <div className="grid gap-4 md:grid-cols-[1fr_auto] md:items-center">
                  <div className="grid gap-2">
                    <p className="text-sm uppercase tracking-[0.2em] text-[var(--muted)]">Готово к отправке</p>
                    <h3 className="text-2xl font-semibold tracking-[-0.03em] text-[var(--ink)]">
                      {taskMode === "text2video" ? "Text to video" : "Image to video"} · {estimatedOutput}
                    </h3>
                    <p className="text-sm leading-6 text-[var(--muted)]">
                      {form.multiShot
                        ? `Настроено шотов: ${form.shots.length}.`
                        : "Обычный single-prompt режим."} {currentPricing?.total != null ? `Оценка: ${formatMoney(currentPricing.total)}.` : currentPricing?.note}
                    </p>
                  </div>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="rounded-full bg-[var(--ink)] px-6 py-3 text-sm font-medium text-white transition hover:bg-[var(--ink-soft)] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {submitLabel}
                  </button>
                </div>
                <p className="mt-3 text-sm text-[var(--muted)]">
                  Endpoint: {taskMode === "text2video" ? "/v1/videos/text2video" : "/v1/videos/image2video"}
                </p>
              </section>
            </div>
          </form>

          <div className="grid gap-8 xl:content-start">
            <section className="glass-panel rounded-[32px] px-6 py-7 md:px-8 md:py-8 xl:sticky xl:top-8">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-semibold tracking-[-0.03em] text-[var(--ink)]">Очередь задач</h2>
                  <p className="mt-1 text-sm text-[var(--muted)]">Статусы обновляются автоматически каждые 8 секунд.</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void refreshPendingTasks();
                  }}
                  className="rounded-full border border-[var(--line)] px-4 py-2 text-sm text-[var(--ink)] transition hover:bg-white/80"
                >
                  Обновить
                </button>
              </div>

              <div className="mt-6 grid gap-4">
                {tasks.length === 0 ? (
                  <div className="rounded-[24px] border border-dashed border-[var(--line)] bg-white/60 p-6 text-sm leading-6 text-[var(--muted)]">
                    Пока задач нет. Отправь первую генерацию, и здесь появятся статусы, списание юнитов и ссылка на готовое видео.
                  </div>
                ) : (
                  tasks.map((task) => (
                    <article key={task.taskId} className="rounded-[24px] border border-[var(--line)] bg-white/75 p-4 shadow-[0_12px_40px_rgba(22,16,12,0.05)]">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap gap-2">
                            <span className="rounded-full bg-[var(--paper)] px-3 py-1 text-xs uppercase tracking-[0.18em] text-[var(--muted)]">
                              {task.taskType}
                            </span>
                            <span className={`rounded-full px-3 py-1 text-xs uppercase tracking-[0.18em] ${
                              task.taskStatus === "succeed"
                                ? "bg-emerald-100 text-emerald-700"
                                : task.taskStatus === "failed"
                                  ? "bg-rose-100 text-rose-700"
                                  : "bg-amber-100 text-amber-700"
                            }`}>
                              {task.taskStatus}
                            </span>
                          </div>
                          <p className="mt-3 font-mono text-xs break-all text-[var(--muted)]">{task.taskId}</p>
                        </div>
                        <div className="text-right text-sm text-[var(--muted)]">
                          <p>{formatDate(task.createdAt)}</p>
                          {task.finalUnitDeduction ? <p className="mt-1">Units {task.finalUnitDeduction}</p> : null}
                        </div>
                      </div>

                      {task.taskStatusMessage ? (
                        <p className="mt-4 rounded-2xl bg-[var(--paper)] px-4 py-3 text-sm text-[var(--muted)]">{task.taskStatusMessage}</p>
                      ) : null}

                      {task.videoUrl ? (
                        <div className="mt-4 space-y-3 rounded-[22px] border border-[var(--line)] bg-[var(--paper)]/70 p-4">
                          <video src={task.videoUrl} controls className="w-full rounded-[18px]" />
                          <div className="flex flex-wrap gap-3">
                            <a
                              href={task.videoUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="rounded-full bg-[var(--ink)] px-4 py-2 text-sm text-white transition hover:bg-[var(--ink-soft)]"
                            >
                              Открыть результат
                            </a>
                            {task.watermarkUrl ? (
                              <a
                                href={task.watermarkUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="rounded-full border border-[var(--line)] px-4 py-2 text-sm text-[var(--ink)] transition hover:bg-white"
                              >
                                Открыть watermark
                              </a>
                            ) : null}
                          </div>
                        </div>
                      ) : null}
                    </article>
                  ))
                )}
              </div>
            </section>
          </div>
        </section>
      </main>
    </div>
  );
}