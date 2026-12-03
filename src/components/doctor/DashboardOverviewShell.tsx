"use client";

import * as React from "react";
import Link from "next/link";
import {
  Activity,
  CalendarCheck,
  CalendarClock,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  Loader2,
  MessageSquare,
  RefreshCw,
  Users,
  Wallet,
} from "lucide-react";
import { DOCTOR_ROUTES } from "@/constants";
import { useToast } from "@/context";
import { useAuth } from "@/hooks";
import { cn } from "@/lib/cn";
import { filterDoctorAppointments } from "@/lib/doctor-appointments.validators";
import {
  buildAvailabilitySummary,
  buildRecentAppointmentActivity,
  computeDashboardStats,
} from "@/lib/doctor-dashboard.helpers";
import { getTodayDateInTimezone } from "@/lib/doctor-availability.validators";
import { env } from "@/lib/env";
import {
  formatDateOnly,
  formatDateTime,
  formatTimeOnly,
} from "@/lib/formatters";
import {
  doctorAppointmentsService,
  doctorAvailabilityService,
  doctorPatientsService,
  doctorProfileService,
  paymentsService,
} from "@/services";
import type {
  DoctorAppointment,
  DoctorAvailabilityConfig,
  DoctorProfile,
} from "@/types";
import { PageHeader } from "@/components/layout";
import { ClinicalBreakdownCard } from "@/components/shared/ClinicalChartCard";
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DataTable,
  type DataTableColumn,
} from "@/components/ui";
import { StatCard } from "./StatCard";
import {
  AppointmentActionModal,
  type AppointmentActionModalType,
} from "./appointments/AppointmentActionModal";
import { AppointmentDetailsModal } from "./appointments/AppointmentDetailsModal";
import {
  AppointmentModeBadge,
  AppointmentStatusBadge,
  getAppointmentStatusLabel,
} from "./appointments/AppointmentStatusBadge";

type DashboardQueueTab = "upcoming" | "today" | "pending";

export function DashboardOverviewShell() {
  const { doctor, token, syncDoctorProfile } = useAuth();
  const { showToast } = useToast();

  const [profile, setProfile] = React.useState<DoctorProfile | null>(doctor);
  const [appointments, setAppointments] = React.useState<DoctorAppointment[]>(
    []
  );
  const [availability, setAvailability] =
    React.useState<DoctorAvailabilityConfig | null>(null);
  const [patientTotal, setPatientTotal] = React.useState<number | null>(null);
  const [earningsSummary, setEarningsSummary] = React.useState<{
    totalEarnings: number;
    currency: string;
    totalTransactions: number;
  } | null>(null);

  const [isInitialLoading, setIsInitialLoading] = React.useState(true);
  const [isRefreshing, setIsRefreshing] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  const [queueTab, setQueueTab] =
    React.useState<DashboardQueueTab>("upcoming");
  const [selectedDetailsId, setSelectedDetailsId] = React.useState<
    string | null
  >(null);
  const [busyAppointmentId, setBusyAppointmentId] = React.useState<
    string | null
  >(null);
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = React.useState<string | null>(null);
  const [modalAction, setModalAction] = React.useState<{
    type: AppointmentActionModalType;
    appointment: DoctorAppointment;
  } | null>(null);
  const [modalError, setModalError] = React.useState<string | null>(null);

  const syncRef = React.useRef(syncDoctorProfile);
  React.useEffect(() => {
    syncRef.current = syncDoctorProfile;
  }, [syncDoctorProfile]);

  const loadDashboardData = React.useCallback(async () => {
    setIsRefreshing(true);
    setLoadError(null);

    try {
      const [apptsRes, availRes, profileRes, patientsRes, earningsRes] =
        await Promise.all([
          doctorAppointmentsService.listAppointments(
            undefined,
            token ?? undefined
          ),
          doctorAvailabilityService.getAvailability(token ?? undefined),
          doctorProfileService.getProfile(token ?? undefined).catch(() => null),
          doctorPatientsService
            .listPatients(undefined, token ?? undefined)
            .catch(() => null),
          paymentsService.getDoctorEarnings(token).catch(() => null),
        ]);

      setAppointments(apptsRes.data);
      setAvailability(availRes.data);
      if (profileRes?.data) {
        setProfile(profileRes.data);
        syncRef.current(profileRes.data);
      }
      if (patientsRes?.data) {
        setPatientTotal(patientsRes.data.total ?? patientsRes.data.items.length);
      }
      if (earningsRes?.data) {
        setEarningsSummary({
          totalEarnings: earningsRes.data.totalEarnings,
          currency: earningsRes.data.currency,
          totalTransactions: earningsRes.data.totalSuccessfulPayments,
        });
      }
    } catch (error) {
      setLoadError(
        error instanceof Error
          ? error.message
          : "Unable to load doctor dashboard data."
      );
    } finally {
      setIsRefreshing(false);
      setIsInitialLoading(false);
    }
  }, [token]);

  React.useEffect(() => {
    let active = true;

    async function hydrateDashboard() {
      try {
        const [apptsRes, availRes, profileRes, patientsRes, earningsRes] =
          await Promise.all([
            doctorAppointmentsService.listAppointments(
              undefined,
              token ?? undefined
            ),
            doctorAvailabilityService.getAvailability(token ?? undefined),
            doctorProfileService.getProfile(token ?? undefined).catch(() => null),
            doctorPatientsService
              .listPatients(undefined, token ?? undefined)
              .catch(() => null),
            paymentsService.getDoctorEarnings(token).catch(() => null),
          ]);

        if (!active) return;
        setAppointments(apptsRes.data);
        setAvailability(availRes.data);
        if (profileRes?.data) {
          setProfile(profileRes.data);
          syncRef.current(profileRes.data);
        }
        if (patientsRes?.data) {
          setPatientTotal(
            patientsRes.data.total ?? patientsRes.data.items.length
          );
        }
        if (earningsRes?.data) {
          setEarningsSummary({
            totalEarnings: earningsRes.data.totalEarnings,
            currency: earningsRes.data.currency,
            totalTransactions: earningsRes.data.totalSuccessfulPayments,
          });
        }
        setLoadError(null);
      } catch (error) {
        if (!active) return;
        setLoadError(
          error instanceof Error
            ? error.message
            : "Unable to load doctor dashboard data."
        );
      } finally {
        if (active) setIsInitialLoading(false);
      }
    }

    hydrateDashboard();

    return () => {
      active = false;
    };
  }, [token]);

  const activeProfile = profile ?? doctor;
  const timezone = availability?.timezone;

  const stats = React.useMemo(
    () => computeDashboardStats(appointments, timezone),
    [appointments, timezone]
  );

  const todayDate = React.useMemo(
    () => getTodayDateInTimezone(timezone),
    [timezone]
  );

  const upcomingList = React.useMemo(
    () =>
      filterDoctorAppointments(
        appointments,
        { filter: "upcoming" },
        timezone
      ),
    [appointments, timezone]
  );

  const todayList = React.useMemo(
    () =>
      filterDoctorAppointments(appointments, { date: todayDate }, timezone),
    [appointments, todayDate, timezone]
  );

  const pendingList = React.useMemo(
    () =>
      filterDoctorAppointments(
        appointments,
        { filter: "pending" },
        timezone
      ),
    [appointments, timezone]
  );

  const displayedAppointments = React.useMemo(() => {
    switch (queueTab) {
      case "today":
        return todayList;
      case "pending":
        return pendingList;
      case "upcoming":
      default:
        return upcomingList;
    }
  }, [pendingList, queueTab, todayList, upcomingList]);

  const recentActivity = React.useMemo(
    () => buildRecentAppointmentActivity(appointments, 6),
    [appointments]
  );

  const availabilitySummary = React.useMemo(
    () =>
      buildAvailabilitySummary(
        availability,
        Boolean(activeProfile?.isAvailable)
      ),
    [activeProfile?.isAvailable, availability]
  );

  const selectedAppointment = React.useMemo(
    () => appointments.find((a) => a.id === selectedDetailsId) ?? null,
    [appointments, selectedDetailsId]
  );

  const replaceUpdatedAppointment = (updated: DoctorAppointment) => {
    setAppointments((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
  };

  const handleApprove = async (appointment: DoctorAppointment) => {
    setActionError(null);
    setActionSuccess(null);
    setBusyAppointmentId(appointment.id);

    try {
      const response = await doctorAppointmentsService.approveAppointment(
        appointment.id,
        availability,
        token ?? undefined
      );
      replaceUpdatedAppointment(response.data.appointment);
      setActionSuccess(response.data.notificationNotice);
      showToast({
        variant: "success",
        title: "Appointment Approved",
        message: response.data.notificationNotice,
      });
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : "Could not approve this appointment.";
      setActionError(msg);
      showToast({ variant: "error", title: "Approval Failed", message: msg });
    } finally {
      setBusyAppointmentId(null);
    }
  };

  const handleStartConsultation = async (appointment: DoctorAppointment) => {
    setActionError(null);
    setActionSuccess(null);
    setBusyAppointmentId(appointment.id);

    try {
      const response = await doctorAppointmentsService.startConsultation(
        appointment.id,
        token ?? undefined
      );
      replaceUpdatedAppointment(response.data.appointment);
      setActionSuccess(response.data.notificationNotice);
      showToast({
        variant: "info",
        title: "Consultation Started",
        message: response.data.notificationNotice,
      });
      if (
        response.data.appointment.meetingUrl &&
        typeof window !== "undefined"
      ) {
        window.open(
          response.data.appointment.meetingUrl,
          "_blank",
          "noopener,noreferrer"
        );
      }
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : "Could not start virtual consultation.";
      setActionError(msg);
      showToast({
        variant: "error",
        title: "Start Consultation Failed",
        message: msg,
      });
    } finally {
      setBusyAppointmentId(null);
    }
  };

  const handleComplete = async (appointment: DoctorAppointment) => {
    setActionError(null);
    setActionSuccess(null);
    setBusyAppointmentId(appointment.id);

    try {
      const response = await doctorAppointmentsService.completeAppointment(
        appointment.id,
        token ?? undefined
      );
      replaceUpdatedAppointment(response.data.appointment);
      setActionSuccess(response.data.notificationNotice);
      showToast({
        variant: "success",
        title: "Appointment Completed",
        message: response.data.notificationNotice,
      });
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : "Could not mark appointment as completed.";
      setActionError(msg);
      showToast({ variant: "error", title: "Completion Failed", message: msg });
    } finally {
      setBusyAppointmentId(null);
    }
  };

  const openModalAction = (
    type: AppointmentActionModalType,
    appointment: DoctorAppointment
  ) => {
    setModalError(null);
    setActionError(null);
    setActionSuccess(null);
    setModalAction({ type, appointment });
  };

  const handleConfirmReject = async (reason?: string) => {
    if (!modalAction) return;
    setModalError(null);
    setBusyAppointmentId(modalAction.appointment.id);

    try {
      const response = await doctorAppointmentsService.rejectAppointment(
        modalAction.appointment.id,
        { reason },
        token ?? undefined
      );
      replaceUpdatedAppointment(response.data.appointment);
      setActionSuccess(response.data.notificationNotice);
      setModalAction(null);
    } catch (error) {
      setModalError(
        error instanceof Error
          ? error.message
          : "Could not reject appointment request."
      );
    } finally {
      setBusyAppointmentId(null);
    }
  };

  const handleConfirmReschedule = async (
    proposedAt: string,
    reason?: string,
    newSlotId?: string
  ) => {
    if (!modalAction) return;
    setModalError(null);
    setBusyAppointmentId(modalAction.appointment.id);

    try {
      const response = await doctorAppointmentsService.requestReschedule(
        modalAction.appointment.id,
        { proposedAt, reason, newSlotId },
        availability,
        token ?? undefined
      );
      replaceUpdatedAppointment(response.data.appointment);
      setActionSuccess(response.data.notificationNotice);
      setModalAction(null);
    } catch (error) {
      setModalError(
        error instanceof Error
          ? error.message
          : "Could not submit reschedule proposal."
      );
    } finally {
      setBusyAppointmentId(null);
    }
  };

  const handleConfirmCancel = async (reason?: string) => {
    if (!modalAction) return;
    setModalError(null);
    setBusyAppointmentId(modalAction.appointment.id);

    try {
      const response = await doctorAppointmentsService.cancelAppointment(
        modalAction.appointment.id,
        { reason },
        token ?? undefined
      );
      replaceUpdatedAppointment(response.data.appointment);
      setActionSuccess(response.data.notificationNotice);
      setModalAction(null);
    } catch (error) {
      setModalError(
        error instanceof Error
          ? error.message
          : "Could not cancel appointment."
      );
    } finally {
      setBusyAppointmentId(null);
    }
  };

  const appointmentColumns: DataTableColumn<DoctorAppointment>[] = [
    {
      key: "patientName",
      header: "Patient",
      render: (row) => (
        <div className="flex items-center gap-2.5">
          <Avatar name={row.patientName} size="sm" />
          <span className="font-medium text-slate-900">{row.patientName}</span>
        </div>
      ),
    },
    {
      key: "date",
      header: "Date",
      render: (row) => (
        <span className="text-sm text-slate-700">
          {formatDateOnly(row.scheduledAt, timezone)}
        </span>
      ),
    },
    {
      key: "time",
      header: "Time",
      render: (row) => (
        <div>
          <p className="font-medium text-slate-800">
            {formatTimeOnly(row.scheduledAt, timezone)}
          </p>
          <p className="text-xs text-slate-500">{row.durationMinutes} min</p>
        </div>
      ),
    },
    {
      key: "mode",
      header: "Type",
      render: (row) => <AppointmentModeBadge mode={row.mode} />,
    },
    {
      key: "status",
      header: "Status",
      render: (row) => <AppointmentStatusBadge status={row.status} />,
    },
    {
      key: "actions",
      header: "Action",
      render: (row) => (
        <Button
          type="button"
          variant="outline"
          size="sm"
          leftIcon={<Eye className="h-3.5 w-3.5" />}
          onClick={() => {
            setActionError(null);
            setActionSuccess(null);
            setSelectedDetailsId(row.id);
          }}
        >
          View Details
        </Button>
      ),
    },
  ];

  if (isInitialLoading) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Doctor Dashboard"
          description="Loading today's clinical overview, appointments, and availability summary."
        />
        <Card className="flex flex-col items-center justify-center gap-3 py-14 text-center">
          <Loader2
            className="h-6 w-6 animate-spin text-sky-600"
            aria-hidden="true"
          />
          <p className="text-sm font-medium text-slate-700">
            Loading your clinical dashboard...
          </p>
        </Card>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Doctor Dashboard"
          description="Monitor today's schedule, consultations, and practice updates."
        />
        <Alert variant="error" title="Could not load dashboard">
          <div className="space-y-3">
            <p>{loadError}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={loadDashboardData}
            >
              Retry
            </Button>
          </div>
        </Alert>
      </div>
    );
  }

  const queueTabs: {
    key: DashboardQueueTab;
    label: string;
    count: number;
  }[] = [
    { key: "upcoming", label: "Upcoming", count: upcomingList.length },
    { key: "today", label: "Today's", count: todayList.length },
    { key: "pending", label: "Pending Requests", count: pendingList.length },
  ];

  const availabilityBadgeVariant =
    availabilitySummary?.statusLabel === "Available Today"
      ? "teal"
      : availabilitySummary?.statusLabel === "On Leave Today"
        ? "danger"
        : "neutral";

  const formattedDoctorName = activeProfile?.fullName
    ? /^dr\.?\s/i.test(activeProfile.fullName.trim())
      ? activeProfile.fullName.trim()
      : `Dr. ${activeProfile.fullName.trim()}`
    : null;

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-3xl border border-slate-200/85 bg-gradient-to-br from-[#0b1f3a] via-[#0e345a] to-[#0f766e] p-6 text-white shadow-md sm:p-7">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-teal-300/35 bg-teal-400/15 px-3 py-1 text-xs font-semibold text-teal-100">
              Doctor Clinical Workspace
            </span>
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {formattedDoctorName
                ? `Welcome back, ${formattedDoctorName}`
                : "Welcome back, Doctor"}
            </h1>
            <p className="max-w-2xl text-[15px] leading-relaxed text-sky-100/90">
              {activeProfile?.specialization
                ? `${activeProfile.specialization} • Overview of appointments, schedule availability, and clinical activity.`
                : "Monitor today's schedule, consultations, and practice updates."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              isLoading={isRefreshing}
              leftIcon={<RefreshCw className="h-4 w-4" />}
              onClick={loadDashboardData}
              className="border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white"
            >
              Refresh
            </Button>
            <Link href={DOCTOR_ROUTES.availability}>
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Clock className="h-4 w-4" />}
                className="border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white"
              >
                Manage Availability
              </Button>
            </Link>
            <Link href={DOCTOR_ROUTES.appointments}>
              <Button
                variant="primary"
                size="sm"
                leftIcon={<CalendarCheck className="h-4 w-4" />}
                className="bg-white text-[#0b1f3a] hover:bg-sky-50"
              >
                Manage Appointments
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {env.useMockAuth && (
        <Alert variant="info" title="Mock Overview Data Active">
          Appointment, availability, patient roster, earnings, and profile
          metrics reflect local mock records because{" "}
          <code>NEXT_PUBLIC_USE_MOCK_AUTH</code> is enabled.
        </Alert>
      )}

      <section
        aria-label="Key practice metrics"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
      >
        <StatCard
          label="Total Appointments"
          value={stats.totalAppointments}
          helperText="All appointments in queue"
          icon={CalendarCheck}
          accent="blue"
        />
        <StatCard
          label="Pending Requests"
          value={stats.pendingRequests}
          helperText="Awaiting doctor approval"
          icon={Clock}
          accent="teal"
        />
        <StatCard
          label="Today's Appointments"
          value={stats.todayAppointments}
          helperText={`Scheduled for ${formatDateOnly(todayDate, timezone)}`}
          icon={CalendarClock}
          accent="blue"
        />
        <StatCard
          label="Completed Appointments"
          value={stats.completedAppointments}
          helperText="Finished consultations"
          icon={CheckCircle2}
          accent="teal"
        />
        <StatCard
          label="Total Patients"
          value={patientTotal ?? stats.appointmentPatientsCount}
          helperText="Authorized care relationships"
          icon={Users}
          accent="blue"
        />
        <StatCard
          label="Consultation Earnings"
          value={
            earningsSummary
              ? `${earningsSummary.currency} ${earningsSummary.totalEarnings.toLocaleString()}`
              : "INR 0"
          }
          helperText={
            earningsSummary
              ? `${earningsSummary.totalTransactions} verified transactions`
              : "Verified consultation receipts"
          }
          icon={Wallet}
          accent="teal"
        />
      </section>

      <section
        aria-label="Clinical analytics overview"
        className="grid gap-6 lg:grid-cols-2"
      >
        <ClinicalBreakdownCard
          title="Appointment Status Distribution"
          description="Live distribution across pending, active, completed, and closed visits."
          totalLabel="Total Appointments"
          totalValue={appointments.length}
          badge={
            <Badge variant="primary" dot>
              Live Queue
            </Badge>
          }
          items={[
            {
              label: "Pending",
              value: appointments.filter(
                (a) =>
                  a.status === "scheduled" ||
                  a.status === "reschedule_requested"
              ).length,
              tone: "amber",
              sublabel: "Awaiting confirmation",
            },
            {
              label: "Approved & Active",
              value: appointments.filter(
                (a) =>
                  a.status === "confirmed" ||
                  a.status === "in_progress" ||
                  a.status === "rescheduled"
              ).length,
              tone: "sky",
              sublabel: "Scheduled or in session",
            },
            {
              label: "Completed",
              value: appointments.filter((a) => a.status === "completed").length,
              tone: "teal",
              sublabel: "Consultations finished",
            },
            {
              label: "Cancelled & Rejected",
              value: appointments.filter(
                (a) => a.status === "cancelled" || a.status === "rejected"
              ).length,
              tone: "slate",
              sublabel: "Closed without visit",
            },
          ]}
        />

        <ClinicalBreakdownCard
          title="Consultation Format Mix"
          description="Split between remote video consultations and in-person clinic visits."
          totalLabel="Scheduled Formats"
          totalValue={appointments.length}
          badge={
            <Badge variant="teal" dot>
              Care Delivery
            </Badge>
          }
          items={[
            {
              label: "Virtual Consultations",
              value: appointments.filter(
                (a) => a.mode === "video" || a.mode === "audio"
              ).length,
              tone: "sky",
              sublabel: "Online video & audio sessions",
            },
            {
              label: "In-Person Clinic",
              value: appointments.filter((a) => a.mode === "in_person").length,
              tone: "teal",
              sublabel: "Hospital & clinic visits",
            },
          ]}
        />
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Appointments Queue</CardTitle>
              <CardDescription>
                Switch between today&apos;s schedule, upcoming bookings, and
                pending approval requests.
              </CardDescription>
            </div>
            <Link href={DOCTOR_ROUTES.appointments}>
              <Button variant="ghost" size="sm">
                Manage Appointments
              </Button>
            </Link>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {queueTabs.map((tab) => {
                const active = queueTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setQueueTab(tab.key)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors",
                      active
                        ? "border-sky-600 bg-sky-600 text-white"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    )}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={cn(
                        "rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
                        active
                          ? "bg-white/20 text-white"
                          : "bg-slate-100 text-slate-600"
                      )}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="hidden md:block">
              <DataTable
                columns={appointmentColumns}
                data={displayedAppointments.slice(0, 6)}
                keyExtractor={(item) => item.id}
                emptyTitle={
                  queueTab === "today"
                    ? "No appointments scheduled today"
                    : queueTab === "pending"
                      ? "No pending appointment requests"
                      : "No upcoming appointments"
                }
                emptyDescription="New bookings and requests will appear here automatically."
              />
            </div>

            <div className="space-y-3 md:hidden">
              {displayedAppointments.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-8 text-center">
                  <p className="text-sm font-medium text-slate-900">
                    {queueTab === "today"
                      ? "No appointments scheduled today"
                      : queueTab === "pending"
                        ? "No pending appointment requests"
                        : "No upcoming appointments"}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    New bookings and requests will appear here automatically.
                  </p>
                </div>
              ) : (
                displayedAppointments.slice(0, 6).map((row) => (
                  <div
                    key={row.id}
                    className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={row.patientName} size="sm" />
                        <div>
                          <p className="text-sm font-semibold text-slate-900">
                            {row.patientName}
                          </p>
                          <p className="text-xs text-slate-500">
                            {formatDateOnly(row.scheduledAt, timezone)} •{" "}
                            {formatTimeOnly(row.scheduledAt, timezone)}
                          </p>
                        </div>
                      </div>
                      <AppointmentStatusBadge status={row.status} />
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <AppointmentModeBadge mode={row.mode} />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        leftIcon={<Eye className="h-3.5 w-3.5" />}
                        onClick={() => {
                          setActionError(null);
                          setActionSuccess(null);
                          setSelectedDetailsId(row.id);
                        }}
                      >
                        View Details
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Availability Summary</CardTitle>
                <CardDescription>
                  Today&apos;s hours and next bookable slots.
                </CardDescription>
              </div>
              {availabilitySummary && (
                <Badge variant={availabilityBadgeVariant} dot>
                  {availabilitySummary.statusLabel}
                </Badge>
              )}
            </CardHeader>

            <CardContent className="space-y-4">
              {!availabilitySummary ? (
                <p className="text-sm text-slate-500">
                  Availability schedule could not be resolved.
                </p>
              ) : (
                <>
                  <div className="space-y-1">
                    <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                      Today&apos;s Working Hours (
                      {formatDateOnly(availabilitySummary.todayDate, timezone)})
                    </p>
                    {availabilitySummary.workingIntervals.length === 0 ? (
                      <p className="text-sm text-slate-600">
                        No active working hours today
                        {availabilitySummary.sourceReason
                          ? ` (${availabilitySummary.sourceReason})`
                          : "."}
                      </p>
                    ) : (
                      <div className="space-y-1 text-sm text-slate-800">
                        <p className="font-medium">
                          {availabilitySummary.workingIntervals
                            .map((w) => `${w.startTime} – ${w.endTime}`)
                            .join(", ")}
                        </p>
                        {availabilitySummary.breaks.length > 0 && (
                          <p className="text-xs text-slate-500">
                            Breaks:{" "}
                            {availabilitySummary.breaks
                              .map((b) => `${b.startTime} – ${b.endTime}`)
                              .join(", ")}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                      {availabilitySummary.nextSlotsIsToday
                        ? "Next Available Slots Today"
                        : `Next Available Slots (${formatDateOnly(availabilitySummary.nextSlotsDate, timezone)})`}
                    </p>
                    {availabilitySummary.nextAvailableSlots.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        No open slots found in the next 7 days.
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {availabilitySummary.nextAvailableSlots.map((slot) => (
                          <span
                            key={`${slot.startTime}-${slot.endTime}`}
                            className="rounded-md border border-teal-200 bg-teal-50/70 px-2 py-1 font-mono text-xs font-medium text-teal-800"
                          >
                            {slot.startTime}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}

              <Link href={DOCTOR_ROUTES.availability} className="block pt-1">
                <Button variant="outline" size="sm" className="w-full">
                  Manage Availability
                </Button>
              </Link>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Recent Appointment Activity</CardTitle>
                <CardDescription>
                  Latest status changes from appointment history.
                </CardDescription>
              </div>
              <Activity
                className="h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
            </CardHeader>

            <CardContent className="space-y-3">
              {recentActivity.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-3.5 py-5 text-center text-xs text-slate-500">
                  No appointment activity recorded yet.
                </p>
              ) : (
                recentActivity.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActionError(null);
                      setActionSuccess(null);
                      setSelectedDetailsId(item.appointmentId);
                    }}
                    className="flex w-full items-start justify-between gap-2.5 rounded-lg border border-slate-100 bg-slate-50/50 p-2.5 text-left transition-colors hover:border-sky-200 hover:bg-sky-50/40"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="truncate text-xs font-semibold text-slate-900">
                        {item.patientName} —{" "}
                        <span className="text-sky-700">
                          {getAppointmentStatusLabel(item.toStatus)}
                        </span>
                      </p>
                      {item.note && (
                        <p className="truncate text-[11px] text-slate-500">
                          {item.note}
                        </p>
                      )}
                      <p className="text-[11px] text-slate-400">
                        {formatDateTime(item.changedAt, timezone)}
                      </p>
                    </div>
                  </button>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Workspace Shortcuts</CardTitle>
                <CardDescription>
                  Navigate across HealBytes clinical modules.
                </CardDescription>
              </div>
            </CardHeader>

            <CardContent className="space-y-2">
              {[
                {
                  label: "Consultation Queue",
                  href: DOCTOR_ROUTES.consultations,
                  badge: "Live",
                  variant: "teal" as const,
                  icon: Activity,
                },
                {
                  label: "Manage Appointments",
                  href: DOCTOR_ROUTES.appointments,
                  badge: "Active",
                  variant: "teal" as const,
                  icon: CalendarCheck,
                },
                {
                  label: "Manage Availability",
                  href: DOCTOR_ROUTES.availability,
                  badge: "Active",
                  variant: "teal" as const,
                  icon: Clock,
                },
                {
                  label: "View Patients",
                  href: DOCTOR_ROUTES.patients,
                  badge: "Active",
                  variant: "teal" as const,
                  icon: Users,
                },
                {
                  label: "View Prescriptions",
                  href: DOCTOR_ROUTES.prescriptions,
                  badge: "Active",
                  variant: "teal" as const,
                  icon: FileText,
                },
                {
                  label: "Open Messages",
                  href: DOCTOR_ROUTES.messages,
                  badge: "Active",
                  variant: "teal" as const,
                  icon: MessageSquare,
                },
                {
                  label: "Earnings & Payouts",
                  href: DOCTOR_ROUTES.earnings,
                  badge: "Active",
                  variant: "primary" as const,
                  icon: Wallet,
                },
              ].map((shortcut) => {
                const Icon = shortcut.icon;
                return (
                  <Link
                    key={shortcut.href}
                    href={shortcut.href}
                    className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/50 px-3.5 py-2.5 text-sm font-medium text-slate-700 transition-all hover:border-sky-200 hover:bg-sky-50/60 hover:text-sky-700"
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon
                        className="h-4 w-4 text-slate-400"
                        aria-hidden="true"
                      />
                      <span>{shortcut.label}</span>
                    </span>
                    <Badge variant={shortcut.variant}>{shortcut.badge}</Badge>
                  </Link>
                );
              })}
            </CardContent>
          </Card>
        </div>
      </div>

      <AppointmentDetailsModal
        appointment={selectedAppointment}
        isBusy={
          Boolean(selectedAppointment) &&
          busyAppointmentId === selectedAppointment?.id
        }
        actionError={actionError}
        actionSuccess={actionSuccess}
        onClose={() => setSelectedDetailsId(null)}
        onApprove={handleApprove}
        onOpenReject={(appt) => openModalAction("reject", appt)}
        onOpenReschedule={(appt) => openModalAction("reschedule", appt)}
        onStartConsultation={handleStartConsultation}
        onComplete={handleComplete}
        onOpenCancel={(appt) => openModalAction("cancel", appt)}
      />

      {modalAction && (
        <AppointmentActionModal
          key={`${modalAction.type}_${modalAction.appointment.id}`}
          isOpen={Boolean(modalAction)}
          actionType={modalAction.type}
          appointment={modalAction.appointment}
          allAppointments={appointments}
          availability={availability}
          isSubmitting={busyAppointmentId === modalAction.appointment.id}
          serverError={modalError}
          onClose={() => {
            setModalError(null);
            setModalAction(null);
          }}
          onConfirmReject={handleConfirmReject}
          onConfirmReschedule={handleConfirmReschedule}
          onConfirmCancel={handleConfirmCancel}
        />
      )}
    </div>
  );
}
