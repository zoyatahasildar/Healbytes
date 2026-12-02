"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, LogIn, RefreshCw, ShieldAlert } from "lucide-react";
import { PATIENT_ROUTES } from "@/constants";
import { useToast } from "@/context";
import { usePatientAuth } from "@/hooks";
import {
  isPatientProfileFormDirty,
  PATIENT_PROFILE_API_FIELD_MAP,
  toPatientProfileFormValues,
} from "@/lib/patient-profile.helpers";
import {
  validatePatientProfileForm,
  type PatientProfileField,
  type PatientProfileFormValues,
  type ValidationErrors,
} from "@/lib/validators";
import {
  ApiClientError,
  buildBackendPatientProfileUpdatePayload,
  patientProfileService,
  readStoredPatientAccessToken,
} from "@/services";
import type { PatientProfile, PatientProfileUpdateRequest } from "@/types";
import { mapApiFieldErrors } from "@/components/auth/patient-auth-helpers";
import { PageHeader } from "@/components/layout";
import { Alert, Button, Card, CardContent } from "@/components/ui";
import { PatientProfileFormCard, PatientProfileSummaryCard } from "./profile";

function isAbortError(error: unknown): boolean {
  return (
    (error instanceof DOMException && error.name === "AbortError") ||
    (error instanceof Error && error.name === "AbortError")
  );
}

function isUnauthorizedError(error: unknown): boolean {
  return (
    error instanceof ApiClientError &&
    (error.statusCode === 401 || error.code === "UNAUTHORIZED")
  );
}

function ProfileFormSkeleton() {
  return (
    <Card>
      <CardContent className="space-y-6 pt-0">
        <div className="space-y-2">
          <div className="h-5 w-48 animate-pulse rounded bg-slate-200" />
          <div className="h-3.5 w-80 max-w-full animate-pulse rounded bg-slate-100" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="h-10 animate-pulse rounded-lg bg-slate-100 sm:col-span-2" />
          <div className="h-10 animate-pulse rounded-lg bg-slate-100" />
          <div className="h-10 animate-pulse rounded-lg bg-slate-100" />
          <div className="h-10 animate-pulse rounded-lg bg-slate-100" />
          <div className="h-10 animate-pulse rounded-lg bg-slate-100" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="h-10 animate-pulse rounded-lg bg-slate-100" />
          <div className="h-10 animate-pulse rounded-lg bg-slate-100" />
          <div className="h-20 animate-pulse rounded-lg bg-slate-100 sm:col-span-2" />
          <div className="h-24 animate-pulse rounded-lg bg-slate-100 sm:col-span-2" />
        </div>
        <p className="sr-only">Loading patient profile details...</p>
      </CardContent>
    </Card>
  );
}

export function PatientProfileWorkspace() {
  const { isAuthenticated, isLoading: isAuthLoading, user } = usePatientAuth();
  const sessionKey =
    !isAuthLoading && isAuthenticated && user?.role === "PATIENT"
      ? String(user.id)
      : isAuthLoading
        ? "hydrating"
        : "unauthenticated";

  return <PatientProfileWorkspaceContent key={sessionKey} />;
}

function PatientProfileWorkspaceContent() {
  const {
    user,
    profile: contextProfile,
    accessToken,
    isAuthenticated,
    isLoading: isAuthLoading,
    refreshProfile,
    syncPatientProfile,
    logout,
  } = usePatientAuth();
  const { showToast } = useToast();

  const currentUserId = user?.id;
  const currentUserRole = user?.role;
  const canLoadProfile =
    !isAuthLoading && isAuthenticated && currentUserRole === "PATIENT";

  const [savedProfile, setSavedProfile] =
    React.useState<PatientProfile | null>(null);
  const [values, setValues] = React.useState<PatientProfileFormValues>(() =>
    toPatientProfileFormValues(null)
  );
  const [fieldErrors, setFieldErrors] = React.useState<
    ValidationErrors<PatientProfileField>
  >({});
  const [initialError, setInitialError] = React.useState<string | null>(null);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(
    null
  );
  const [isInitialLoading, setIsInitialLoading] = React.useState<boolean>(
    () => isAuthLoading || canLoadProfile
  );
  const [isRefreshing, setIsRefreshing] = React.useState(false);
  const [isSaving, setIsSaving] = React.useState(false);
  const [sessionExpired, setSessionExpired] = React.useState(false);

  const savedProfileRef = React.useRef<PatientProfile | null>(null);
  React.useEffect(() => {
    savedProfileRef.current = savedProfile;
  }, [savedProfile]);

  const accessTokenRef = React.useRef<string | null>(accessToken);
  React.useEffect(() => {
    accessTokenRef.current = accessToken;
  }, [accessToken]);

  const inFlightTokenRefreshRef = React.useRef<Promise<string | null> | null>(
    null
  );
  const inFlightLoadRef = React.useRef<Promise<void> | null>(null);
  const lastLoadedUserIdRef = React.useRef<string | null>(null);
  const isMountedRef = React.useRef(true);
  const sessionEpochRef = React.useRef(0);
  const workspaceAbortRef = React.useRef<AbortController | null>(null);
  const sessionClearedByRefreshRef = React.useRef(false);

  React.useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      sessionEpochRef.current += 1;
      workspaceAbortRef.current?.abort();
      workspaceAbortRef.current = null;
    };
  }, []);

  const createWorkspaceSignal = React.useCallback(
    (externalSignal?: AbortSignal): AbortSignal => {
      if (
        !workspaceAbortRef.current ||
        workspaceAbortRef.current.signal.aborted
      ) {
        workspaceAbortRef.current = new AbortController();
      }
      const workspaceSignal = workspaceAbortRef.current.signal;
      if (!externalSignal) {
        return workspaceSignal;
      }

      if (typeof AbortSignal !== "undefined" && "any" in AbortSignal) {
        return AbortSignal.any([workspaceSignal, externalSignal]);
      }

      const combined = new AbortController();
      const abortCombined = () => combined.abort();
      if (workspaceSignal.aborted || externalSignal.aborted) {
        combined.abort();
      } else {
        workspaceSignal.addEventListener("abort", abortCombined, {
          once: true,
        });
        externalSignal.addEventListener("abort", abortCombined, { once: true });
      }
      return combined.signal;
    },
    []
  );

  const handleSessionInvalidated = React.useCallback(async () => {
    sessionEpochRef.current += 1;
    workspaceAbortRef.current?.abort();
    workspaceAbortRef.current = null;

    if (isMountedRef.current) {
      setSessionExpired(true);
    }

    if (sessionClearedByRefreshRef.current) {
      sessionClearedByRefreshRef.current = false;
      return;
    }

    try {
      await logout();
    } catch {
      // Logout guarantees local storage cleanup in finally.
    }
  }, [logout]);

  const refreshAccessToken = React.useCallback(async (): Promise<
    string | null
  > => {
    if (inFlightTokenRefreshRef.current) {
      return inFlightTokenRefreshRef.current;
    }

    const refreshTask = (async () => {
      try {
        const refreshedProfile = await refreshProfile();
        if (!refreshedProfile) {
          return null;
        }
        const nextToken = readStoredPatientAccessToken();
        if (!nextToken) {
          return null;
        }
        accessTokenRef.current = nextToken;
        return nextToken;
      } catch (error) {
        if (
          isUnauthorizedError(error) ||
          (error instanceof ApiClientError && error.statusCode === 403)
        ) {
          sessionClearedByRefreshRef.current = true;
          if (isMountedRef.current) {
            setSessionExpired(true);
          }
        }
        throw error;
      } finally {
        inFlightTokenRefreshRef.current = null;
      }
    })();

    inFlightTokenRefreshRef.current = refreshTask;
    return refreshTask;
  }, [refreshProfile]);

  const loadProfile = React.useCallback(
    async (options?: { isManualRefresh?: boolean; signal?: AbortSignal }) => {
      const activeToken =
        accessTokenRef.current ?? readStoredPatientAccessToken();
      if (
        !activeToken ||
        currentUserRole !== "PATIENT" ||
        currentUserId === undefined
      ) {
        if (isMountedRef.current) {
          setIsInitialLoading(false);
        }
        return;
      }

      if (inFlightLoadRef.current) {
        return inFlightLoadRef.current;
      }

      const startEpoch = sessionEpochRef.current;
      const effectiveSignal = createWorkspaceSignal(options?.signal);

      if (options?.isManualRefresh && isMountedRef.current) {
        setIsRefreshing(true);
      }
      if (isMountedRef.current) {
        setInitialError(null);
        setFormError(null);
        setSuccessMessage(null);
      }

      const task = (async () => {
        try {
          const response = await patientProfileService.getProfile({
            token: activeToken,
            role: currentUserRole,
            refreshAccessToken,
            signal: effectiveSignal,
          });

          if (
            !isMountedRef.current ||
            effectiveSignal.aborted ||
            sessionEpochRef.current !== startEpoch
          ) {
            return;
          }

          savedProfileRef.current = response.data;
          savedProfileRef.current = response.data;
      setSavedProfile(response.data);
          setValues(toPatientProfileFormValues(response.data));
          setFieldErrors({});
          setSessionExpired(false);
          syncPatientProfile(response.data);
          lastLoadedUserIdRef.current = String(currentUserId);
        } catch (error) {
          if (
            !isMountedRef.current ||
            effectiveSignal.aborted ||
            sessionEpochRef.current !== startEpoch ||
            isAbortError(error)
          ) {
            return;
          }

          if (isUnauthorizedError(error)) {
            await handleSessionInvalidated();
            return;
          }

          const message =
            error instanceof Error
              ? error.message
              : "Unable to load your patient profile right now.";

          if (savedProfileRef.current === null) {
            setInitialError(message);
          } else {
            setFormError(message);
          }
        } finally {
          inFlightLoadRef.current = null;
          if (
            isMountedRef.current &&
            !effectiveSignal.aborted &&
            sessionEpochRef.current === startEpoch
          ) {
            setIsInitialLoading(false);
            setIsRefreshing(false);
          }
        }
      })();

      inFlightLoadRef.current = task;
      return task;
    },
    [
      createWorkspaceSignal,
      currentUserId,
      currentUserRole,
      handleSessionInvalidated,
      refreshAccessToken,
      syncPatientProfile,
    ]
  );

  React.useEffect(() => {
    if (!canLoadProfile || currentUserId === undefined) return;

    const userIdStr = String(currentUserId);
    if (lastLoadedUserIdRef.current === userIdStr) {
      return;
    }

    const controller = new AbortController();
    void loadProfile({ signal: controller.signal });

    return () => {
      controller.abort();
    };
  }, [canLoadProfile, currentUserId, loadProfile]);

  const baselineValues = React.useMemo(
    () => toPatientProfileFormValues(savedProfile),
    [savedProfile]
  );

  const isDirty = React.useMemo(
    () =>
      savedProfile !== null && isPatientProfileFormDirty(values, baselineValues),
    [baselineValues, savedProfile, values]
  );

  React.useEffect(() => {
    if (!isDirty) return;

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [isDirty]);

  const handleFieldChange = <K extends PatientProfileField>(
    field: K,
    value: PatientProfileFormValues[K]
  ) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    }
    if (successMessage) {
      setSuccessMessage(null);
    }
  };

  const handleCancel = () => {
    setValues(toPatientProfileFormValues(savedProfile));
    setFieldErrors({});
    setFormError(null);
    setSuccessMessage(null);
  };

  const handleBackNavigation = (
    event: React.MouseEvent<HTMLAnchorElement>
  ) => {
    if (!isDirty) return;
    const confirmed = window.confirm(
      "You have unsaved profile changes. Leave this page and discard your changes?"
    );
    if (!confirmed) {
      event.preventDefault();
    }
  };

  const handleRefreshClick = () => {
    if (isDirty) {
      const confirmed = window.confirm(
        "You have unsaved profile changes. Refreshing will discard your changes. Continue?"
      );
      if (!confirmed) return;
    }
    void loadProfile({ isManualRefresh: true });
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!savedProfile || isSaving || isRefreshing) return;

    setFormError(null);
    setSuccessMessage(null);

    const validationErrors = validatePatientProfileForm(values, {
      hasExistingDateOfBirth: Boolean(savedProfile.dateOfBirth),
    });
    setFieldErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    const requestPayload: PatientProfileUpdateRequest = {
      fullName: values.fullName.trim(),
      phoneNumber: values.phoneNumber.trim(),
      dateOfBirth: values.dateOfBirth.trim() || undefined,
      gender: values.gender,
      bloodGroup: values.bloodGroup,
      address: values.address,
      emergencyContact: values.emergencyContact,
      medicalNotes: values.medicalNotes,
    };

    try {
      const wireCheck = buildBackendPatientProfileUpdatePayload(
        requestPayload,
        savedProfile
      );
      if (Object.keys(wireCheck).length === 0) {
        setValues(toPatientProfileFormValues(savedProfile));
        setSuccessMessage("Profile is already up to date.");
        return;
      }
    } catch (validationError) {
      const apiFieldErrors = mapApiFieldErrors(
        validationError,
        PATIENT_PROFILE_API_FIELD_MAP
      );
      if (Object.keys(apiFieldErrors).length > 0) {
        setFieldErrors((prev) => ({ ...prev, ...apiFieldErrors }));
      }
      setFormError(
        validationError instanceof Error
          ? validationError.message
          : "Please review your profile entries."
      );
      return;
    }

    const activeToken =
      accessTokenRef.current ?? readStoredPatientAccessToken();
    if (!activeToken || user?.role !== "PATIENT") {
      await handleSessionInvalidated();
      return;
    }

    const startEpoch = sessionEpochRef.current;
    const signal = createWorkspaceSignal();
    setIsSaving(true);

    try {
      const response = await patientProfileService.updateProfile(
        requestPayload,
        {
          token: activeToken,
          role: user.role,
          refreshAccessToken,
          baselineProfile: savedProfile,
          signal,
        }
      );

      if (
        !isMountedRef.current ||
        signal.aborted ||
        sessionEpochRef.current !== startEpoch
      ) {
        return;
      }

      savedProfileRef.current = response.data;
      setSavedProfile(response.data);
      setValues(toPatientProfileFormValues(response.data));
      setFieldErrors({});
      setFormError(null);
      syncPatientProfile(response.data);
      const savedMsg =
        response.message || "Your patient profile has been updated.";
      setSuccessMessage(savedMsg);
      showToast({
        variant: "success",
        title: "Profile Saved",
        message: savedMsg,
      });
    } catch (error) {
      if (
        !isMountedRef.current ||
        signal.aborted ||
        sessionEpochRef.current !== startEpoch ||
        isAbortError(error)
      ) {
        return;
      }

      if (isUnauthorizedError(error)) {
        await handleSessionInvalidated();
        return;
      }

      const apiFieldErrors = mapApiFieldErrors(
        error,
        PATIENT_PROFILE_API_FIELD_MAP
      );
      if (Object.keys(apiFieldErrors).length > 0) {
        setFieldErrors((prev) => ({ ...prev, ...apiFieldErrors }));
      }

      setFormError(
        error instanceof Error
          ? error.message
          : "Unable to save profile changes right now. Please try again."
      );
    } finally {
      if (isMountedRef.current && sessionEpochRef.current === startEpoch) {
        setIsSaving(false);
      }
    }
  };

  if (sessionExpired) {
    return (
      <Card className="mx-auto max-w-xl">
        <CardContent className="flex flex-col items-center gap-4 py-10 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-rose-200 bg-rose-50 text-rose-600">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-semibold text-slate-900">
              Your patient session has expired
            </h1>
            <p className="text-sm text-slate-600">
              For your security, please sign in again to view or update your
              patient profile.
            </p>
          </div>
          <Link
            href={PATIENT_ROUTES.login}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 text-sm font-medium text-white shadow-xs transition-colors hover:bg-sky-700"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            Sign in again
          </Link>
        </CardContent>
      </Card>
    );
  }

  const displayProfile = savedProfile ?? contextProfile;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Patient Profile"
        description="Manage your personal information, contact details, emergency contacts, and medical notes."
        actions={
          <>
            <Button
              type="button"
              size="sm"
              variant="outline"
              isLoading={isRefreshing}
              disabled={isInitialLoading || isSaving}
              onClick={handleRefreshClick}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Refresh
            </Button>
            <Link
              href={PATIENT_ROUTES.dashboard}
              onClick={handleBackNavigation}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Dashboard
            </Link>
          </>
        }
      />

      <PatientProfileSummaryCard
        profile={displayProfile}
        accountCreatedAt={user?.createdAt}
        accountUpdatedAt={user?.updatedAt}
        isDirty={isDirty}
      />

      {isInitialLoading && <ProfileFormSkeleton />}

      {!isInitialLoading && initialError && !savedProfile && (
        <Alert variant="error" title="Unable to load patient profile">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span>{initialError}</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setIsInitialLoading(true);
                void loadProfile();
              }}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Retry
            </Button>
          </div>
        </Alert>
      )}

      {!isInitialLoading && savedProfile && (
        <PatientProfileFormCard
          email={savedProfile.email}
          values={values}
          fieldErrors={fieldErrors}
          savedGender={savedProfile.gender}
          savedBloodGroup={savedProfile.bloodGroup}
          hasExistingDateOfBirth={Boolean(savedProfile.dateOfBirth)}
          isDirty={isDirty}
          isSaving={isSaving}
          isRefreshing={isRefreshing}
          formError={formError}
          successMessage={successMessage}
          onFieldChange={handleFieldChange}
          onCancel={handleCancel}
          onSubmit={handleSubmit}
        />
      )}
    </div>
  );
}
