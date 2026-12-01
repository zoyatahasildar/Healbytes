import Link from "next/link";
import {
  CalendarClock,
  ExternalLink,
  MapPin,
  RefreshCw,
  Video,
} from "lucide-react";
import { PATIENT_PAGE_META, PATIENT_ROUTES } from "@/constants";
import {
  formatClockTime,
  formatDateOnlyConsistent,
  selectUpcomingAppointments,
} from "@/lib/patient-dashboard.helpers";
import type {
  PatientAppointmentStatus,
  PatientDashboardAppointment,
  PatientDashboardSectionResult,
} from "@/types";
import {
  Alert,
  Badge,
  type BadgeVariant,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui";

export interface UpcomingAppointmentsCardProps {
  section: PatientDashboardSectionResult<PatientDashboardAppointment[]> | null;
  isLoading: boolean;
  referenceNow?: string;
  onRetry?: () => void;
}

const STATUS_BADGE_MAP: Record<
  PatientAppointmentStatus,
  { label: string; variant: BadgeVariant }
> = {
  PENDING: { label: "Pending Approval", variant: "warning" },
  APPROVED: { label: "Approved", variant: "success" },
  IN_PROGRESS: { label: "In Progress", variant: "primary" },
  RESCHEDULE_REQUESTED: { label: "Reschedule Requested", variant: "info" },
  RESCHEDULED: { label: "Rescheduled", variant: "primary" },
  REJECTED: { label: "Rejected", variant: "danger" },
  CANCELLED: { label: "Cancelled", variant: "neutral" },
  COMPLETED: { label: "Completed", variant: "teal" },
};

const MEETING_ALLOWED_STATUSES: ReadonlySet<PatientAppointmentStatus> = new Set(
  ["APPROVED", "IN_PROGRESS", "RESCHEDULED"]
);

function isSafeExternalUrl(url: string | null): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function UpcomingAppointmentsCard({
  section,
  isLoading,
  referenceNow,
  onRetry,
}: UpcomingAppointmentsCardProps) {
  const isAppointmentsPageImplemented = Boolean(
    PATIENT_PAGE_META[PATIENT_ROUTES.appointments]?.implemented
  );

  const upcomingAppointments =
    section?.status === "fulfilled"
      ? selectUpcomingAppointments(section.data, {
          now: referenceNow,
          limit: 5,
        })
      : [];

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Upcoming Appointments</CardTitle>
          <CardDescription>
            Your next scheduled and pending consultations
          </CardDescription>
        </div>
        {isAppointmentsPageImplemented ? (
          <Link
            href={PATIENT_ROUTES.appointments}
            className="text-xs font-semibold text-sky-600 hover:text-sky-700"
          >
            View all
          </Link>
        ) : (
          <Badge variant="neutral">Next 5 Visits</Badge>
        )}
      </CardHeader>

      <CardContent>
        {isLoading && !section ? (
          <div className="space-y-3" aria-label="Loading upcoming appointments">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className="animate-pulse rounded-xl border border-slate-100 p-3.5"
              >
                <div className="h-4 w-44 rounded bg-slate-200" />
                <div className="mt-2 h-3 w-64 rounded bg-slate-100" />
              </div>
            ))}
          </div>
        ) : section?.status === "rejected" ? (
          <Alert variant="error" title="Unable to load appointments">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <span>{section.error.message}</span>
              {onRetry && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={onRetry}
                  leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                >
                  Retry
                </Button>
              )}
            </div>
          </Alert>
        ) : upcomingAppointments.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-8 text-center">
            <CalendarClock
              className="h-8 w-8 text-slate-300"
              aria-hidden="true"
            />
            <p className="mt-2 text-sm font-medium text-slate-700">
              No upcoming appointments
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Scheduled consultations and pending requests will appear here.
            </p>
          </div>
        ) : (
          <ul className="space-y-3">
            {upcomingAppointments.map((appointment) => {
              const statusMeta = STATUS_BADGE_MAP[appointment.status];
              const doctorName =
                appointment.doctor?.fullName ||
                `Doctor #${appointment.doctorId}`;
              const isVirtual = appointment.consultationType === "VIRTUAL";
              const canJoinMeeting =
                isVirtual &&
                MEETING_ALLOWED_STATUSES.has(appointment.status) &&
                isSafeExternalUrl(appointment.meetingLink);

              return (
                <li
                  key={appointment.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/40 p-3.5 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {doctorName}
                      </p>
                      <Badge variant={statusMeta.variant} dot>
                        {statusMeta.label}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                      <span className="font-medium text-slate-700">
                        {formatDateOnlyConsistent(appointment.appointmentDate, {
                          includeWeekday: true,
                        })}
                      </span>
                      <span>
                        {formatClockTime(appointment.startTime)} –{" "}
                        {formatClockTime(appointment.endTime)}
                      </span>
                      <span className="inline-flex items-center gap-1 text-slate-500">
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
                      <p className="truncate text-xs text-slate-500">
                        {appointment.reasonForVisit}
                      </p>
                    )}
                  </div>

                  {canJoinMeeting && appointment.meetingLink && (
                    <a
                      href={appointment.meetingLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-3 text-xs font-medium text-white shadow-xs transition-colors hover:bg-sky-700"
                    >
                      Join Video Call
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
