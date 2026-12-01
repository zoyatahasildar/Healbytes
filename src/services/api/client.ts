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
  skipAuthRefresh?: boolean;
}

export interface ApiAuthHandlers {
  getAccessToken?: () => string | null;
  refreshAccessToken?: () => Promise<string | null>;
  onAuthFailure?: () => void;
}

interface BackendValidationDetail {
  field?: unknown;
  message?: unknown;
  type?: unknown;
}

let authHandlers: ApiAuthHandlers = {};
let inFlightRefreshPromise: Promise<string | null> | null = null;

/**
 * Registers token lookup, single-flight refresh, and failure cleanup callbacks
 * from AuthProvider without duplicating HTTP clients.
 */
export function configureApiAuthHandlers(handlers: ApiAuthHandlers): void {
  authHandlers = handlers;
}

export function getConfiguredAccessToken(): string | null {
  return authHandlers.getAccessToken?.() ?? null;
}

async function runSingleFlightRefresh(): Promise<string | null> {
  const refreshFn = authHandlers.refreshAccessToken;
  if (!refreshFn) return null;

  if (!inFlightRefreshPromise) {
    inFlightRefreshPromise = refreshFn().finally(() => {
      inFlightRefreshPromise = null;
    });
  }

  return inFlightRefreshPromise;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeValidationDetails(
  rawDetails: unknown
): Record<string, string[]> | undefined {
  if (!rawDetails) return undefined;

  if (Array.isArray(rawDetails)) {
    const mapped: Record<string, string[]> = {};
    for (const item of rawDetails as BackendValidationDetail[]) {
      const rawField =
        typeof item?.field === "string" && item.field.trim()
          ? item.field.trim().replace(/^body\./, "")
          : "general";
      const rawMsg =
        typeof item?.message === "string" && item.message.trim()
          ? item.message.trim().replace(/^Value error,\s*/i, "")
          : "Invalid value.";
      if (!mapped[rawField]) {
        mapped[rawField] = [];
      }
      mapped[rawField].push(rawMsg);
    }
    return Object.keys(mapped).length > 0 ? mapped : undefined;
  }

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

  return undefined;
}

function normalizeErrorPayload(
  payload: unknown,
  statusCode: number,
  statusText: string
): ApiErrorPayload {
  if (isRecord(payload)) {
    // HealBytes FastAPI error envelope: { success: false, error: { code, message, details } }
    if (isRecord(payload.error)) {
      const errObj = payload.error;
      const code =
        typeof errObj.code === "string" ? errObj.code : `HTTP_${statusCode}`;
      const details = normalizeValidationDetails(errObj.details);
      let message =
        typeof errObj.message === "string" && errObj.message.trim()
          ? errObj.message.trim()
          : statusText || "Unexpected API request error";

      if (code === "VALIDATION_ERROR" && details) {
        const firstDetail = Object.values(details)[0]?.[0];
        if (firstDetail) {
          message = firstDetail;
        }
      }

      return {
        message,
        code,
        statusCode,
        details,
      };
    }

    // Standard FastAPI HTTPException fallback: { detail: string }
    if (typeof payload.detail === "string" && payload.detail.trim()) {
      return {
        message: payload.detail.trim(),
        code: `HTTP_${statusCode}`,
        statusCode,
      };
    }

    // Mock / legacy shape: { message, code?, statusCode?, details? }
    if (typeof payload.message === "string" && payload.message.trim()) {
      return {
        message: payload.message.trim(),
        code:
          typeof payload.code === "string" ? payload.code : `HTTP_${statusCode}`,
        statusCode:
          typeof payload.statusCode === "number"
            ? payload.statusCode
            : statusCode,
        details: normalizeValidationDetails(payload.details),
      };
    }
  }

  return {
    message: statusText || "Unexpected API request error",
    code: `HTTP_${statusCode}`,
    statusCode,
  };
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

async function request<T>(
  method: string,
  endpoint: string,
  options: RequestOptions = {}
): Promise<T> {
  const { body, params, token, skipAuthRefresh, headers, ...rest } = options;

  const requestHeaders = new Headers(headers);
  if (body !== undefined && !(body instanceof FormData)) {
    requestHeaders.set("Content-Type", "application/json");
  }
  if (token) {
    requestHeaders.set("Authorization", `Bearer ${token}`);
  }

  let response: Response;
  try {
    response = await fetch(buildUrl(endpoint, params), {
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
  } catch {
    throw new ApiClientError(
      {
        message:
          "Unable to connect to the HealBytes server. Please check that the backend is running and try again.",
        code: "NETWORK_ERROR",
        statusCode: 0,
      },
      0
    );
  }

  if (
    response.status === 401 &&
    token &&
    !skipAuthRefresh &&
    authHandlers.refreshAccessToken
  ) {
    let nextToken: string | null = null;
    try {
      nextToken = await runSingleFlightRefresh();
    } catch {
      nextToken = null;
    }

    if (nextToken) {
      return request<T>(method, endpoint, {
        ...options,
        token: nextToken,
        skipAuthRefresh: true,
      });
    }

    authHandlers.onAuthFailure?.();
  }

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
    const errorPayload = normalizeErrorPayload(
      payload,
      response.status,
      response.statusText
    );
    throw new ApiClientError(errorPayload, response.status);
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
