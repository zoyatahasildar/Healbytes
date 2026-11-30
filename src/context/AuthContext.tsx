"use client";

import * as React from "react";
import { doctorAuthService } from "@/services";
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
  const [rememberMe, setRememberMe] = React.useState(true);
  const [isLoading, setIsLoading] = React.useState(true);

  React.useEffect(() => {
    let active = true;

    async function hydrateSession() {
      const stored = readStoredSession();
      if (!stored) {
        if (active) setIsLoading(false);
        return;
      }

      try {
        const response = await doctorAuthService.getCurrentDoctor(
          stored.session.accessToken
        );
        if (!active) return;

        const hydrated: DoctorAuthSession = {
          accessToken: stored.session.accessToken,
          doctor: response.data,
          requiresProfileSetup: !response.data.isProfileComplete,
        };
        setSession(hydrated);
        setRememberMe(stored.rememberMe);
        persistSession(hydrated, stored.rememberMe);
      } catch {
        if (!active) return;
        persistSession(null, false);
        setSession(null);
      } finally {
        if (active) setIsLoading(false);
      }
    }

    hydrateSession();

    return () => {
      active = false;
    };
  }, []);

  const login = React.useCallback(async (payload: DoctorLoginRequest) => {
    const response = await doctorAuthService.login(payload);
    const nextRemember = Boolean(payload.rememberMe);
    setSession(response.data);
    setRememberMe(nextRemember);
    persistSession(response.data, nextRemember);
    return response.data;
  }, []);

  const register = React.useCallback(async (payload: DoctorRegisterRequest) => {
    const response = await doctorAuthService.register(payload);
    setSession(response.data);
    setRememberMe(true);
    persistSession(response.data, true);
    return response.data;
  }, []);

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
        session?.accessToken
      );

      setSession((prev) => {
        if (!prev) return prev;
        const updated: DoctorAuthSession = {
          ...prev,
          doctor: response.data,
          requiresProfileSetup: !response.data.isProfileComplete,
        };
        persistSession(updated, rememberMe);
        return updated;
      });

      return response.data;
    },
    [rememberMe, session?.accessToken]
  );

  const syncDoctorProfile = React.useCallback(
    (profile: DoctorProfile) => {
      setSession((prev) => {
        if (!prev) return prev;
        const updated: DoctorAuthSession = {
          ...prev,
          doctor: profile,
          requiresProfileSetup: !profile.isProfileComplete,
        };
        persistSession(updated, rememberMe);
        return updated;
      });
    },
    [rememberMe]
  );

  const logout = React.useCallback(async () => {
    try {
      await doctorAuthService.logout(session?.accessToken);
    } finally {
      persistSession(null, false);
      setSession(null);
    }
  }, [session?.accessToken]);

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
