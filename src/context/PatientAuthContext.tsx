"use client";

import * as React from "react";
import {
  ApiClientError,
  clearStoredPatientSession,
  PATIENT_SESSION_STORAGE_KEY,
  patientAuthService,
} from "@/services";
import type {
  PatientAuthSession,
  PatientLoginRequest,
  PatientProfile,
  PatientRegisterRequest,
  PatientUser,
} from "@/types";

interface StoredPatientAuthPayload {
  session: PatientAuthSession;
  rememberMe: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidStoredPatientSession(
  value: unknown
): value is PatientAuthSession {
  if (!isRecord(value)) return false;
  if (
    typeof value.accessToken !== "string" ||
    value.accessToken.trim().length === 0
  ) {
    return false;
  }
  if (!isRecord(value.user)) return false;
  if (value.user.role !== "PATIENT" || value.user.isActive !== true) {
    return false;
  }
  if (!isRecord(value.profile)) return false;
  return true;
}

export function readStoredPatientSession(): StoredPatientAuthPayload | null {
  if (typeof window === "undefined") return null;

  try {
    const localRaw = window.localStorage.getItem(PATIENT_SESSION_STORAGE_KEY);
    if (localRaw) {
      const parsed: unknown = JSON.parse(localRaw);
      if (isValidStoredPatientSession(parsed)) {
        return { session: parsed, rememberMe: true };
      }
      clearStoredPatientSession();
      return null;
    }

    const sessionRaw = window.sessionStorage.getItem(
      PATIENT_SESSION_STORAGE_KEY
    );
    if (sessionRaw) {
      const parsed: unknown = JSON.parse(sessionRaw);
      if (isValidStoredPatientSession(parsed)) {
        return { session: parsed, rememberMe: false };
      }
      clearStoredPatientSession();
      return null;
    }
  } catch {
    clearStoredPatientSession();
    return null;
  }

  return null;
}

export function persistPatientSession(
  session: PatientAuthSession | null,
  rememberMe: boolean
): void {
  if (typeof window === "undefined") return;

  try {
    clearStoredPatientSession();
    if (
      !session ||
      session.user.role !== "PATIENT" ||
      session.user.isActive !== true
    ) {
      return;
    }

    const serialized = JSON.stringify(session);
    if (rememberMe) {
      window.localStorage.setItem(PATIENT_SESSION_STORAGE_KEY, serialized);
    } else {
      window.sessionStorage.setItem(PATIENT_SESSION_STORAGE_KEY, serialized);
    }
  } catch {
    // Ignore storage quota errors in restricted browser environments.
  }
}

export function applySyncedPatientProfile(
  prev: PatientAuthSession | null,
  nextProfile: PatientProfile
): PatientAuthSession | null {
  if (
    !prev ||
    prev.user.role !== "PATIENT" ||
    prev.user.isActive !== true ||
    String(prev.user.id) !== String(nextProfile.userId)
  ) {
    return prev;
  }

  const updatedUser: PatientUser = {
    ...prev.user,
    fullName: nextProfile.fullName.trim() || prev.user.fullName,
    phoneNumber: nextProfile.phoneNumber.trim() || prev.user.phoneNumber,
    updatedAt: nextProfile.updatedAt ?? prev.user.updatedAt,
  };

  return {
    ...prev,
    user: updatedUser,
    profile: nextProfile,
  };
}

function isUnauthorizedError(error: unknown): boolean {
  return error instanceof ApiClientError && error.statusCode === 401;
}

export interface PatientAuthContextValue {
  patient: PatientProfile | null;
  user: PatientUser | null;
  profile: PatientProfile | null;
  accessToken: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (payload: PatientLoginRequest) => Promise<PatientAuthSession>;
  register: (payload: PatientRegisterRequest) => Promise<PatientAuthSession>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<PatientProfile | null>;
  syncPatientProfile: (nextProfile: PatientProfile) => void;
}

export const PatientAuthContext =
  React.createContext<PatientAuthContextValue | null>(null);

export function PatientAuthProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [session, setSession] = React.useState<PatientAuthSession | null>(null);
  const [rememberMe, setRememberMe] = React.useState(true);
  const [isLoading, setIsLoading] = React.useState(true);

  const authEpochRef = React.useRef(0);
  const inFlightRefreshRef = React.useRef<Promise<PatientProfile | null> | null>(
    null
  );

  React.useEffect(() => {
    let active = true;
    const startEpoch = authEpochRef.current;

    async function hydrateSession() {
      const stored = readStoredPatientSession();
      if (!stored) {
        if (active && authEpochRef.current === startEpoch) {
          setIsLoading(false);
        }
        return;
      }

      try {
        const response = await patientAuthService.getCurrentPatient(
          stored.session.accessToken
        );
        if (!active || authEpochRef.current !== startEpoch) return;

        const hydrated: PatientAuthSession = {
          accessToken: stored.session.accessToken,
          refreshToken: stored.session.refreshToken,
          tokenType: "bearer",
          expiresIn: stored.session.expiresIn,
          user: response.data.user,
          profile: response.data.profile,
        };
        setSession(hydrated);
        setRememberMe(stored.rememberMe);
        persistPatientSession(hydrated, stored.rememberMe);
      } catch (error) {
        if (!active || authEpochRef.current !== startEpoch) return;

        if (isUnauthorizedError(error) && stored.session.refreshToken) {
          try {
            const refreshed = await patientAuthService.refreshSession(
              stored.session.refreshToken
            );
            if (!active || authEpochRef.current !== startEpoch) return;

            setSession(refreshed.data);
            setRememberMe(stored.rememberMe);
            persistPatientSession(refreshed.data, stored.rememberMe);
            return;
          } catch {
            if (!active || authEpochRef.current !== startEpoch) return;
          }
        }

        clearStoredPatientSession();
        setSession(null);
      } finally {
        if (active && authEpochRef.current === startEpoch) {
          setIsLoading(false);
        }
      }
    }

    hydrateSession();

    return () => {
      active = false;
    };
  }, []);

  React.useEffect(() => {
    function handleStorage(event: StorageEvent) {
      if (event.key !== PATIENT_SESSION_STORAGE_KEY) return;
      if (event.newValue === null) {
        authEpochRef.current += 1;
        inFlightRefreshRef.current = null;
        setSession(null);
      }
    }

    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const login = React.useCallback(async (payload: PatientLoginRequest) => {
    authEpochRef.current += 1;
    inFlightRefreshRef.current = null;

    const response = await patientAuthService.login(payload);
    const nextRemember = Boolean(payload.rememberMe);

    setSession(response.data);
    setRememberMe(nextRemember);
    setIsLoading(false);
    persistPatientSession(response.data, nextRemember);

    return response.data;
  }, []);

  const register = React.useCallback(
    async (payload: PatientRegisterRequest) => {
      authEpochRef.current += 1;
      inFlightRefreshRef.current = null;

      const response = await patientAuthService.register(payload);

      setSession(response.data);
      setRememberMe(true);
      setIsLoading(false);
      persistPatientSession(response.data, true);

      return response.data;
    },
    []
  );

  const logout = React.useCallback(async () => {
    authEpochRef.current += 1;
    inFlightRefreshRef.current = null;
    const token = session?.accessToken;

    try {
      await patientAuthService.logout(token);
    } catch {
      // Clear local patient session even if the backend logout request fails.
    } finally {
      clearStoredPatientSession();
      setSession(null);
    }
  }, [session?.accessToken]);

  const refreshProfile = React.useCallback(async (): Promise<
    PatientProfile | null
  > => {
    const currentAccessToken = session?.accessToken;
    if (!currentAccessToken) {
      return null;
    }

    if (inFlightRefreshRef.current) {
      return inFlightRefreshRef.current;
    }

    const currentRefreshToken = session?.refreshToken;
    const currentRememberMe = rememberMe;
    const startEpoch = authEpochRef.current;

    const refreshTask = (async () => {
      try {
        const response =
          await patientAuthService.getCurrentPatient(currentAccessToken);
        if (authEpochRef.current !== startEpoch) {
          return null;
        }

        setSession((prev) => {
          if (!prev) return prev;
          const updated: PatientAuthSession = {
            ...prev,
            user: response.data.user,
            profile: response.data.profile,
          };
          persistPatientSession(updated, currentRememberMe);
          return updated;
        });

        return response.data.profile;
      } catch (error) {
        if (authEpochRef.current !== startEpoch) {
          return null;
        }

        if (isUnauthorizedError(error) && currentRefreshToken) {
          try {
            const refreshed =
              await patientAuthService.refreshSession(currentRefreshToken);
            if (authEpochRef.current !== startEpoch) {
              return null;
            }

            setSession(refreshed.data);
            persistPatientSession(refreshed.data, currentRememberMe);
            return refreshed.data.profile;
          } catch (refreshError) {
            if (authEpochRef.current === startEpoch) {
              clearStoredPatientSession();
              setSession(null);
            }
            throw refreshError;
          }
        }

        if (
          error instanceof ApiClientError &&
          (error.statusCode === 401 || error.statusCode === 403)
        ) {
          clearStoredPatientSession();
          setSession(null);
        }

        throw error;
      } finally {
        inFlightRefreshRef.current = null;
      }
    })();

    inFlightRefreshRef.current = refreshTask;
    return refreshTask;
  }, [rememberMe, session?.accessToken, session?.refreshToken]);

  const syncPatientProfile = React.useCallback(
    (nextProfile: PatientProfile) => {
      setSession((prev) => {
        const updatedSession = applySyncedPatientProfile(prev, nextProfile);
        if (!updatedSession || updatedSession === prev) {
          return prev;
        }

        persistPatientSession(updatedSession, rememberMe);
        return updatedSession;
      });
    },
    [rememberMe]
  );

  const value = React.useMemo<PatientAuthContextValue>(
    () => ({
      patient: session?.profile ?? null,
      user: session?.user ?? null,
      profile: session?.profile ?? null,
      accessToken: session?.accessToken ?? null,
      isAuthenticated: Boolean(
        session?.accessToken &&
          session?.user?.role === "PATIENT" &&
          session?.user?.isActive === true &&
          session?.profile
      ),
      isLoading,
      login,
      register,
      logout,
      refreshProfile,
      syncPatientProfile,
    }),
    [session, isLoading, login, register, logout, refreshProfile, syncPatientProfile]
  );

  return (
    <PatientAuthContext.Provider value={value}>
      {children}
    </PatientAuthContext.Provider>
  );
}
