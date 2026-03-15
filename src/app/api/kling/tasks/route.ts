import { NextResponse } from "next/server";

import {
  clampBatchCount,
  getTaskEndpoint,
  klingRequest,
  toKlingDuration,
  type KlingTaskType,
} from "@/lib/kling";

type MultiShotInput = {
  prompt: string;
  duration: number;
};

type CreateTaskRequest = {
  modelName?: string;
  prompt?: string;
  negativePrompt?: string;
  duration?: number;
  mode?: "std" | "pro";
  aspectRatio?: "16:9" | "9:16" | "1:1";
  sound?: boolean;
  image?: string;
  imageTail?: string;
  multiShot?: boolean;
  shots?: MultiShotInput[];
  batchCount?: number;
  watermark?: boolean;
};

type CreateTaskApiResponse = {
  task_id: string;
  task_status: string;
  created_at: number;
  updated_at: number;
  task_info?: {
    external_task_id?: string;
  };
};

const SUPPORTED_MODELS = new Set([
  "kling-v1",
  "kling-v1-6",
  "kling-v2-master",
  "kling-v2-1-master",
  "kling-v2-5-turbo",
  "kling-v2-6",
  "kling-v3",
]);

function asOptionalTrimmedString(value: unknown) {
  if (typeof value !== "string") {
    return "";
  }

  return value.trim();
}

function normalizeShots(shots: MultiShotInput[] | undefined, duration: number) {
  const cleaned = (shots ?? [])
    .map((shot, index) => ({
      index: index + 1,
      prompt: asOptionalTrimmedString(shot?.prompt),
      duration: Number(shot?.duration || 0),
    }))
    .filter((shot) => shot.prompt && shot.duration >= 1);

  if (!cleaned.length) {
    throw new Error("Add at least one valid shot when multi-shot is enabled.");
  }

  if (cleaned.length > 6) {
    throw new Error("Kling 3.0 supports at most 6 shots per task.");
  }

  const total = cleaned.reduce((sum, shot) => sum + shot.duration, 0);

  if (total !== duration) {
    throw new Error("The total duration of all shots must exactly match the main duration.");
  }

  return cleaned.map((shot) => ({
    index: shot.index,
    prompt: shot.prompt,
    duration: toKlingDuration(shot.duration),
  }));
}

function buildTaskPayload(input: CreateTaskRequest) {
  const modelName = SUPPORTED_MODELS.has(input.modelName ?? "")
    ? input.modelName!
    : "kling-v3";
  const duration = Math.min(Math.max(Number(input.duration || 5), 3), 15);
  const prompt = asOptionalTrimmedString(input.prompt);
  const negativePrompt = asOptionalTrimmedString(input.negativePrompt);
  const image = asOptionalTrimmedString(input.image);
  const imageTail = asOptionalTrimmedString(input.imageTail);
  const taskType: KlingTaskType = image || imageTail ? "image2video" : "text2video";
  const multiShotEnabled = Boolean(input.multiShot);
  const sound = input.sound ? "on" : "off";
  const mode = input.mode === "pro" ? "pro" : "std";
  const payload: Record<string, unknown> = {
    model_name: modelName,
    negative_prompt: negativePrompt,
    duration: toKlingDuration(duration),
    mode,
    sound,
    watermark_info: {
      enabled: Boolean(input.watermark),
    },
  };

  if (taskType === "text2video") {
    payload.aspect_ratio = input.aspectRatio === "9:16" || input.aspectRatio === "1:1"
      ? input.aspectRatio
      : "16:9";
  } else {
    if (image) {
      payload.image = image;
    }

    if (imageTail) {
      payload.image_tail = imageTail;
    }
  }

  if (multiShotEnabled) {
    payload.multi_shot = true;
    payload.shot_type = "customize";
    payload.multi_prompt = normalizeShots(input.shots, duration);
  } else {
    if (!prompt) {
      throw new Error("Prompt is required when multi-shot is disabled.");
    }

    payload.prompt = prompt;
  }

  return { payload, taskType, duration };
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as CreateTaskRequest;
    const batchCount = clampBatchCount(Number(body.batchCount || 1));
    const { payload, taskType, duration } = buildTaskPayload(body);

    const tasks = await Promise.all(
      Array.from({ length: batchCount }, async (_, index) => {
        const externalTaskId = `studio-${Date.now()}-${index + 1}`;
        const result = await klingRequest<CreateTaskApiResponse>(getTaskEndpoint(taskType), {
          method: "POST",
          body: JSON.stringify({
            ...payload,
            external_task_id: externalTaskId,
          }),
        });

        return {
          taskId: result.data.task_id,
          taskStatus: result.data.task_status,
          taskType,
          createdAt: result.data.created_at,
          updatedAt: result.data.updated_at,
          externalTaskId,
          duration,
        };
      }),
    );

    return NextResponse.json({ tasks });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to create Kling task.";
    return NextResponse.json({ message }, { status: 400 });
  }
}