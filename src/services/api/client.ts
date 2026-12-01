import { env } from "@/lib/env";
import type { ApiErrorPayload } from "@/types";

export class ApiClientError extends Error {
  readonly statusCode: number;
  readonly code?: string;
  readonly details?: Record<string, string[]>;

  constructor(payload: ApiErrorPayload, statusCode = 500) {
    super(payload.message);
    this.name = "ApiClientError";
    this.statusCode = statusCode;
    this.code = payload.code;
    this.details = payload.details;
  }
}

export interface RequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  params?: Record<string, string | number | boolean | undefined>;
  token?: string;
}

function buildUrl(
  endpoint: string,
  params?: Record<string, string | number | boolean | undefined>
): string {
  const base = env.apiBaseUrl.replace(/\/+$/, "");
  const path = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  const url = new URL(`${base}${path}`);

  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined) {
        url.searchParams.set(key, String(value));
      }
    });
  }

  return url.toString();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeErrorDetails(
  rawDetails: unknown
): Record<string, string[]> | undefined {
  if (isRecord(rawDetails)) {
    const mapped: Record<string, string[]> = {};
    for (const [key, value] of Object.entries(rawDetails)) {
      if (
        Array.isArray(value) &&
        value.every((entry): entry is string => typeof entry === "string")
      ) {
        mapped[key] = value;
      }
    }
    return Object.keys(mapped).length > 0 ? mapped : undefined;
  }

  if (Array.isArray(rawDetails)) {
    const mapped: Record<string, string[]> = {};
    for (const item of rawDetails) {
      if (!isRecord(item) || typeof item.message !== "string") continue;
      const rawField =
        typeof item.field === "string" && item.field.trim()
          ? item.field.replace(/^body\./, "")
          : "general";
      if (!mapped[rawField]) {
        mapped[rawField] = [];
      }
      mapped[rawField].push(item.message);
    }
    return Object.keys(mapped).length > 0 ? mapped : undefined;
  }

  return undefined;
}

function normalizeErrorPayload(
  payload: unknown,
  statusText: string,
  statusCode: number
): ApiErrorPayload {
  if (isRecord(payload)) {
    if (typeof payload.message === "string" && payload.message.trim()) {
      return {
        message: payload.message,
        code: typeof payload.code === "string" ? payload.code : undefined,
        statusCode:
          typeof payload.statusCode === "number"
            ? payload.statusCode
            : statusCode,
        details: normalizeErrorDetails(payload.details),
      };
    }

    if (
      isRecord(payload.error) &&
      typeof payload.error.message === "string" &&
      payload.error.message.trim()
    ) {
      return {
        message: payload.error.message,
        code:
          typeof payload.error.code === "string"
            ? payload.error.code
            : undefined,
        statusCode,
        details: normalizeErrorDetails(payload.error.details),
      };
    }

    if (typeof payload.detail === "string" && payload.detail.trim()) {
      return {
        message: payload.detail,
        statusCode,
      };
    }
  }

  return {
    message: statusText || "Unexpected API request error",
    statusCode,
  };
}

async function request<T>(
  method: string,
  endpoint: string,
  options: RequestOptions = {}
): Promise<T> {
  const { body, params, token, headers, ...rest } = options;

  const requestHeaders = new Headers(headers);
  if (body !== undefined && !(body instanceof FormData)) {
    requestHeaders.set("Content-Type", "application/json");
  }
  if (token) {
    requestHeaders.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(buildUrl(endpoint, params), {
    method,
    headers: requestHeaders,
    credentials: "include",
    body:
      body === undefined
        ? undefined
        : body instanceof FormData
          ? body
          : JSON.stringify(body),
    ...rest,
  });

  const isJson = response.headers
    .get("content-type")
    ?.includes("application/json");
  let payload: unknown = null;
  if (isJson) {
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    throw new ApiClientError(
      normalizeErrorPayload(payload, response.statusText, response.status),
      response.status
    );
  }

  return payload as T;
}

export const apiClient = {
  get: <T>(endpoint: string, options?: RequestOptions) =>
    request<T>("GET", endpoint, options),
  post: <T>(endpoint: string, body?: unknown, options?: RequestOptions) =>
    request<T>("POST", endpoint, { ...options, body }),
  put: <T>(endpoint: string, body?: unknown, options?: RequestOptions) =>
    request<T>("PUT", endpoint, { ...options, body }),
  patch: <T>(endpoint: string, body?: unknown, options?: RequestOptions) =>
    request<T>("PATCH", endpoint, { ...options, body }),
  delete: <T>(endpoint: string, options?: RequestOptions) =>
    request<T>("DELETE", endpoint, options),
};
