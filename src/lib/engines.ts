// Engine abstraction for multi-engine video generation

export type EngineId = "kling" | "sora" | "seedance";

export type EngineConfig = {
  id: EngineId;
  name: string;
  description: string;
  strengths: string[];
  models: string[];
  defaultModel: string;
  supportedModes: ("text2video" | "image2video")[];
  maxDuration: number;
  status: "active" | "no_key" | "coming_soon";
};

export const ENGINES: Record<EngineId, EngineConfig> = {
  kling: {
    id: "kling",
    name: "Kling",
    description: "Быстрая генерация, хорошая детализация лиц, multi-shot поддержка",
    strengths: ["Скорость", "Лица", "Multi-shot", "Lip sync"],
    models: ["kling-v3", "kling-v2-6", "kling-v2-5-turbo"],
    defaultModel: "kling-v3",
    supportedModes: ["text2video", "image2video"],
    maxDuration: 15,
    status: "active",
  },
  sora: {
    id: "sora",
    name: "Sora 2",
    description: "Кинематографическое качество, сложная физика, длинные планы",
    strengths: ["Кинематография", "Физика", "Длинные сцены", "Storyboard"],
    models: ["sora-2"],
    defaultModel: "sora-2",
    supportedModes: ["text2video", "image2video"],
    maxDuration: 20,
    status: "no_key",
  },
  seedance: {
    id: "seedance",
    name: "Seedance 2.0",
    description: "Танцы и движения тела, хореография, энергичный контент",
    strengths: ["Танцы", "Движения тела", "Хореография", "Энергия"],
    models: ["seedance-2.0"],
    defaultModel: "seedance-2.0",
    supportedModes: ["text2video", "image2video"],
    maxDuration: 15,
    status: "no_key",
  },
};

export function getEngine(id: EngineId): EngineConfig {
  return ENGINES[id];
}

export function getActiveEngines(): EngineConfig[] {
  return Object.values(ENGINES);
}

export function getEngineStatus(id: EngineId): string {
  const env: Record<EngineId, string[]> = {
    kling: ["KLING_ACCESS_KEY", "KLING_SECRET_KEY"],
    sora: ["SORA_API_KEY"],
    seedance: ["SEEDANCE_API_KEY"],
  };
  const keys = env[id];
  const hasAll = keys.every((k) => !!process.env[k]);
  return hasAll ? "active" : "no_key";
}
