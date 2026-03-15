import { NextResponse } from "next/server";

import { getTaskEndpoint, klingRequest, type KlingTaskType } from "@/lib/kling";

type TaskQueryResponse = {
  task_id: string;
  task_status: string;
  task_status_msg?: string;
  final_unit_deduction?: string;
  created_at: number;
  updated_at: number;
  watermark_info?: {
    enabled: boolean;
  };
  task_result?: {
    videos?: Array<{
      id: string;
      url: string;
      watermark_url?: string;
      duration?: string;
    }>;
  };
  task_info?: {
    external_task_id?: string;
  };
};

function getTaskType(searchParams: URLSearchParams): KlingTaskType {
  const value = searchParams.get("type");

  if (value === "text2video" || value === "image2video") {
    return value;
  }

  throw new Error("Task type must be either text2video or image2video.");
}

export async function GET(
  request: Request,
  context: { params: Promise<{ taskId: string }> },
) {
  try {
    const { taskId } = await context.params;
    const { searchParams } = new URL(request.url);
    const taskType = getTaskType(searchParams);
    const result = await klingRequest<TaskQueryResponse>(
      `${getTaskEndpoint(taskType)}/${taskId}`,
      {
        method: "GET",
      },
    );

    const firstVideo = result.data.task_result?.videos?.[0];

    return NextResponse.json({
      task: {
        taskId: result.data.task_id,
        taskType,
        taskStatus: result.data.task_status,
        taskStatusMessage: result.data.task_status_msg || "",
        finalUnitDeduction: result.data.final_unit_deduction || "",
        createdAt: result.data.created_at,
        updatedAt: result.data.updated_at,
        externalTaskId: result.data.task_info?.external_task_id || "",
        watermarkEnabled: Boolean(result.data.watermark_info?.enabled),
        videoUrl: firstVideo?.url || "",
        watermarkUrl: firstVideo?.watermark_url || "",
        resultDuration: firstVideo?.duration || "",
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to load Kling task.";
    return NextResponse.json({ message }, { status: 400 });
  }
}