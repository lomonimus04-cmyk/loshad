import { createHmac } from "node:crypto";

export type KlingTaskType = "text2video" | "image2video";

type KlingSuccessResponse<T> = {
  code: number;
  message: string;
  request_id?: string;
  data: T;
};

const DEFAULT_KLING_API_BASE = "https://api-singapore.klingai.com";

function encodeSegment(value: unknown) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function getCredentials() {
  const accessKey = process.env.KLING_ACCESS_KEY;
  const secretKey = process.env.KLING_SECRET_KEY;

  if (!accessKey || !secretKey) {
    throw new Error(
      "Missing Kling credentials. Set KLING_ACCESS_KEY and KLING_SECRET_KEY in .env.local.",
    );
  }

  return { accessKey, secretKey };
}

export function createKlingToken() {
  const { accessKey, secretKey } = getCredentials();
  const now = Math.floor(Date.now() / 1000);
  const header = {
    alg: "HS256",
    typ: "JWT",
  };
  const payload = {
    iss: accessKey,
    exp: now + 1800,
    nbf: now - 5,
  };

  const encodedHeader = encodeSegment(header);
  const encodedPayload = encodeSegment(payload);
  const signature = createHmac("sha256", secretKey)
    .update(`${encodedHeader}.${encodedPayload}`)
    .digest("base64url");

  return `${encodedHeader}.${encodedPayload}.${signature}`;
}

export function getKlingApiBaseUrl() {
  return process.env.KLING_API_BASE_URL || DEFAULT_KLING_API_BASE;
}

export function getTaskEndpoint(taskType: KlingTaskType) {
  return taskType === "text2video"
    ? "/v1/videos/text2video"
    : "/v1/videos/image2video";
}

export async function klingRequest<T>(
  path: string,
  init?: Omit<RequestInit, "headers"> & { headers?: HeadersInit },
) {
  const token = createKlingToken();
  const response = await fetch(`${getKlingApiBaseUrl()}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });

  let payload: KlingSuccessResponse<T> | null = null;

  try {
    payload = (await response.json()) as KlingSuccessResponse<T>;
  } catch {
    throw new Error(`Kling API returned a non-JSON response (${response.status}).`);
  }

  if (!response.ok || payload.code !== 0) {
    throw new Error(payload.message || `Kling API request failed with status ${response.status}.`);
  }

  return payload;
}

export function toKlingDuration(value: number) {
  return String(value) as `${number}`;
}

export function clampBatchCount(value: number) {
  return Math.min(Math.max(Number.isFinite(value) ? value : 1, 1), 5);
}