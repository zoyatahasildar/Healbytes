"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  Loader2,
  RefreshCw,
  Search,
  Video,
  XCircle,
} from "lucide-react";
import { DOCTOR_ROUTES } from "@/constants";
import { useToast } from "@/context";
import { useAuth } from "@/hooks";
import { cn } from "@/lib/cn";
import {
  computeAppointmentMetrics,
  filterDoctorAppointments,
  getAllowedAppointmentActions,
} from "@/lib/doctor-appointments.validators";
import { env } from "@/lib/env";
import { formatDateTime } from "@/lib/formatters";
import {
  doctorAppointmentsService,
  doctorAvailabilityService,
} from "@/services";
import type {
  AppointmentFilterTab,
  DoctorAppointment,
  DoctorAvailabilityConfig,
} from "@/types";
import { PageHeader } from "@/components/layout";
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
  Input,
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
} from "./appointments/AppointmentStatusBadge";

const FILTER_TABS: { key: AppointmentFilterTab; label: string }[] = [
  { key: "all", label: "All" },
  { key: "pending", label: "Pending" },
  { key: "approved", label: "Approved" },
  { key: "upcoming", label: "Upcoming" },
  { key: "completed", label: "Completed" },
  { key: "cancelled", label: "Cancelled" },
  { key: "rejected", label: "Rejected" },
];

export function DoctorAppointmentsWorkspace() {
  const { token } = useAuth();
  const { showToast } = useToast();

  const [appointments, setAppointments] = React.useState<DoctorAppointment[]>(
    []
  );
  const [availability, setAvailability] =
    React.useState<DoctorAvailabilityConfig | null>(null);

  const [isInitialLoading, setIsInitialLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  const [activeFilter, setActiveFilter] =
    React.useState<AppointmentFilterTab>("all");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [dateFilter, setDateFilter] = React.useState("");

  const [busyAppointmentId, setBusyAppointmentId] = React.useState<
    string | null
  >(null);
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = React.useState<string | null>(null);

  const [selectedDetailsId, setSelectedDetailsId] = React.useState<
    string | null
  >(null);
  const [modalAction, setModalAction] = React.useState<{
    type: AppointmentActionModalType;
    appointment: DoctorAppointment;
  } | null>(null);
  const [modalError, setModalError] = React.useState<string | null>(null);

  const reloadData = React.useCallback(async () => {
    setIsInitialLoading(true);
    setLoadError(null);

    try {
      const [apptsRes, availRes] = await Promise.all([
        doctorAppointmentsService.listAppointments(undefined, token ?? undefined),
        doctorAvailabilityService
          .getAvailability(token ?? undefined)
          .catch(() => null),
      ]);
      setAppointments(apptsRes.data);
      setAvailability(availRes?.data ?? null);
    } catch (error) {
      setLoadError(
        error instanceof Error
          ? error.message
          : "Unable to load appointments right now."
      );
    } finally {
      setIsInitialLoading(false);
    }
  }, [token]);

  React.useEffect(() => {
    let active = true;

    async function hydrateAppointments() {
      try {
        const [apptsRes, availRes] = await Promise.all([
          doctorAppointmentsService.listAppointments(
            undefined,
            token ?? undefined
          ),
          doctorAvailabilityService
            .getAvailability(token ?? undefined)
            .catch(() => null),
        ]);
        if (!active) return;
        setAppointments(apptsRes.data);
        setAvailability(availRes?.data ?? null);
        setLoadError(null);
      } catch (error) {
        if (!active) return;
        setLoadError(
          error instanceof Error
            ? error.message
            : "Unable to load appointments right now."
        );
      } finally {
        if (active) setIsInitialLoading(false);
      }
    }

    hydrateAppointments();

    return () => {
      active = false;
    };
  }, [token]);

  const metrics = React.useMemo(
    () => computeAppointmentMetrics(appointments),
    [appointments]
  );

  const filteredAppointments = React.useMemo(
    () =>
      filterDoctorAppointments(
        appointments,
        {
          filter: activeFilter,
          date: dateFilter,
          search: searchQuery,
        },
        availability?.timezone
      ),
    [activeFilter, appointments, availability?.timezone, dateFilter, searchQuery]
  );

  const tabCounts = React.useMemo(() => {
    const counts: Record<AppointmentFilterTab, number> = {
      all: appointments.length,
      pending: 0,
      approved: 0,
      upcoming: 0,
      completed: 0,
      cancelled: 0,
      rejected: 0,
    };
    for (const tab of FILTER_TABS) {
      if (tab.key === "all") continue;
      counts[tab.key] = filterDoctorAppointments(
        appointments,
        { filter: tab.key },
        availability?.timezone
      ).length;
    }
    return counts;
  }, [appointments, availability?.timezone]);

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
    if (busyAppointmentId) return;
    setActionError(null);
    setActionSuccess(null);
    setBusyAppointmentId(appointment.id);

    try {
      const latestAvailability = await doctorAvailabilityService
        .getAvailability(token ?? undefined)
        .then((res) => {
          setAvailability(res.data);
          return res.data;
        })
        .catch(() => availability);

      const response = await doctorAppointmentsService.approveAppointment(
        appointment.id,
        latestAvailability,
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
      showToast({
        variant: "error",
        title: "Approval Failed",
        message: msg,
      });
    } finally {
      setBusyAppointmentId(null);
    }
  };

  const handleStartConsultation = async (appointment: DoctorAppointment) => {
    if (busyAppointmentId) return;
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
      if (response.data.appointment.meetingUrl && typeof window !== "undefined") {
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
          : "Could not start the virtual consultation.";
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
    if (busyAppointmentId) return;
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
      showToast({
        variant: "error",
        title: "Completion Failed",
        message: msg,
      });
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
    if (!modalAction || busyAppointmentId) return;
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
      showToast({
        variant: "warning",
        title: "Appointment Declined",
        message: response.data.notificationNotice,
      });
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
    if (!modalAction || busyAppointmentId) return;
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
      showToast({
        variant: "info",
        title: "Appointment Rescheduled",
        message: response.data.notificationNotice,
      });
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
    if (!modalAction || busyAppointmentId) return;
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
      showToast({
        variant: "warning",
        title: "Appointment Cancelled",
        message: response.data.notificationNotice,
      });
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

  const renderActionButtons = (row: DoctorAppointment) => {
    const actions = getAllowedAppointmentActions(row);
    const isBusy = busyAppointmentId === row.id;

    return (
      <div className="flex flex-wrap items-center gap-1.5">
        {actions.canApprove && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            isLoading={isBusy}
            disabled={Boolean(busyAppointmentId) && !isBusy}
            onClick={() => handleApprove(row)}
          >
            Approve
          </Button>
        )}

        {actions.canStartConsultation && (
          <Button
            type="button"
            variant="primary"
            size="sm"
            isLoading={isBusy}
            disabled={Boolean(busyAppointmentId) && !isBusy}
            rightIcon={<ExternalLink className="h-3 w-3" />}
            onClick={() => handleStartConsultation(row)}
          >
            Start Call
          </Button>
        )}

        {actions.canJoinMeeting && row.meetingUrl && (
          <a
            href={row.meetingUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-8 items-center gap-1 rounded-lg bg-sky-600 px-2.5 text-xs font-medium text-white transition-colors hover:bg-sky-700"
          >
            Join Call
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        )}

        {actions.canComplete && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            isLoading={isBusy}
            disabled={Boolean(busyAppointmentId) && !isBusy}
            onClick={() => handleComplete(row)}
          >
            Complete
          </Button>
        )}

        {actions.canReschedule && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={Boolean(busyAppointmentId)}
            onClick={() => openModalAction("reschedule", row)}
          >
            Reschedule
          </Button>
        )}

        {actions.canReject && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={Boolean(busyAppointmentId)}
            className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
            onClick={() => openModalAction("reject", row)}
          >
            Reject
          </Button>
        )}

        {actions.canCancel && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={Boolean(busyAppointmentId)}
            className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
            onClick={() => openModalAction("cancel", row)}
          >
            Cancel
          </Button>
        )}

        <Button
          type="button"
          variant="ghost"
          size="sm"
          leftIcon={<Eye className="h-3.5 w-3.5" />}
          onClick={() => {
            setSelectedDetailsId(row.id);
            if (!env.useMockAuth) {
              doctorAppointmentsService
                .getAppointmentById(row.id, token ?? undefined)
                .then((res) => replaceUpdatedAppointment(res.data))
                .catch(() => undefined);
            }
          }}
        >
          Details
        </Button>
      </div>
    );
  };

  const columns: DataTableColumn<DoctorAppointment>[] = [
    {
      key: "patient",
      header: "Patient",
      render: (row) => (
        <div className="flex items-center gap-2.5">
          <Avatar name={row.patientName} size="sm" />
          <div className="min-w-0">
            <p className="font-medium text-slate-900">{row.patientName}</p>
            {row.patient.age && (
              <p className="text-xs text-slate-500">
                {[
                  `${row.patient.age} yrs`,
                  row.patient.gender,
                ]
                  .filter(Boolean)
                  .join(" • ")}
              </p>
            )}
          </div>
        </div>
      ),
    },
    {
      key: "scheduledAt",
      header: "Date & Time",
      render: (row) => (
        <div>
          <p className="font-medium text-slate-800">
            {formatDateTime(row.scheduledAt)}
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
      key: "reason",
      header: "Reason for Visit",
      className: "max-w-[240px]",
      render: (row) => (
        <p className="line-clamp-2 text-xs leading-relaxed text-slate-600">
          {row.reason || "General consultation"}
        </p>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (row) => <AppointmentStatusBadge status={row.status} />,
    },
    {
      key: "actions",
      header: "Actions",
      render: (row) => renderActionButtons(row),
    },
  ];

  if (isInitialLoading) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Appointments"
          description="Review scheduled visits, confirmations, and appointment requests."
        />
        <Card className="flex flex-col items-center justify-center gap-3 py-14 text-center">
          <Loader2
            className="h-6 w-6 animate-spin text-sky-600"
            aria-hidden="true"
          />
          <p className="text-sm font-medium text-slate-700">
            Loading appointments and availability rules...
          </p>
        </Card>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Appointments"
          description="Review scheduled visits, confirmations, and appointment requests."
        />
        <Alert variant="error" title="Could not load appointments">
          <div className="space-y-3">
            <p>{loadError}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={reloadData}
            >
              Retry
            </Button>
          </div>
        </Alert>
      </div>
    );
  }

  const hasActiveFilters =
    activeFilter !== "all" || Boolean(searchQuery.trim()) || Boolean(dateFilter);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Appointments"
        description="Manage pending patient requests, approvals, rescheduling, and virtual consultations."
        actions={
          <>
            <Link href={DOCTOR_ROUTES.availability}>
              <Button variant="outline" size="sm" leftIcon={<Clock className="h-4 w-4" />}>
                Availability Rules
              </Button>
            </Link>
            <Link
              href={DOCTOR_ROUTES.dashboard}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Dashboard
            </Link>
          </>
        }
      />

      {env.useMockAuth && (
        <Alert variant="info" title="Mock Appointments & Notification Mode">
          Using synthetic patient appointments persisted in browser storage.
          Approvals verify your saved schedule in{" "}
          <Link
            href={DOCTOR_ROUTES.availability}
            className="font-semibold underline"
          >
            Availability
          </Link>{" "}
          to prevent double-booking. External emails are disabled while mock
          mode is active.
        </Alert>
      )}

      {actionError && (
        <Alert variant="error" title="Action blocked">
          <div className="flex items-start justify-between gap-3">
            <span>{actionError}</span>
            <button
              type="button"
              onClick={() => setActionError(null)}
              aria-label="Dismiss error"
              className="text-rose-500 hover:text-rose-700"
            >
              <XCircle className="h-4 w-4" />
            </button>
          </div>
        </Alert>
      )}

      {actionSuccess && (
        <Alert variant="success" title="Appointment updated">
          <div className="flex items-start justify-between gap-3">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {actionSuccess}
            </span>
            <button
              type="button"
              onClick={() => setActionSuccess(null)}
              aria-label="Dismiss notice"
              className="text-teal-600 hover:text-teal-800"
            >
              <XCircle className="h-4 w-4" />
            </button>
          </div>
        </Alert>
      )}

      <section
        aria-label="Appointment overview metrics"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <StatCard
          label="Total Appointments"
          value={metrics.total}
          helperText="All recorded requests & visits"
          icon={CalendarCheck}
          accent="blue"
        />
        <StatCard
          label="Pending Requests"
          value={metrics.pending}
          helperText="Awaiting doctor approval"
          icon={Clock}
          accent="teal"
        />
        <StatCard
          label="Upcoming Appointments"
          value={metrics.upcoming}
          helperText="Scheduled future visits"
          icon={Video}
          accent="blue"
        />
        <StatCard
          label="Completed"
          value={metrics.completed}
          helperText="Finished consultations"
          icon={CheckCircle2}
          accent="teal"
        />
      </section>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Appointment Queue</CardTitle>
            <CardDescription>
              Filter by status, search by patient name or visit reason, or pick
              a calendar date.
            </CardDescription>
          </div>
          {hasActiveFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setActiveFilter("all");
                setSearchQuery("");
                setDateFilter("");
              }}
            >
              Clear Filters
            </Button>
          )}
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {FILTER_TABS.map((tab) => {
              const active = activeFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveFilter(tab.key)}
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
                    {tabCounts[tab.key]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid gap-3 sm:grid-cols-12">
            <Input
              placeholder="Search by patient name or visit reason..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              leftAddon={<Search className="h-4 w-4" />}
              wrapperClassName="sm:col-span-8"
              aria-label="Search appointments by patient name"
            />

            <div className="sm:col-span-4">
              <label htmlFor="appointment-date-filter" className="sr-only">
                Filter by date
              </label>
              <div className="relative flex items-center">
                <Calendar
                  className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="appointment-date-filter"
                  type="date"
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white pr-3 pl-9 text-sm text-slate-900 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Desktop & Tablet Table */}
          <div className="hidden md:block">
            <DataTable
              columns={columns}
              data={filteredAppointments}
              keyExtractor={(item) => item.id}
              emptyTitle="No matching appointments"
              emptyDescription={
                hasActiveFilters
                  ? "Try clearing your status, date, or search filters."
                  : "Patient booking requests will appear here once scheduled."
              }
            />
          </div>

          {/* Mobile Responsive Cards */}
          <div className="space-y-3 md:hidden">
            {filteredAppointments.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-8 text-center">
                <p className="text-sm font-medium text-slate-900">
                  No matching appointments
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {hasActiveFilters
                    ? "Try clearing your status, date, or search filters."
                    : "Patient booking requests will appear here once scheduled."}
                </p>
              </div>
            ) : (
              filteredAppointments.map((row) => (
                <div
                  key={row.id}
                  className="space-y-3 rounded-xl border border-slate-200 bg-white p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <Avatar name={row.patientName} size="sm" />
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {row.patientName}
                        </p>
                        <p className="text-xs text-slate-500">
                          {formatDateTime(row.scheduledAt)} •{" "}
                          {row.durationMinutes} min
                        </p>
                      </div>
                    </div>
                    <AppointmentStatusBadge status={row.status} />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <AppointmentModeBadge mode={row.mode} />
                    {row.proposedRescheduleAt && (
                      <Badge variant="info">
                        Proposed: {formatDateTime(row.proposedRescheduleAt)}
                      </Badge>
                    )}
                  </div>

                  <p className="text-xs leading-relaxed text-slate-600">
                    {row.reason || "General consultation"}
                  </p>

                  <div className="border-t border-slate-100 pt-3">
                    {renderActionButtons(row)}
                  </div>
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>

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
