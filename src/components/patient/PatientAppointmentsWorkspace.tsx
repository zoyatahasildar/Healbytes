"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Ban,
  Calendar,
  CalendarCheck2,
  CalendarClock,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  LogIn,
  MapPin,
  RefreshCw,
  Search,
  ShieldAlert,
  Video,
  X,
} from "lucide-react";
import { PATIENT_ROUTES } from "@/constants";
import { useToast } from "@/context";
import { usePatientAuth } from "@/hooks";
import { cn } from "@/lib/cn";
import {
  canCancelAppointment,
  canJoinAppointmentMeeting,
  canRescheduleAppointment,
  filterPatientAppointments,
  selectAppointmentsByCategory,
} from "@/lib/patient-appointments.helpers";
import {
  formatClockTime,
  formatDateOnlyConsistent,
} from "@/lib/patient-dashboard.helpers";
import {
  ApiClientError,
  patientAppointmentsService,
  readStoredPatientAccessToken,
} from "@/services";
import type {
  PatientAppointment,
  PatientAppointmentCancelRequest,
  PatientAppointmentCategory,
  PatientAppointmentRescheduleRequest,
  PatientAppointmentStatus,
  PatientConsultationType,
  PatientDoctorAvailableSlot,
  PatientDoctorSummary,
  SelectOption,
} from "@/types";
import { PageHeader } from "@/components/layout";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  Input,
  Select,
} from "@/components/ui";
import {
  PatientAppointmentCancelModal,
  PatientAppointmentDetailModal,
  PatientAppointmentRescheduleModal,
  PatientAppointmentStatusBadge,
} from "./appointments";

const CATEGORY_TABS: readonly {
  key: PatientAppointmentCategory;
  label: string;
}[] = [
  { key: "upcoming", label: "Upcoming" },
  { key: "completed", label: "Completed" },
  { key: "cancelled_rejected", label: "Cancelled & Declined" },
  { key: "all", label: "All" },
];

const CONSULTATION_TYPE_OPTIONS: SelectOption[] = [
  { value: "ALL", label: "All Consultation Types" },
  { value: "VIRTUAL", label: "Virtual Video" },
  { value: "IN_PERSON", label: "In-Person" },
];

const STATUS_FILTER_OPTIONS: SelectOption[] = [
  { value: "ALL", label: "All Statuses" },
  { value: "PENDING", label: "Pending Approval" },
  { value: "APPROVED", label: "Approved" },
  { value: "IN_PROGRESS", label: "In Progress" },
  { value: "RESCHEDULE_REQUESTED", label: "Reschedule Requested" },
  { value: "RESCHEDULED", label: "Rescheduled" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLED", label: "Cancelled" },
  { value: "REJECTED", label: "Declined" },
];

const emptySubscribe = () => () => {};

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

function AppointmentsWorkspaceSkeleton() {
  return (
    <div className="space-y-6" aria-label="Loading appointments">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Card key={index} padding="md" className="animate-pulse">
            <div className="flex items-start justify-between gap-4">
              <div className="w-full space-y-2.5">
                <div className="h-3 w-28 rounded bg-slate-200" />
                <div className="h-7 w-14 rounded bg-slate-200" />
                <div className="h-3 w-36 rounded bg-slate-100" />
              </div>
              <div className="h-10 w-10 shrink-0 rounded-xl bg-slate-100" />
            </div>
          </Card>
        ))}
      </div>

      <Card padding="md" className="animate-pulse space-y-4">
        <div className="h-9 w-80 max-w-full rounded-lg bg-slate-100" />
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          <div className="h-10 rounded-lg bg-slate-100" />
          <div className="h-10 rounded-lg bg-slate-100" />
          <div className="h-10 rounded-lg bg-slate-100" />
          <div className="h-10 rounded-lg bg-slate-100" />
        </div>
      </Card>

      <div className="space-y-3">
        {Array.from({ length: 3 }).map((_, index) => (
          <Card key={index} padding="md" className="animate-pulse space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="h-5 w-48 rounded bg-slate-200" />
              <div className="h-6 w-24 rounded-full bg-slate-100" />
            </div>
            <div className="h-4 w-72 max-w-full rounded bg-slate-100" />
            <div className="h-4 w-56 max-w-full rounded bg-slate-100" />
          </Card>
        ))}
      </div>
      <p className="sr-only">Loading your appointments...</p>
    </div>
  );
}

function getCategoryEmptyCopy(category: PatientAppointmentCategory): {
  title: string;
  description: string;
} {
  switch (category) {
    case "upcoming":
      return {
        title: "No upcoming appointments",
        description:
          "You do not have any pending or scheduled upcoming consultations right now.",
      };
    case "completed":
      return {
        title: "No completed appointments",
        description:
          "Completed consultations will appear here after your visits conclude.",
      };
    case "cancelled_rejected":
      return {
        title: "No cancelled or declined appointments",
        description:
          "Any cancelled or declined consultation requests will appear here.",
      };
    case "all":
    default:
      return {
        title: "No appointments found",
        description: "Your consultations will appear here once scheduled.",
      };
  }
}

export function mergeUpdatedAppointment(
  appointments: readonly PatientAppointment[],
  updated: PatientAppointment
): PatientAppointment[] {
  return appointments.map((item) =>
    item.id === updated.id ? updated : item
  );
}

export interface PatientAppointmentsWorkspaceProps {
  initialAppointments?: PatientAppointment[];
  initialError?: string | null;
  initialSessionExpired?: boolean;
  initialCategory?: PatientAppointmentCategory;
  referenceNow?: string;
}

export function PatientAppointmentsWorkspace(
  props: PatientAppointmentsWorkspaceProps
) {
  const { isAuthenticated, isLoading: isAuthLoading, user } = usePatientAuth();
  const sessionKey =
    !isAuthLoading && isAuthenticated && user?.role === "PATIENT"
      ? String(user.id)
      : isAuthLoading
        ? "hydrating"
        : "unauthenticated";

  return <PatientAppointmentsWorkspaceContent key={sessionKey} {...props} />;
}

function PatientAppointmentsWorkspaceContent({
  initialAppointments,
  initialError = null,
  initialSessionExpired = false,
  initialCategory = "upcoming",
  referenceNow,
}: PatientAppointmentsWorkspaceProps) {
  const {
    user,
    accessToken,
    isAuthenticated,
    isLoading: isAuthLoading,
    refreshProfile,
    logout,
  } = usePatientAuth();
  const { showToast } = useToast();

  const currentUserId = user?.id;
  const currentUserRole = user?.role;
  const hasSeededState =
    initialAppointments !== undefined ||
    initialError !== null ||
    initialSessionExpired;
  const canLoadAppointments =
    !isAuthLoading && isAuthenticated && currentUserRole === "PATIENT";

  const [appointments, setAppointments] = React.useState<PatientAppointment[]>(
    () => initialAppointments ?? []
  );
  const [hasLoadedOnce, setHasLoadedOnce] = React.useState(
    () => initialAppointments !== undefined
  );
  const [isInitialLoading, setIsInitialLoading] = React.useState<boolean>(() =>
    hasSeededState ? false : isAuthLoading || canLoadAppointments
  );
  const [isRefreshing, setIsRefreshing] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string | null>(initialError);
  const [sessionExpired, setSessionExpired] = React.useState(
    initialSessionExpired
  );
  const [actionSuccessMessage, setActionSuccessMessage] = React.useState<
    string | null
  >(null);
  const isHydrated = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const [mountedNow] = React.useState(() => new Date().toISOString());

  // Filters & category state
  const [category, setCategory] =
    React.useState<PatientAppointmentCategory>(initialCategory);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [consultationFilter, setConsultationFilter] = React.useState<
    PatientConsultationType | "ALL"
  >("ALL");
  const [statusFilter, setStatusFilter] = React.useState<
    PatientAppointmentStatus | "ALL"
  >("ALL");
  const [dateFilter, setDateFilter] = React.useState("");

  // Modal & enrichment state
  const [detailAppointment, setDetailAppointment] =
    React.useState<PatientAppointment | null>(null);
  const [cancelTarget, setCancelTarget] =
    React.useState<PatientAppointment | null>(null);
  const [rescheduleTarget, setRescheduleTarget] =
    React.useState<PatientAppointment | null>(null);

  const [doctorSummaries, setDoctorSummaries] = React.useState<
    Record<number, PatientDoctorSummary>
  >({});
  const [isDoctorLoading, setIsDoctorLoading] = React.useState(false);
  const [doctorError, setDoctorError] = React.useState<string | null>(null);

  const accessTokenRef = React.useRef<string | null>(accessToken);
  React.useEffect(() => {
    accessTokenRef.current = accessToken;
  }, [accessToken]);

  const doctorSummaryCacheRef = React.useRef<Map<number, PatientDoctorSummary>>(
    new Map()
  );
  const detailDoctorIdRef = React.useRef<number | null>(null);
  const detailDoctorAbortRef = React.useRef<AbortController | null>(null);
  const inFlightTokenRefreshRef = React.useRef<Promise<string | null> | null>(
    null
  );
  const inFlightListRef = React.useRef<Promise<void> | null>(null);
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
      detailDoctorAbortRef.current?.abort();
      detailDoctorAbortRef.current = null;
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
    detailDoctorAbortRef.current?.abort();
    detailDoctorAbortRef.current = null;
    workspaceAbortRef.current?.abort();
    workspaceAbortRef.current = null;

    if (isMountedRef.current) {
      setDetailAppointment(null);
      setCancelTarget(null);
      setRescheduleTarget(null);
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

  const loadAppointments = React.useCallback(
    async (options?: {
      isManualRefresh?: boolean;
      isPostMutationRefresh?: boolean;
      signal?: AbortSignal;
    }) => {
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

      if (inFlightListRef.current && !options?.isPostMutationRefresh) {
        return inFlightListRef.current;
      }

      const startEpoch = sessionEpochRef.current;
      const effectiveSignal = createWorkspaceSignal(options?.signal);

      if (options?.isManualRefresh && isMountedRef.current) {
        setIsRefreshing(true);
      }
      if (!options?.isPostMutationRefresh && isMountedRef.current) {
        setLoadError(null);
      }

      const task = (async () => {
        try {
          const response = await patientAppointmentsService.listAppointments(
            undefined,
            {
              token: activeToken,
              role: currentUserRole,
              refreshAccessToken,
              signal: effectiveSignal,
            }
          );

          if (
            !isMountedRef.current ||
            effectiveSignal.aborted ||
            sessionEpochRef.current !== startEpoch
          ) {
            return;
          }

          setAppointments(response.data);
          setHasLoadedOnce(true);
          setLoadError(null);
          setSessionExpired(false);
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

          if (!options?.isPostMutationRefresh) {
            setLoadError(
              error instanceof Error
                ? error.message
                : "Unable to load your appointments right now."
            );
          }
        } finally {
          inFlightListRef.current = null;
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

      inFlightListRef.current = task;
      return task;
    },
    [
      createWorkspaceSignal,
      currentUserId,
      currentUserRole,
      handleSessionInvalidated,
      refreshAccessToken,
    ]
  );

  React.useEffect(() => {
    if (hasSeededState || !canLoadAppointments || currentUserId === undefined) {
      return;
    }

    const userIdStr = String(currentUserId);
    if (lastLoadedUserIdRef.current === userIdStr) {
      return;
    }

    const controller = new AbortController();
    void loadAppointments({ signal: controller.signal });

    return () => {
      controller.abort();
    };
  }, [
    canLoadAppointments,
    currentUserId,
    hasSeededState,
    loadAppointments,
  ]);

  const fetchDoctorSummaryForDetail = React.useCallback(
    async (doctorId: number) => {
      const cached = doctorSummaryCacheRef.current.get(doctorId);
      if (cached) {
        setDoctorSummaries((prev) =>
          prev[doctorId] ? prev : { ...prev, [doctorId]: cached }
        );
        setIsDoctorLoading(false);
        setDoctorError(null);
        return;
      }

      const activeToken =
        accessTokenRef.current ?? readStoredPatientAccessToken();
      if (!activeToken || currentUserRole !== "PATIENT") {
        await handleSessionInvalidated();
        return;
      }

      detailDoctorAbortRef.current?.abort();
      const controller = new AbortController();
      detailDoctorAbortRef.current = controller;

      const startEpoch = sessionEpochRef.current;
      const signal = createWorkspaceSignal(controller.signal);

      setIsDoctorLoading(true);
      setDoctorError(null);

      try {
        const response = await patientAppointmentsService.getDoctorSummary(
          doctorId,
          {
            token: activeToken,
            role: currentUserRole,
            refreshAccessToken,
            signal,
          }
        );

        if (
          !isMountedRef.current ||
          signal.aborted ||
          sessionEpochRef.current !== startEpoch ||
          detailDoctorIdRef.current !== doctorId
        ) {
          return;
        }

        doctorSummaryCacheRef.current.set(doctorId, response.data);
        setDoctorSummaries((prev) => ({
          ...prev,
          [doctorId]: response.data,
        }));
      } catch (error) {
        if (
          !isMountedRef.current ||
          signal.aborted ||
          sessionEpochRef.current !== startEpoch ||
          detailDoctorIdRef.current !== doctorId ||
          isAbortError(error)
        ) {
          return;
        }

        if (isUnauthorizedError(error)) {
          await handleSessionInvalidated();
          return;
        }

        setDoctorError(
          error instanceof Error
            ? error.message
            : "Doctor profile details could not be loaded."
        );
      } finally {
        if (
          isMountedRef.current &&
          sessionEpochRef.current === startEpoch &&
          detailDoctorIdRef.current === doctorId &&
          !signal.aborted
        ) {
          setIsDoctorLoading(false);
        }
      }
    },
    [
      createWorkspaceSignal,
      currentUserRole,
      handleSessionInvalidated,
      refreshAccessToken,
    ]
  );

  const handleOpenDetail = (appointment: PatientAppointment) => {
    detailDoctorIdRef.current = appointment.doctorId;
    setDetailAppointment(appointment);
    setDoctorError(null);
    void fetchDoctorSummaryForDetail(appointment.doctorId);
  };

  const handleCloseDetail = () => {
    detailDoctorIdRef.current = null;
    detailDoctorAbortRef.current?.abort();
    detailDoctorAbortRef.current = null;
    setDetailAppointment(null);
    setIsDoctorLoading(false);
    setDoctorError(null);
  };

  const handleLoadAvailableSlots = React.useCallback(
    async (
      doctorId: number,
      externalSignal?: AbortSignal
    ): Promise<PatientDoctorAvailableSlot[]> => {
      const activeToken =
        accessTokenRef.current ?? readStoredPatientAccessToken();
      if (!activeToken || currentUserRole !== "PATIENT") {
        await handleSessionInvalidated();
        throw new Error("Your patient session has expired.");
      }

      const startEpoch = sessionEpochRef.current;
      const signal = createWorkspaceSignal(externalSignal);

      try {
        const response =
          await patientAppointmentsService.getDoctorAvailableSlots(
            doctorId,
            undefined,
            {
              token: activeToken,
              role: currentUserRole,
              refreshAccessToken,
              signal,
            }
          );

        if (sessionEpochRef.current !== startEpoch) {
          return [];
        }

        return response.data;
      } catch (error) {
        if (isUnauthorizedError(error)) {
          await handleSessionInvalidated();
        }
        throw error;
      }
    },
    [
      createWorkspaceSignal,
      currentUserRole,
      handleSessionInvalidated,
      refreshAccessToken,
    ]
  );

  const handleConfirmCancel = React.useCallback(
    async (
      appointmentId: number,
      payload: PatientAppointmentCancelRequest
    ): Promise<PatientAppointment> => {
      const activeToken =
        accessTokenRef.current ?? readStoredPatientAccessToken();
      if (!activeToken || currentUserRole !== "PATIENT") {
        await handleSessionInvalidated();
        throw new Error("Your patient session has expired.");
      }

      const startEpoch = sessionEpochRef.current;
      const signal = createWorkspaceSignal();

      try {
        const response = await patientAppointmentsService.cancelAppointment(
          appointmentId,
          payload,
          {
            token: activeToken,
            role: currentUserRole,
            refreshAccessToken,
            signal,
          }
        );

        if (
          isMountedRef.current &&
          !signal.aborted &&
          sessionEpochRef.current === startEpoch
        ) {
          setAppointments((prev) =>
            mergeUpdatedAppointment(prev, response.data)
          );
          setDetailAppointment((prev) =>
            prev && prev.id === appointmentId ? response.data : prev
          );
          const cancelMsg =
            response.message || "Appointment cancelled successfully.";
          setActionSuccessMessage(cancelMsg);
          showToast({
            variant: "warning",
            title: "Appointment Cancelled",
            message: cancelMsg,
          });
          void loadAppointments({ isPostMutationRefresh: true });
        }

        return response.data;
      } catch (error) {
        if (isUnauthorizedError(error)) {
          await handleSessionInvalidated();
        }
        throw error;
      }
    },
    [
      createWorkspaceSignal,
      currentUserRole,
      handleSessionInvalidated,
      loadAppointments,
      refreshAccessToken,
      showToast,
    ]
  );

  const handleConfirmReschedule = React.useCallback(
    async (
      appointmentId: number,
      payload: PatientAppointmentRescheduleRequest
    ): Promise<PatientAppointment> => {
      const activeToken =
        accessTokenRef.current ?? readStoredPatientAccessToken();
      if (!activeToken || currentUserRole !== "PATIENT") {
        await handleSessionInvalidated();
        throw new Error("Your patient session has expired.");
      }

      const startEpoch = sessionEpochRef.current;
      const signal = createWorkspaceSignal();

      try {
        const response = await patientAppointmentsService.rescheduleAppointment(
          appointmentId,
          payload,
          {
            token: activeToken,
            role: currentUserRole,
            refreshAccessToken,
            signal,
          }
        );

        if (
          isMountedRef.current &&
          !signal.aborted &&
          sessionEpochRef.current === startEpoch
        ) {
          setAppointments((prev) =>
            mergeUpdatedAppointment(prev, response.data)
          );
          setDetailAppointment((prev) =>
            prev && prev.id === appointmentId ? response.data : prev
          );
          const reschedMsg =
            response.message ||
            "Reschedule request submitted for doctor review.";
          setActionSuccessMessage(reschedMsg);
          showToast({
            variant: "info",
            title: "Reschedule Requested",
            message: reschedMsg,
          });
          void loadAppointments({ isPostMutationRefresh: true });
        }

        return response.data;
      } catch (error) {
        if (isUnauthorizedError(error)) {
          await handleSessionInvalidated();
        }
        throw error;
      }
    },
    [
      createWorkspaceSignal,
      currentUserRole,
      handleSessionInvalidated,
      loadAppointments,
      refreshAccessToken,
      showToast,
    ]
  );

  const effectiveNow = referenceNow ?? (isHydrated ? mountedNow : undefined);

  const categoryCounts = React.useMemo(() => {
    const upcoming = selectAppointmentsByCategory(appointments, "upcoming", {
      now: effectiveNow,
    }).length;
    const completed = selectAppointmentsByCategory(
      appointments,
      "completed"
    ).length;
    const cancelledRejected = selectAppointmentsByCategory(
      appointments,
      "cancelled_rejected"
    ).length;
    const all = appointments.length;

    return {
      upcoming,
      completed,
      cancelled_rejected: cancelledRejected,
      all,
    };
  }, [appointments, effectiveNow]);

  const filteredAppointments = React.useMemo(
    () =>
      filterPatientAppointments(appointments, {
        category,
        status: statusFilter,
        consultationType: consultationFilter,
        search: searchQuery,
        date: dateFilter,
        now: effectiveNow,
      }),
    [
      appointments,
      category,
      consultationFilter,
      dateFilter,
      effectiveNow,
      searchQuery,
      statusFilter,
    ]
  );

  const hasActiveFilters = Boolean(
    searchQuery.trim() ||
      consultationFilter !== "ALL" ||
      statusFilter !== "ALL" ||
      dateFilter.trim()
  );

  const handleClearFilters = () => {
    setSearchQuery("");
    setConsultationFilter("ALL");
    setStatusFilter("ALL");
    setDateFilter("");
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
              For your security, please sign in again to manage your
              appointments.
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

  const categoryEmpty = getCategoryEmptyCopy(category);
  const activeDetailDoctorSummary = detailAppointment
    ? (doctorSummaries[detailAppointment.doctorId] ?? null)
    : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Appointments"
        description="Track scheduled consultations, inspect visit details, join virtual calls, reschedule, or cancel upcoming visits."
        actions={
          <>
            <Button
              type="button"
              size="sm"
              variant="outline"
              isLoading={isRefreshing}
              disabled={isInitialLoading}
              onClick={() => void loadAppointments({ isManualRefresh: true })}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Refresh
            </Button>
            <Link
              href={PATIENT_ROUTES.dashboard}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Dashboard
            </Link>
          </>
        }
      />

      {actionSuccessMessage && (
        <Alert variant="success" title="Appointment updated">
          <div className="flex items-start justify-between gap-3">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              {actionSuccessMessage}
            </span>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => setActionSuccessMessage(null)}
              className="rounded p-0.5 text-teal-700 transition-colors hover:bg-teal-100"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </Alert>
      )}

      {isInitialLoading ? (
        <AppointmentsWorkspaceSkeleton />
      ) : loadError && !hasLoadedOnce ? (
        <Alert variant="error" title="Unable to load appointments">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span>{loadError}</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setIsInitialLoading(true);
                void loadAppointments();
              }}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Retry
            </Button>
          </div>
        </Alert>
      ) : (
        <>
          {loadError && hasLoadedOnce && (
            <Alert variant="warning" title="Could not refresh appointments">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <span>{loadError} Showing your most recently loaded list.</span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void loadAppointments({ isManualRefresh: true })}
                  leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                >
                  Retry
                </Button>
              </div>
            </Alert>
          )}

          {/* Summary KPI Cards */}
          <section
            aria-label="Appointment summary counts"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <Card
              padding="md"
              className="flex items-start justify-between gap-4"
            >
              <div className="space-y-1">
                <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
                  Total Appointments
                </p>
                <p className="text-2xl font-semibold tracking-tight text-slate-900">
                  {categoryCounts.all}
                </p>
                <p className="text-xs text-slate-500">
                  All consultation records
                </p>
              </div>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-sky-100 bg-sky-50 text-sky-600">
                <Calendar className="h-5 w-5" aria-hidden="true" />
              </div>
            </Card>

            <Card
              padding="md"
              className="flex items-start justify-between gap-4"
            >
              <div className="space-y-1">
                <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
                  Upcoming
                </p>
                <p className="text-2xl font-semibold tracking-tight text-slate-900">
                  {categoryCounts.upcoming}
                </p>
                <p className="text-xs text-slate-500">
                  Pending, approved, or rescheduled
                </p>
              </div>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-teal-100 bg-teal-50 text-teal-600">
                <CalendarClock className="h-5 w-5" aria-hidden="true" />
              </div>
            </Card>

            <Card
              padding="md"
              className="flex items-start justify-between gap-4"
            >
              <div className="space-y-1">
                <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
                  Completed
                </p>
                <p className="text-2xl font-semibold tracking-tight text-slate-900">
                  {categoryCounts.completed}
                </p>
                <p className="text-xs text-slate-500">
                  Finished consultations
                </p>
              </div>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-100 bg-emerald-50 text-emerald-600">
                <CalendarCheck2 className="h-5 w-5" aria-hidden="true" />
              </div>
            </Card>

            <Card
              padding="md"
              className="flex items-start justify-between gap-4"
            >
              <div className="space-y-1">
                <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
                  Cancelled &amp; Declined
                </p>
                <p className="text-2xl font-semibold tracking-tight text-slate-900">
                  {categoryCounts.cancelled_rejected}
                </p>
                <p className="text-xs text-slate-500">
                  Closed or declined visits
                </p>
              </div>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-slate-600">
                <Ban className="h-5 w-5" aria-hidden="true" />
              </div>
            </Card>
          </section>

          {/* Categories & Client-Side Filters */}
          <Card padding="md" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div
                role="tablist"
                aria-label="Appointment categories"
                className="flex flex-wrap gap-2"
              >
                {CATEGORY_TABS.map((tab) => {
                  const isActive = category === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setCategory(tab.key)}
                      className={cn(
                        "inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors sm:text-sm",
                        isActive
                          ? "border-sky-200 bg-sky-50 text-sky-700"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                      )}
                    >
                      <span>{tab.label}</span>
                      <Badge
                        variant={isActive ? "primary" : "neutral"}
                        className="px-2 py-0 text-[11px]"
                      >
                        {categoryCounts[tab.key]}
                      </Badge>
                    </button>
                  );
                })}
              </div>

              {hasActiveFilters && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={handleClearFilters}
                >
                  Clear filters
                </Button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
              <Input
                type="search"
                aria-label="Search appointments"
                placeholder="Search doctor or reason..."
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                leftAddon={<Search className="h-4 w-4" aria-hidden="true" />}
              />

              <Select
                aria-label="Filter by consultation type"
                options={CONSULTATION_TYPE_OPTIONS}
                value={consultationFilter}
                onChange={(event) =>
                  setConsultationFilter(
                    event.target.value as PatientConsultationType | "ALL"
                  )
                }
              />

              <Select
                aria-label="Filter by appointment status"
                options={STATUS_FILTER_OPTIONS}
                value={statusFilter}
                onChange={(event) =>
                  setStatusFilter(
                    event.target.value as PatientAppointmentStatus | "ALL"
                  )
                }
              />

              <Input
                type="date"
                aria-label="Filter by appointment date"
                value={dateFilter}
                onChange={(event) => setDateFilter(event.target.value)}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>
                Showing{" "}
                <strong className="font-medium text-slate-700">
                  {filteredAppointments.length}
                </strong>{" "}
                of{" "}
                <strong className="font-medium text-slate-700">
                  {categoryCounts[category]}
                </strong>{" "}
                {category === "all"
                  ? "total appointments"
                  : `${CATEGORY_TABS.find((t) => t.key === category)?.label.toLowerCase()} appointments`}
              </span>
              {dateFilter && (
                <span>
                  Filtered date:{" "}
                  <strong className="font-medium text-slate-700">
                    {formatDateOnlyConsistent(dateFilter, {
                      includeWeekday: true,
                      includeYear: true,
                    })}
                  </strong>
                </span>
              )}
            </div>
          </Card>

          {/* Appointment List or Empty State */}
          {appointments.length === 0 ? (
            <Card padding="lg">
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <CalendarClock
                  className="h-10 w-10 text-slate-300"
                  aria-hidden="true"
                />
                <h2 className="mt-3 text-base font-semibold text-slate-900">
                  No appointments yet
                </h2>
                <p className="mt-1 max-w-md text-sm text-slate-500">
                  You do not have any consultation bookings on your account yet.
                  Scheduled visits and requests will appear here automatically.
                </p>
              </div>
            </Card>
          ) : filteredAppointments.length === 0 ? (
            <Card padding="lg">
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <CalendarClock
                  className="h-10 w-10 text-slate-300"
                  aria-hidden="true"
                />
                <h2 className="mt-3 text-base font-semibold text-slate-900">
                  {hasActiveFilters
                    ? "No matching appointments"
                    : categoryEmpty.title}
                </h2>
                <p className="mt-1 max-w-md text-sm text-slate-500">
                  {hasActiveFilters
                    ? "Try adjusting your search keywords, status, consultation mode, or date filter."
                    : categoryEmpty.description}
                </p>
                {hasActiveFilters && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="mt-4"
                    onClick={handleClearFilters}
                  >
                    Clear filters
                  </Button>
                )}
              </div>
            </Card>
          ) : (
            <ul className="space-y-3" aria-label="Patient appointments list">
              {filteredAppointments.map((appointment) => {
                const doctorName =
                  appointment.doctor?.fullName ||
                  `Doctor #${appointment.doctorId}`;
                const isVirtual = appointment.consultationType === "VIRTUAL";
                const canJoinMeeting = canJoinAppointmentMeeting(appointment);
                const canReschedule = canRescheduleAppointment(appointment);
                const canCancel = canCancelAppointment(appointment);

                return (
                  <li key={appointment.id}>
                    <Card
                      padding="md"
                      className="transition-colors hover:border-slate-300"
                    >
                      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                        <div className="min-w-0 flex-1 space-y-2">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <h2 className="text-base font-semibold text-slate-900">
                              {doctorName}
                            </h2>
                            <PatientAppointmentStatusBadge
                              status={appointment.status}
                            />
                            <Badge variant="neutral">#{appointment.id}</Badge>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600 sm:text-sm">
                            <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                              <Calendar
                                className="h-3.5 w-3.5 text-sky-600"
                                aria-hidden="true"
                              />
                              {formatDateOnlyConsistent(
                                appointment.appointmentDate,
                                { includeWeekday: true, includeYear: true }
                              )}
                            </span>

                            <span className="inline-flex items-center gap-1.5">
                              <Clock
                                className="h-3.5 w-3.5 text-slate-400"
                                aria-hidden="true"
                              />
                              {formatClockTime(appointment.startTime)} –{" "}
                              {formatClockTime(appointment.endTime)}
                            </span>

                            <span className="inline-flex items-center gap-1.5">
                              {isVirtual ? (
                                <Video
                                  className="h-3.5 w-3.5 text-sky-600"
                                  aria-hidden="true"
                                />
                              ) : (
                                <MapPin
                                  className="h-3.5 w-3.5 text-teal-600"
                                  aria-hidden="true"
                                />
                              )}
                              {isVirtual ? "Virtual Video" : "In-Person"}
                            </span>
                          </div>

                          {appointment.reasonForVisit && (
                            <p className="text-sm text-slate-600">
                              <span className="font-medium text-slate-700">
                                Reason:
                              </span>{" "}
                              {appointment.reasonForVisit}
                            </p>
                          )}

                          {appointment.status === "RESCHEDULE_REQUESTED" && (
                            <p className="text-xs font-medium text-cyan-800">
                              Reschedule request pending doctor approval
                              {appointment.rescheduleRequestedDate
                                ? ` (${formatDateOnlyConsistent(
                                    appointment.rescheduleRequestedDate,
                                    { includeWeekday: true, includeYear: true }
                                  )}${
                                    appointment.rescheduleRequestedTime
                                      ? ` at ${formatClockTime(
                                          appointment.rescheduleRequestedTime
                                        )}`
                                      : ""
                                  })`
                                : "."}
                            </p>
                          )}

                          {appointment.rejectionReason &&
                            (appointment.status === "CANCELLED" ||
                              appointment.status === "REJECTED") && (
                              <p className="text-xs text-slate-500">
                                <span className="font-medium text-slate-700">
                                  {appointment.status === "CANCELLED"
                                    ? "Cancellation reason:"
                                    : "Decline reason:"}
                                </span>{" "}
                                {appointment.rejectionReason}
                              </p>
                            )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 lg:shrink-0 lg:justify-end">
                          {canJoinMeeting && appointment.meetingLink && (
                            <a
                              href={appointment.meetingLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-3 text-xs font-medium text-white shadow-xs transition-colors hover:bg-sky-700"
                            >
                              Join Meeting
                              <ExternalLink
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            </a>
                          )}

                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => handleOpenDetail(appointment)}
                            leftIcon={
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            }
                          >
                            View Details
                          </Button>

                          {canReschedule && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => setRescheduleTarget(appointment)}
                            >
                              Reschedule
                            </Button>
                          )}

                          {canCancel && (
                            <Button
                              type="button"
                              size="sm"
                              variant="danger"
                              onClick={() => setCancelTarget(appointment)}
                            >
                              Cancel
                            </Button>
                          )}
                        </div>
                      </div>
                    </Card>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      {/* Detail Modal */}
      <PatientAppointmentDetailModal
        isOpen={detailAppointment !== null}
        appointment={detailAppointment}
        doctorSummary={activeDetailDoctorSummary}
        isDoctorLoading={isDoctorLoading}
        doctorError={doctorError}
        onRetryDoctorSummary={
          detailAppointment
            ? () => void fetchDoctorSummaryForDetail(detailAppointment.doctorId)
            : undefined
        }
        onClose={handleCloseDetail}
        onRequestCancel={(appointment) => {
          handleCloseDetail();
          setCancelTarget(appointment);
        }}
        onRequestReschedule={(appointment) => {
          handleCloseDetail();
          setRescheduleTarget(appointment);
        }}
      />

      {/* Cancel Modal */}
      <PatientAppointmentCancelModal
        isOpen={cancelTarget !== null}
        appointment={cancelTarget}
        onClose={() => setCancelTarget(null)}
        onConfirmCancel={handleConfirmCancel}
      />

      {/* Reschedule Modal */}
      <PatientAppointmentRescheduleModal
        isOpen={rescheduleTarget !== null}
        appointment={rescheduleTarget}
        onClose={() => setRescheduleTarget(null)}
        loadAvailableSlots={handleLoadAvailableSlots}
        onSubmitReschedule={handleConfirmReschedule}
        referenceNow={effectiveNow}
      />
    </div>
  );
}
