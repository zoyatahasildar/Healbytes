"use client";

import * as React from "react";
import Link from "next/link";
import { LogIn, RefreshCw, ShieldAlert } from "lucide-react";
import { PATIENT_ROUTES } from "@/constants";
import { usePatientAuth } from "@/hooks";
import {
  ApiClientError,
  PATIENT_SESSION_STORAGE_KEY,
  patientDashboardService,
} from "@/services";
import type {
  PatientDashboardMedicalRecord,
  PatientDashboardPrescription,
  PatientDashboardSectionKey,
  PatientDashboardSectionResult,
  PatientDashboardSnapshot,
} from "@/types";
import { env } from "@/lib/env";
import { formatDateOnlyConsistent } from "@/lib/patient-dashboard.helpers";
import { medicalRecordsService } from "@/services/medical-records/medical-records.service";
import { fetchPrescriptionPdfBlob } from "@/services/prescriptions/doctor-prescriptions.api.adapter";
import { DocumentViewerModal } from "@/components/shared/DocumentViewerModal";
import { PageHeader } from "@/components/layout";
import { ClinicalBreakdownCard } from "@/components/shared/ClinicalChartCard";
import { Alert, Badge, Button, Card, CardContent } from "@/components/ui";
import {
  NotificationsCard,
  PatientDashboardStats,
  ProfileSummaryCard,
  QuickActionsCard,
  RecentPrescriptionsCard,
  RecentRecordsCard,
  UpcomingAppointmentsCard,
} from "./dashboard";

const SECTION_LABELS: Record<
  Extract<
    PatientDashboardSectionKey,
    "appointments" | "medicalRecords" | "prescriptions" | "notifications"
  >,
  string
> = {
  appointments: "appointments",
  medicalRecords: "medical records",
  prescriptions: "prescriptions",
  notifications: "notifications",
};

function readStoredPatientAccessToken(): string | null {
  if (typeof window === "undefined") return null;

  const tryRead = (storage: Storage): string | null => {
    try {
      const raw = storage.getItem(PATIENT_SESSION_STORAGE_KEY);
      if (!raw) return null;
      const parsed: unknown = JSON.parse(raw);
      if (
        typeof parsed === "object" &&
        parsed !== null &&
        "accessToken" in parsed &&
        typeof parsed.accessToken === "string" &&
        parsed.accessToken.trim().length > 0
      ) {
        return parsed.accessToken;
      }
      return null;
    } catch {
      return null;
    }
  };

  return tryRead(window.localStorage) ?? tryRead(window.sessionStorage);
}

function getFirstName(fullName?: string | null): string | null {
  if (!fullName) return null;
  const first = fullName.trim().split(/\s+/)[0];
  return first || null;
}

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

function toSectionErrorResult<T>(
  error: unknown,
  fallbackMessage: string
): PatientDashboardSectionResult<T> {
  if (error instanceof ApiClientError) {
    return {
      status: "rejected",
      data: null,
      error: {
        message: error.message,
        statusCode: error.statusCode,
        code: error.code,
      },
    };
  }
  return {
    status: "rejected",
    data: null,
    error: {
      message: error instanceof Error ? error.message : fallbackMessage,
    },
  };
}

export function PatientDashboardWorkspace() {
  const {
    user,
    profile,
    accessToken,
    isAuthenticated,
    isLoading: isAuthLoading,
    refreshProfile,
    logout,
  } = usePatientAuth();

  const [snapshot, setSnapshot] =
    React.useState<PatientDashboardSnapshot | null>(null);
  const [isInitialLoading, setIsInitialLoading] = React.useState(true);
  const [isRefreshing, setIsRefreshing] = React.useState(false);
  const [globalError, setGlobalError] = React.useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = React.useState(false);
  const [clientNow, setClientNow] = React.useState<string | undefined>(
    undefined
  );

  const [busyNotificationId, setBusyNotificationId] = React.useState<
    number | null
  >(null);
  const [isMarkingAllNotifications, setIsMarkingAllNotifications] =
    React.useState(false);
  const [notificationMutationError, setNotificationMutationError] =
    React.useState<string | null>(null);

  const [downloadingPrescriptionId, setDownloadingPrescriptionId] =
    React.useState<number | null>(null);
  const [prescriptionDownloadError, setPrescriptionDownloadError] =
    React.useState<string | null>(null);
  const [viewedDoc, setViewedDoc] = React.useState<
    | { kind: "prescription"; item: PatientDashboardPrescription }
    | { kind: "record"; item: PatientDashboardMedicalRecord }
    | null
  >(null);

  const accessTokenRef = React.useRef<string | null>(accessToken);
  React.useEffect(() => {
    accessTokenRef.current = accessToken;
  }, [accessToken]);

  const inFlightTokenRefreshRef = React.useRef<Promise<string | null> | null>(
    null
  );
  const inFlightSnapshotRef =
    React.useRef<Promise<PatientDashboardSnapshot> | null>(null);
  const lastCompletedUserIdRef = React.useRef<string | null>(null);
  const isMountedRef = React.useRef(true);
  const sessionEpochRef = React.useRef(0);
  const workspaceAbortRef = React.useRef<AbortController | null>(null);
  const sessionClearedByRefreshRef = React.useRef(false);
  const busyNotificationIdRef = React.useRef<number | null>(null);
  const isMarkingAllRef = React.useRef(false);
  const downloadingPrescriptionIdRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    isMountedRef.current = true;
    setClientNow(new Date().toISOString());

    return () => {
      isMountedRef.current = false;
      sessionEpochRef.current += 1;
      workspaceAbortRef.current?.abort();
      workspaceAbortRef.current = null;
    };
  }, []);

  const createWorkspaceSignal = React.useCallback(
    (externalSignal?: AbortSignal): AbortSignal => {
      if (!workspaceAbortRef.current || workspaceAbortRef.current.signal.aborted) {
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
        workspaceSignal.addEventListener("abort", abortCombined, { once: true });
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

  const loadSnapshot = React.useCallback(
    async (options?: { isManualRefresh?: boolean; signal?: AbortSignal }) => {
      const activeToken =
        accessTokenRef.current ?? readStoredPatientAccessToken();
      if (!activeToken || user?.role !== "PATIENT") {
        if (isMountedRef.current) {
          setIsInitialLoading(false);
        }
        return;
      }

      if (inFlightSnapshotRef.current) {
        return inFlightSnapshotRef.current;
      }

      const startEpoch = sessionEpochRef.current;
      const effectiveSignal = createWorkspaceSignal(options?.signal);

      if (options?.isManualRefresh && isMountedRef.current) {
        setIsRefreshing(true);
      }
      if (isMountedRef.current) {
        setGlobalError(null);
      }

      const snapshotTask = patientDashboardService.getDashboardSnapshot({
        token: activeToken,
        role: user.role,
        refreshAccessToken,
        signal: effectiveSignal,
      });

      inFlightSnapshotRef.current = snapshotTask;

      try {
        const nextSnapshot = await snapshotTask;
        if (
          !isMountedRef.current ||
          effectiveSignal.aborted ||
          sessionEpochRef.current !== startEpoch
        ) {
          return;
        }

        setSnapshot(nextSnapshot);
        setSessionExpired(false);
        setNotificationMutationError(null);
        setPrescriptionDownloadError(null);
        lastCompletedUserIdRef.current = String(user.id);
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

        setGlobalError(
          error instanceof Error
            ? error.message
            : "Unable to load patient dashboard data."
        );
      } finally {
        inFlightSnapshotRef.current = null;
        if (
          isMountedRef.current &&
          !effectiveSignal.aborted &&
          sessionEpochRef.current === startEpoch
        ) {
          setIsInitialLoading(false);
          setIsRefreshing(false);
        }
      }
    },
    [
      createWorkspaceSignal,
      handleSessionInvalidated,
      refreshAccessToken,
      user?.id,
      user?.role,
    ]
  );

  React.useEffect(() => {
    if (isAuthLoading) return;

    if (!isAuthenticated || user?.role !== "PATIENT") {
      lastCompletedUserIdRef.current = null;
      sessionClearedByRefreshRef.current = false;
      setIsInitialLoading(false);
      return;
    }

    const currentUserId = String(user.id);
    if (lastCompletedUserIdRef.current === currentUserId) {
      return;
    }

    const controller = new AbortController();
    void loadSnapshot({ signal: controller.signal });

    return () => {
      controller.abort();
    };
  }, [isAuthLoading, isAuthenticated, loadSnapshot, user?.id, user?.role]);

  const retrySection = React.useCallback(
    async (
      sectionKey:
        | "appointments"
        | "medicalRecords"
        | "prescriptions"
        | "notifications"
    ) => {
      const activeToken =
        accessTokenRef.current ?? readStoredPatientAccessToken();
      if (!activeToken || user?.role !== "PATIENT") {
        await handleSessionInvalidated();
        return;
      }

      const startEpoch = sessionEpochRef.current;
      const signal = createWorkspaceSignal();
      const requestOptions = {
        token: activeToken,
        role: user.role,
        refreshAccessToken,
        signal,
      };

      try {
        if (sectionKey === "appointments") {
          const response =
            await patientDashboardService.getAppointments(requestOptions);
          if (!isMountedRef.current || sessionEpochRef.current !== startEpoch) {
            return;
          }
          setSnapshot((prev) =>
            prev
              ? {
                  ...prev,
                  appointments: {
                    status: "fulfilled",
                    data: response.data,
                    error: null,
                  },
                }
              : prev
          );
        } else if (sectionKey === "medicalRecords") {
          const response =
            await patientDashboardService.getMedicalRecords(requestOptions);
          if (!isMountedRef.current || sessionEpochRef.current !== startEpoch) {
            return;
          }
          setSnapshot((prev) =>
            prev
              ? {
                  ...prev,
                  medicalRecords: {
                    status: "fulfilled",
                    data: response.data,
                    error: null,
                  },
                }
              : prev
          );
        } else if (sectionKey === "prescriptions") {
          const response =
            await patientDashboardService.getPrescriptions(requestOptions);
          if (!isMountedRef.current || sessionEpochRef.current !== startEpoch) {
            return;
          }
          setPrescriptionDownloadError(null);
          setSnapshot((prev) =>
            prev
              ? {
                  ...prev,
                  prescriptions: {
                    status: "fulfilled",
                    data: response.data,
                    error: null,
                  },
                }
              : prev
          );
        } else if (sectionKey === "notifications") {
          const response =
            await patientDashboardService.getNotifications(requestOptions);
          if (!isMountedRef.current || sessionEpochRef.current !== startEpoch) {
            return;
          }
          setNotificationMutationError(null);
          setSnapshot((prev) =>
            prev
              ? {
                  ...prev,
                  notifications: {
                    status: "fulfilled",
                    data: response.data,
                    error: null,
                  },
                }
              : prev
          );
        }
      } catch (error) {
        if (
          !isMountedRef.current ||
          sessionEpochRef.current !== startEpoch ||
          isAbortError(error)
        ) {
          return;
        }

        if (isUnauthorizedError(error)) {
          await handleSessionInvalidated();
          return;
        }

        setSnapshot((prev) => {
          if (!prev) return prev;
          if (sectionKey === "appointments") {
            return {
              ...prev,
              appointments: toSectionErrorResult(
                error,
                "Unable to load appointments."
              ),
            };
          }
          if (sectionKey === "medicalRecords") {
            return {
              ...prev,
              medicalRecords: toSectionErrorResult(
                error,
                "Unable to load medical records."
              ),
            };
          }
          if (sectionKey === "prescriptions") {
            return {
              ...prev,
              prescriptions: toSectionErrorResult(
                error,
                "Unable to load prescriptions."
              ),
            };
          }
          return {
            ...prev,
            notifications: toSectionErrorResult(
              error,
              "Unable to load notifications."
            ),
          };
        });
      }
    },
    [
      createWorkspaceSignal,
      handleSessionInvalidated,
      refreshAccessToken,
      user?.role,
    ]
  );

  const handleMarkNotificationAsRead = React.useCallback(
    async (notificationId: number) => {
      if (busyNotificationIdRef.current !== null || isMarkingAllRef.current) {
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
      busyNotificationIdRef.current = notificationId;
      setBusyNotificationId(notificationId);
      setNotificationMutationError(null);

      try {
        const response = await patientDashboardService.markNotificationAsRead(
          notificationId,
          {
            token: activeToken,
            role: user.role,
            refreshAccessToken,
            signal,
          }
        );

        if (!isMountedRef.current || sessionEpochRef.current !== startEpoch) {
          return;
        }

        setSnapshot((prev) => {
          if (!prev || prev.notifications.status !== "fulfilled") return prev;
          return {
            ...prev,
            notifications: {
              status: "fulfilled",
              data: prev.notifications.data.map((item) =>
                item.id === notificationId ? response.data : item
              ),
              error: null,
            },
          };
        });
      } catch (error) {
        if (
          !isMountedRef.current ||
          sessionEpochRef.current !== startEpoch ||
          isAbortError(error)
        ) {
          return;
        }

        if (isUnauthorizedError(error)) {
          await handleSessionInvalidated();
          return;
        }

        setNotificationMutationError(
          error instanceof Error
            ? error.message
            : "Could not mark notification as read."
        );
      } finally {
        busyNotificationIdRef.current = null;
        if (isMountedRef.current && sessionEpochRef.current === startEpoch) {
          setBusyNotificationId(null);
        }
      }
    },
    [
      createWorkspaceSignal,
      handleSessionInvalidated,
      refreshAccessToken,
      user?.role,
    ]
  );

  const handleMarkAllNotificationsAsRead = React.useCallback(async () => {
    if (isMarkingAllRef.current || busyNotificationIdRef.current !== null) {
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
    isMarkingAllRef.current = true;
    setIsMarkingAllNotifications(true);
    setNotificationMutationError(null);

    try {
      await patientDashboardService.markAllNotificationsAsRead({
        token: activeToken,
        role: user.role,
        refreshAccessToken,
        signal,
      });

      if (!isMountedRef.current || sessionEpochRef.current !== startEpoch) {
        return;
      }

      setSnapshot((prev) => {
        if (!prev || prev.notifications.status !== "fulfilled") return prev;
        return {
          ...prev,
          notifications: {
            status: "fulfilled",
            data: prev.notifications.data.map((item) =>
              item.isRead ? item : { ...item, isRead: true }
            ),
            error: null,
          },
        };
      });
    } catch (error) {
      if (
        !isMountedRef.current ||
        sessionEpochRef.current !== startEpoch ||
        isAbortError(error)
      ) {
        return;
      }

      if (isUnauthorizedError(error)) {
        await handleSessionInvalidated();
        return;
      }

      setNotificationMutationError(
        error instanceof Error
          ? error.message
          : "Could not mark all notifications as read."
      );
    } finally {
      isMarkingAllRef.current = false;
      if (isMountedRef.current && sessionEpochRef.current === startEpoch) {
        setIsMarkingAllNotifications(false);
      }
    }
  }, [
    createWorkspaceSignal,
    handleSessionInvalidated,
    refreshAccessToken,
    user?.role,
  ]);

  const handleDownloadPrescriptionPdf = React.useCallback(
    async (prescriptionId: number) => {
      if (downloadingPrescriptionIdRef.current !== null) {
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
      downloadingPrescriptionIdRef.current = prescriptionId;
      setDownloadingPrescriptionId(prescriptionId);
      setPrescriptionDownloadError(null);

      let objectUrl: string | null = null;
      try {
        const { blob, filename } =
          await patientDashboardService.downloadPrescriptionPdf(
            prescriptionId,
            {
              token: activeToken,
              role: user.role,
              refreshAccessToken,
              signal,
            }
          );

        if (!isMountedRef.current || sessionEpochRef.current !== startEpoch) {
          return;
        }

        objectUrl = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = objectUrl;
        anchor.download = filename;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
      } catch (error) {
        if (
          !isMountedRef.current ||
          sessionEpochRef.current !== startEpoch ||
          isAbortError(error)
        ) {
          return;
        }

        if (isUnauthorizedError(error)) {
          await handleSessionInvalidated();
          return;
        }

        setPrescriptionDownloadError(
          error instanceof Error
            ? error.message
            : "Unable to download prescription PDF."
        );
      } finally {
        if (objectUrl) {
          URL.revokeObjectURL(objectUrl);
        }
        downloadingPrescriptionIdRef.current = null;
        if (isMountedRef.current && sessionEpochRef.current === startEpoch) {
          setDownloadingPrescriptionId(null);
        }
      }
    },
    [
      createWorkspaceSignal,
      handleSessionInvalidated,
      refreshAccessToken,
      user?.role,
    ]
  );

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
              For your security, please sign in again to access your
              appointments, prescriptions, and medical records.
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

  const firstName = getFirstName(profile?.fullName || user?.fullName);
  const welcomeTitle = firstName
    ? `Welcome back, ${firstName}`
    : "Welcome to your Patient Dashboard";

  const failedPrimarySections = snapshot
    ? (
        [
          "appointments",
          "medicalRecords",
          "prescriptions",
          "notifications",
        ] as const
      ).filter((key) => snapshot[key].status === "rejected")
    : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title={welcomeTitle}
        description="Track your upcoming consultations, medical records, prescriptions, and care alerts."
        actions={
          <>
            <Badge variant="teal" dot>
              Patient Portal
            </Badge>
            <Button
              size="sm"
              variant="outline"
              isLoading={isRefreshing}
              disabled={isInitialLoading}
              onClick={() => void loadSnapshot({ isManualRefresh: true })}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Refresh
            </Button>
          </>
        }
      />

      {globalError && (
        <Alert variant="error" title="Unable to load dashboard">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span>{globalError}</span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void loadSnapshot({ isManualRefresh: true })}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Retry
            </Button>
          </div>
        </Alert>
      )}

      {!globalError && failedPrimarySections.length > 0 && (
        <Alert variant="warning" title="Some dashboard sections failed to load">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span>
              Could not load{" "}
              {failedPrimarySections
                .map((key) => SECTION_LABELS[key])
                .join(", ")}
              . Other sections remain up to date.
            </span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void loadSnapshot({ isManualRefresh: true })}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Retry All
            </Button>
          </div>
        </Alert>
      )}

      <PatientDashboardStats
        snapshot={snapshot}
        isLoading={isInitialLoading}
        referenceNow={clientNow}
      />

      {!isInitialLoading && snapshot && (
        <ClinicalBreakdownCard
          title="Personal Care Summary"
          description="Unified overview of your booked appointments, clinical documents, prescriptions, and alerts."
          totalLabel="Care & Alert Items"
          totalValue={
            (snapshot.appointments.status === "fulfilled"
              ? snapshot.appointments.data.length
              : 0) +
            (snapshot.medicalRecords.status === "fulfilled"
              ? snapshot.medicalRecords.data.length
              : 0) +
            (snapshot.prescriptions.status === "fulfilled"
              ? snapshot.prescriptions.data.length
              : 0) +
            (snapshot.notifications.status === "fulfilled"
              ? snapshot.notifications.data.length
              : 0)
          }
          badge={
            <Badge variant="primary" dot>
              Health Record Mix
            </Badge>
          }
          items={[
            {
              label: "Appointments",
              value:
                snapshot.appointments.status === "fulfilled"
                  ? snapshot.appointments.data.length
                  : 0,
              tone: "sky",
              sublabel: "Total consultations",
            },
            {
              label: "Medical Records",
              value:
                snapshot.medicalRecords.status === "fulfilled"
                  ? snapshot.medicalRecords.data.length
                  : 0,
              tone: "teal",
              sublabel: "Uploaded documents",
            },
            {
              label: "Prescriptions",
              value:
                snapshot.prescriptions.status === "fulfilled"
                  ? snapshot.prescriptions.data.length
                  : 0,
              tone: "amber",
              sublabel: "Issued medications",
            },
            {
              label: "Notifications",
              value:
                snapshot.notifications.status === "fulfilled"
                  ? snapshot.notifications.data.length
                  : 0,
              tone: "slate",
              sublabel: "Recent portal updates",
            },
          ]}
        />
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="space-y-6 xl:col-span-8">
          <UpcomingAppointmentsCard
            section={snapshot?.appointments ?? null}
            isLoading={isInitialLoading}
            referenceNow={clientNow}
            onRetry={() => void retrySection("appointments")}
          />

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <RecentRecordsCard
              section={snapshot?.medicalRecords ?? null}
              isLoading={isInitialLoading}
              onViewRecord={(record) => setViewedDoc({ kind: "record", item: record })}
              onRetry={() => void retrySection("medicalRecords")}
            />

            <RecentPrescriptionsCard
              section={snapshot?.prescriptions ?? null}
              isLoading={isInitialLoading}
              downloadingPrescriptionId={downloadingPrescriptionId}
              downloadError={prescriptionDownloadError}
              onViewPrescription={(rx) =>
                setViewedDoc({ kind: "prescription", item: rx })
              }
              onDownloadPdf={(id) => void handleDownloadPrescriptionPdf(id)}
              onRetry={() => void retrySection("prescriptions")}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:col-span-4 xl:grid-cols-1 xl:content-start">
          <ProfileSummaryCard profile={profile} />

          <NotificationsCard
            section={snapshot?.notifications ?? null}
            isLoading={isInitialLoading}
            busyNotificationId={busyNotificationId}
            isMarkingAll={isMarkingAllNotifications}
            mutationError={notificationMutationError}
            onMarkAsRead={(id) => void handleMarkNotificationAsRead(id)}
            onMarkAllAsRead={() => void handleMarkAllNotificationsAsRead()}
            onRetry={() => void retrySection("notifications")}
          />

          <div className="md:col-span-2 xl:col-span-1">
            <QuickActionsCard />
          </div>
        </div>
      </div>

      {viewedDoc && (
        <DocumentViewerModal
          isOpen={Boolean(viewedDoc)}
          onClose={() => setViewedDoc(null)}
          title={
            viewedDoc.kind === "prescription"
              ? `Prescription RX #${viewedDoc.item.id} — ${viewedDoc.item.diagnosis}`
              : viewedDoc.item.title
          }
          subtitle={
            viewedDoc.kind === "prescription"
              ? `Issued ${formatDateOnlyConsistent(viewedDoc.item.createdAt, { includeYear: true })}`
              : `Uploaded ${formatDateOnlyConsistent(viewedDoc.item.createdAt, { includeYear: true })}`
          }
          mimeTypeHint={
            viewedDoc.kind === "prescription"
              ? "application/pdf"
              : viewedDoc.item.fileType
          }
          loadDocument={async (signal) => {
            const activeToken =
              accessTokenRef.current ?? readStoredPatientAccessToken();
            if (!activeToken) {
              throw new Error("Authentication credentials were not provided.");
            }
            if (viewedDoc.kind === "prescription") {
              if (env.useMockAuth) {
                const res = await patientDashboardService.downloadPrescriptionPdf(
                  viewedDoc.item.id,
                  { token: activeToken, role: "PATIENT", signal }
                );
                return {
                  blob: res.blob,
                  mimeType: "application/pdf",
                  filename: res.filename,
                };
              }
              return fetchPrescriptionPdfBlob(
                String(viewedDoc.item.id),
                activeToken,
                signal,
                true
              );
            }
            return medicalRecordsService.fetchFileBlob(
              viewedDoc.item.fileUrl,
              activeToken,
              signal
            );
          }}
        />
      )}
    </div>
  );
}
