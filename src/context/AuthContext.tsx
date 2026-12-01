"use client";

import * as React from "react";
import { env } from "@/lib/env";
import { doctorAuthService } from "@/services";
import { configureApiAuthHandlers } from "@/services/api/client";
import type {
  DoctorAuthSession,
  DoctorLoginRequest,
  DoctorProfile,
  DoctorProfileSetupRequest,
  DoctorRegisterRequest,
  ForgotPasswordRequest,
  ForgotPasswordResponse,
} from "@/types";

const SESSION_STORAGE_KEY = "healbytes_doctor_auth_session_v1";
const REFRESH_LEEWAY_MS = 30_000;

interface StoredAuthPayload {
  session: DoctorAuthSession;
  rememberMe: boolean;
}

function readStoredSession(): StoredAuthPayload | null {
  if (typeof window === "undefined") return null;

  try {
    const localRaw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (localRaw) {
      return {
        session: JSON.parse(localRaw) as DoctorAuthSession,
        rememberMe: true,
      };
    }

    const sessionRaw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (sessionRaw) {
      return {
        session: JSON.parse(sessionRaw) as DoctorAuthSession,
        rememberMe: false,
      };
    }
  } catch {
    return null;
  }

  return null;
}

function persistSession(
  session: DoctorAuthSession | null,
  rememberMe: boolean
): void {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
    window.sessionStorage.removeItem(SESSION_STORAGE_KEY);

    if (!session) return;

    const serialized = JSON.stringify(session);
    if (rememberMe) {
      window.localStorage.setItem(SESSION_STORAGE_KEY, serialized);
    } else {
      window.sessionStorage.setItem(SESSION_STORAGE_KEY, serialized);
    }
  } catch {
    // Ignore storage quota errors in restricted browser environments.
  }
}

export interface AuthContextValue {
  doctor: DoctorProfile | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  requiresProfileSetup: boolean;
  login: (payload: DoctorLoginRequest) => Promise<DoctorAuthSession>;
  register: (payload: DoctorRegisterRequest) => Promise<DoctorAuthSession>;
  forgotPassword: (
    payload: ForgotPasswordRequest
  ) => Promise<ForgotPasswordResponse>;
  completeProfileSetup: (
    payload: DoctorProfileSetupRequest
  ) => Promise<DoctorProfile>;
  syncDoctorProfile: (profile: DoctorProfile) => void;
  logout: () => Promise<void>;
}

export const AuthContext = React.createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = React.useState<DoctorAuthSession | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);

  const sessionRef = React.useRef<DoctorAuthSession | null>(null);
  const rememberMeRef = React.useRef<boolean>(true);

  const clearAuthState = React.useCallback(() => {
    sessionRef.current = null;
    persistSession(null, false);
    setSession(null);
  }, []);

  const applyAuthSession = React.useCallback(
    (nextSession: DoctorAuthSession, nextRemember: boolean) => {
      sessionRef.current = nextSession;
      rememberMeRef.current = nextRemember;
      setSession(nextSession);
      persistSession(nextSession, nextRemember);
    },
    []
  );

  const refreshAccessToken = React.useCallback(async (): Promise<
    string | null
  > => {
    if (env.useMockAuth || !doctorAuthService.refreshSession) {
      return null;
    }

    const stored = readStoredSession();
    const currentRefreshToken =
      sessionRef.current?.refreshToken ?? stored?.session.refreshToken;
    if (!currentRefreshToken) {
      return null;
    }

    const refreshed = await doctorAuthService.refreshSession(
      currentRefreshToken
    );
    const activeRemember =
      sessionRef.current !== null
        ? rememberMeRef.current
        : (stored?.rememberMe ?? true);

    applyAuthSession(refreshed.data, activeRemember);
    return refreshed.data.accessToken;
  }, [applyAuthSession]);

  React.useEffect(() => {
    configureApiAuthHandlers({
      getAccessToken: () => sessionRef.current?.accessToken ?? null,
      refreshAccessToken,
      onAuthFailure: clearAuthState,
    });

    return () => {
      configureApiAuthHandlers({});
    };
  }, [clearAuthState, refreshAccessToken]);

  React.useEffect(() => {
    let active = true;

    async function hydrateSession() {
      const stored = readStoredSession();
      if (!stored || !stored.session?.accessToken) {
        clearAuthState();
        if (active) setIsLoading(false);
        return;
      }

      sessionRef.current = stored.session;
      rememberMeRef.current = stored.rememberMe;

      try {
        let activeSession = stored.session;
        const isExpiringSoon =
          typeof activeSession.expiresAt === "number" &&
          activeSession.expiresAt - Date.now() <= REFRESH_LEEWAY_MS;

        if (
          !env.useMockAuth &&
          isExpiringSoon &&
          activeSession.refreshToken &&
          doctorAuthService.refreshSession
        ) {
          const refreshed = await doctorAuthService.refreshSession(
            activeSession.refreshToken
          );
          if (!active) return;
          activeSession = refreshed.data;
          sessionRef.current = activeSession;
        }

        const response = await doctorAuthService.getCurrentDoctor(
          activeSession.accessToken
        );
        if (!active) return;

        const latestSession = sessionRef.current ?? activeSession;
        const hydrated: DoctorAuthSession = {
          ...latestSession,
          accessToken: latestSession.accessToken,
          doctor: response.data,
          requiresProfileSetup: !response.data.isProfileComplete,
        };
        applyAuthSession(hydrated, stored.rememberMe);
      } catch {
        if (!active) return;
        clearAuthState();
      } finally {
        if (active) setIsLoading(false);
      }
    }

    hydrateSession();

    return () => {
      active = false;
    };
  }, [applyAuthSession, clearAuthState]);

  const login = React.useCallback(
    async (payload: DoctorLoginRequest) => {
      const response = await doctorAuthService.login(payload);
      const nextRemember = Boolean(payload.rememberMe);
      applyAuthSession(response.data, nextRemember);
      return response.data;
    },
    [applyAuthSession]
  );

  const register = React.useCallback(
    async (payload: DoctorRegisterRequest) => {
      const response = await doctorAuthService.register(payload);
      applyAuthSession(response.data, true);
      return response.data;
    },
    [applyAuthSession]
  );

  const forgotPassword = React.useCallback(
    async (payload: ForgotPasswordRequest) => {
      const response = await doctorAuthService.forgotPassword(payload);
      return response.data;
    },
    []
  );

  const completeProfileSetup = React.useCallback(
    async (payload: DoctorProfileSetupRequest) => {
      const response = await doctorAuthService.completeProfileSetup(
        payload,
        sessionRef.current?.accessToken ?? session?.accessToken
      );

      setSession((prev) => {
        const base = sessionRef.current ?? prev;
        if (!base) return prev;
        const updated: DoctorAuthSession = {
          ...base,
          doctor: response.data,
          requiresProfileSetup: !response.data.isProfileComplete,
        };
        sessionRef.current = updated;
        persistSession(updated, rememberMeRef.current);
        return updated;
      });

      return response.data;
    },
    [session?.accessToken]
  );

  const syncDoctorProfile = React.useCallback((profile: DoctorProfile) => {
    setSession((prev) => {
      const base = sessionRef.current ?? prev;
      if (!base) return prev;
      const updated: DoctorAuthSession = {
        ...base,
        doctor: profile,
        requiresProfileSetup: !profile.isProfileComplete,
      };
      sessionRef.current = updated;
      persistSession(updated, rememberMeRef.current);
      return updated;
    });
  }, []);

  const logout = React.useCallback(async () => {
    const activeToken = sessionRef.current?.accessToken ?? session?.accessToken;
    try {
      await doctorAuthService.logout(activeToken);
    } catch {
      // Always clear local session even if the backend is unreachable or token expired.
    } finally {
      clearAuthState();
    }
  }, [clearAuthState, session?.accessToken]);

  const value = React.useMemo<AuthContextValue>(
    () => ({
      doctor: session?.doctor ?? null,
      token: session?.accessToken ?? null,
      isAuthenticated: Boolean(session?.accessToken && session?.doctor),
      isLoading,
      requiresProfileSetup: Boolean(session?.requiresProfileSetup),
      login,
      register,
      forgotPassword,
      completeProfileSetup,
      syncDoctorProfile,
      logout,
    }),
    [
      session,
      isLoading,
      login,
      register,
      forgotPassword,
      completeProfileSetup,
      syncDoctorProfile,
      logout,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
