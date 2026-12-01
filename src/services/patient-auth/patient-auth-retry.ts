import { ApiClientError } from "@/services/api/client";
import type { HealBytesUserRole, PatientAuthSession } from "@/types";
import {
  clearStoredPatientSession,
  PATIENT_SESSION_STORAGE_KEY,
  patientAuthService,
} from "./patient-auth.service";

export interface PatientAuthenticatedRequestOptions {
  token?: string;
  role?: HealBytesUserRole;
  /**
   * Optional callback supplied by UI callers to refresh an expired access token
   * consistently with `PatientAuthContext`. Should return the fresh access token
   * or `null` if no refresh token is available.
   */
  refreshAccessToken?: () => Promise<string | null>;
  signal?: AbortSignal;
}

interface StoredSessionTarget {
  refreshToken: string;
  storage: "local" | "session";
}

let sharedInFlightTokenRefresh: Promise<string | null> | null = null;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function isUnauthorizedError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError && error.statusCode === 401;
}

function isAuthRejection(error: unknown): boolean {
  return (
    error instanceof ApiClientError &&
    (error.statusCode === 401 || error.statusCode === 403)
  );
}

export function assertPatientRoleExpectation(
  options?: Pick<PatientAuthenticatedRequestOptions, "role">
): void {
  if (options?.role !== undefined && options.role !== "PATIENT") {
    throw new ApiClientError(
      {
        message: "Patient portal access is restricted to patient accounts.",
        code: "ROLE_MISMATCH",
        statusCode: 403,
      },
      403
    );
  }
}

export function assertPatientRequestAuth(
  options?: Pick<PatientAuthenticatedRequestOptions, "token" | "role">
): string {
  assertPatientRoleExpectation(options);

  if (!isNonEmptyString(options?.token)) {
    throw new ApiClientError(
      {
        message: "Authentication credentials were not provided.",
        code: "UNAUTHORIZED",
        statusCode: 401,
      },
      401
    );
  }

  return options.token;
}

function readStoredPatientRefreshTarget(): StoredSessionTarget | null {
  if (typeof window === "undefined") return null;

  const tryRead = (
    storageObj: Storage,
    storage: "local" | "session"
  ): StoredSessionTarget | null => {
    try {
      const raw = storageObj.getItem(PATIENT_SESSION_STORAGE_KEY);
      if (!raw) return null;
      const parsed: unknown = JSON.parse(raw);
      if (!isRecord(parsed)) return null;
      if (
        isNonEmptyString(parsed.refreshToken) &&
        isRecord(parsed.user) &&
        parsed.user.role === "PATIENT"
      ) {
        return { refreshToken: parsed.refreshToken, storage };
      }
      return null;
    } catch {
      return null;
    }
  };

  return (
    tryRead(window.localStorage, "local") ??
    tryRead(window.sessionStorage, "session")
  );
}

function persistRefreshedPatientSession(
  session: PatientAuthSession,
  storage: "local" | "session"
): void {
  if (typeof window === "undefined") return;
  try {
    clearStoredPatientSession();
    const serialized = JSON.stringify(session);
    if (storage === "local") {
      window.localStorage.setItem(PATIENT_SESSION_STORAGE_KEY, serialized);
    } else {
      window.sessionStorage.setItem(PATIENT_SESSION_STORAGE_KEY, serialized);
    }
  } catch {
    // Ignore storage quota errors in restricted browser environments.
  }
}

export async function attemptPatientTokenRefresh(
  options?: PatientAuthenticatedRequestOptions,
  failedToken?: string
): Promise<string | null> {
  if (sharedInFlightTokenRefresh) {
    const resolved = await sharedInFlightTokenRefresh;
    if (!isNonEmptyString(resolved) || resolved === failedToken) {
      return null;
    }
    return resolved;
  }

  const refreshTask = (async () => {
    if (options?.refreshAccessToken) {
      const nextToken = await options.refreshAccessToken();
      return isNonEmptyString(nextToken) ? nextToken : null;
    }

    const storedTarget = readStoredPatientRefreshTarget();
    if (!storedTarget) {
      return null;
    }

    try {
      const refreshed = await patientAuthService.refreshSession(
        storedTarget.refreshToken
      );
      persistRefreshedPatientSession(refreshed.data, storedTarget.storage);
      return refreshed.data.accessToken;
    } catch (error) {
      if (isAuthRejection(error)) {
        clearStoredPatientSession();
      }
      throw error;
    }
  })();

  sharedInFlightTokenRefresh = refreshTask;
  try {
    const nextToken = await refreshTask;
    if (!isNonEmptyString(nextToken) || nextToken === failedToken) {
      return null;
    }
    return nextToken;
  } finally {
    sharedInFlightTokenRefresh = null;
  }
}

export async function executeWithAuthRetry<T>(
  action: (token: string, signal?: AbortSignal) => Promise<T>,
  options?: PatientAuthenticatedRequestOptions
): Promise<T> {
  const token = assertPatientRequestAuth(options);

  try {
    return await action(token, options?.signal);
  } catch (error) {
    if (!isUnauthorizedError(error)) {
      throw error;
    }

    const refreshedToken = await attemptPatientTokenRefresh(options, token);
    if (!refreshedToken) {
      throw error;
    }

    return await action(refreshedToken, options?.signal);
  }
}
