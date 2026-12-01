"use client";

import * as React from "react";
import {
  Building2,
  Calendar,
  Clock,
  ExternalLink,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  Stethoscope,
  Video,
} from "lucide-react";
import {
  canCancelAppointment,
  canJoinAppointmentMeeting,
  canRescheduleAppointment,
} from "@/lib/patient-appointments.helpers";
import {
  formatClockTime,
  formatDateOnlyConsistent,
} from "@/lib/patient-dashboard.helpers";
import type { PatientAppointment, PatientDoctorSummary } from "@/types";
import { Alert, Button, Modal } from "@/components/ui";
import { PatientAppointmentStatusBadge } from "./PatientAppointmentStatusBadge";

export interface PatientAppointmentDetailModalProps {
  isOpen: boolean;
  appointment: PatientAppointment | null;
  doctorSummary?: PatientDoctorSummary | null;
  isDoctorLoading?: boolean;
  doctorError?: string | null;
  onRetryDoctorSummary?: () => void;
  onClose: () => void;
  onRequestCancel?: (appointment: PatientAppointment) => void;
  onRequestReschedule?: (appointment: PatientAppointment) => void;
}

function getReasonLabel(status: PatientAppointment["status"]): string {
  if (status === "CANCELLED") return "Cancellation Reason";
  if (status === "REJECTED") return "Decline Reason";
  return "Cancellation / Decline Reason";
}

export function PatientAppointmentDetailModal({
  isOpen,
  appointment,
  doctorSummary = null,
  isDoctorLoading = false,
  doctorError = null,
  onRetryDoctorSummary,
  onClose,
  onRequestCancel,
  onRequestReschedule,
}: PatientAppointmentDetailModalProps) {
  if (!appointment) {
    return null;
  }

  const doctorName =
    doctorSummary?.fullName ||
    appointment.doctor?.fullName ||
    `Doctor #${appointment.doctorId}`;
  const doctorEmail = doctorSummary?.email || appointment.doctor?.email || null;
  const doctorPhone = doctorSummary?.phone || appointment.doctor?.phone || null;
  const isVirtual = appointment.consultationType === "VIRTUAL";
  const canJoinMeeting = canJoinAppointmentMeeting(appointment);
  const canCancel = canCancelAppointment(appointment);
  const canReschedule = canRescheduleAppointment(appointment);

  const hasPendingRescheduleDetails = Boolean(
    appointment.rescheduleRequestedDate ||
      appointment.rescheduleRequestedTime ||
      appointment.status === "RESCHEDULE_REQUESTED"
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      title={`Appointment #${appointment.id}`}
      description="Review consultation schedule, status, and doctor details."
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {canJoinMeeting && appointment.meetingLink && (
              <a
                href={appointment.meetingLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-3.5 text-xs font-medium text-white shadow-xs transition-colors hover:bg-sky-700"
              >
                Join Meeting
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            )}
            {onRequestReschedule && canReschedule && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onRequestReschedule(appointment)}
              >
                Reschedule
              </Button>
            )}
            {onRequestCancel && canCancel && (
              <Button
                type="button"
                variant="danger"
                size="sm"
                onClick={() => onRequestCancel(appointment)}
              >
                Cancel Appointment
              </Button>
            )}
          </div>
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        {/* Status & Core Schedule */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
              Appointment ID #{appointment.id}
            </span>
            <PatientAppointmentStatusBadge status={appointment.status} />
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <div className="flex items-start gap-2.5">
              <Calendar
                className="mt-0.5 h-4 w-4 shrink-0 text-sky-600"
                aria-hidden="true"
              />
              <div>
                <p className="text-xs text-slate-500">Date</p>
                <p className="text-sm font-medium text-slate-900">
                  {formatDateOnlyConsistent(appointment.appointmentDate, {
                    includeWeekday: true,
                    includeYear: true,
                  })}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <Clock
                className="mt-0.5 h-4 w-4 shrink-0 text-sky-600"
                aria-hidden="true"
              />
              <div>
                <p className="text-xs text-slate-500">Time</p>
                <p className="text-sm font-medium text-slate-900">
                  {formatClockTime(appointment.startTime)} –{" "}
                  {formatClockTime(appointment.endTime)}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              {isVirtual ? (
                <Video
                  className="mt-0.5 h-4 w-4 shrink-0 text-sky-600"
                  aria-hidden="true"
                />
              ) : (
                <MapPin
                  className="mt-0.5 h-4 w-4 shrink-0 text-teal-600"
                  aria-hidden="true"
                />
              )}
              <div>
                <p className="text-xs text-slate-500">Consultation Type</p>
                <p className="text-sm font-medium text-slate-900">
                  {isVirtual ? "Virtual Video" : "In-Person"}
                </p>
              </div>
            </div>
          </div>

          {isVirtual && !canJoinMeeting && (
            <p className="mt-3 border-t border-slate-200/80 pt-2.5 text-xs text-slate-500">
              {appointment.status === "APPROVED" ||
              appointment.status === "RESCHEDULED"
                ? "A valid video meeting link is not currently available for this consultation."
                : "Video meeting link becomes available once the consultation is approved or rescheduled."}
            </p>
          )}
        </div>

        {/* Pending Reschedule Info (never presented as approved) */}
        {hasPendingRescheduleDetails && (
          <Alert
            variant="info"
            title={
              appointment.status === "RESCHEDULE_REQUESTED"
                ? "Pending Reschedule Request (Awaiting Doctor Approval)"
                : "Requested Reschedule Information"
            }
          >
            <div className="space-y-1">
              <p>
                {appointment.status === "RESCHEDULE_REQUESTED"
                  ? "This reschedule request is pending review by your doctor and is not yet approved."
                  : "Reschedule request details recorded on this appointment:"}
              </p>
              {(appointment.rescheduleRequestedDate ||
                appointment.rescheduleRequestedTime) && (
                <p className="font-medium text-sky-950">
                  Proposed schedule:{" "}
                  {appointment.rescheduleRequestedDate
                    ? formatDateOnlyConsistent(
                        appointment.rescheduleRequestedDate,
                        { includeWeekday: true, includeYear: true }
                      )
                    : "Date pending"}
                  {appointment.rescheduleRequestedTime
                    ? ` at ${formatClockTime(appointment.rescheduleRequestedTime)}`
                    : ""}
                </p>
              )}
            </div>
          </Alert>
        )}

        {/* Reason for Visit */}
        <div className="space-y-1.5 rounded-xl border border-slate-200 p-4">
          <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
            Reason for Visit
          </h3>
          <p className="text-sm text-slate-800">
            {appointment.reasonForVisit?.trim() || "No visit reason provided."}
          </p>
        </div>

        {/* Context-aware Cancellation / Decline Reason */}
        {appointment.rejectionReason && (
          <Alert
            variant={appointment.status === "REJECTED" ? "error" : "warning"}
            title={getReasonLabel(appointment.status)}
          >
            {appointment.rejectionReason}
          </Alert>
        )}

        {/* Doctor Information + Optional Lazy Enrichment */}
        <div className="space-y-3 rounded-xl border border-slate-200 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
              Doctor Information
            </h3>
            {isDoctorLoading && (
              <span className="text-xs text-slate-500">
                Loading clinic &amp; specialization details...
              </span>
            )}
          </div>

          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-sky-100 bg-sky-50 text-sky-600">
              <Stethoscope className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-sm font-semibold text-slate-900">
                {doctorName}
              </p>
              {doctorSummary?.specialization && (
                <p className="text-xs font-medium text-sky-700">
                  {doctorSummary.specialization}
                  {doctorSummary.qualification
                    ? ` • ${doctorSummary.qualification}`
                    : ""}
                </p>
              )}
              <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-xs text-slate-600">
                {doctorEmail && (
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    {doctorEmail}
                  </span>
                )}
                {doctorPhone && (
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    {doctorPhone}
                  </span>
                )}
              </div>
            </div>
          </div>

          {isDoctorLoading && !doctorSummary && (
            <div className="space-y-2 border-t border-slate-100 pt-3">
              <div className="h-3.5 w-48 animate-pulse rounded bg-slate-200" />
              <div className="h-3.5 w-72 max-w-full animate-pulse rounded bg-slate-100" />
            </div>
          )}

          {doctorSummary && (
            <div className="space-y-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
              {doctorSummary.clinicAddress && (
                <div className="flex items-start gap-2">
                  <Building2
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400"
                    aria-hidden="true"
                  />
                  <span>
                    <strong className="font-medium text-slate-700">
                      Clinic Address:
                    </strong>{" "}
                    {doctorSummary.clinicAddress}
                  </span>
                </div>
              )}
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                <span>
                  <strong className="font-medium text-slate-700">
                    Experience:
                  </strong>{" "}
                  {doctorSummary.experienceYears} years
                </span>
                <span>
                  <strong className="font-medium text-slate-700">
                    Consultation Fee:
                  </strong>{" "}
                  ₹{doctorSummary.consultationFee}
                </span>
              </div>
              {doctorSummary.bio && (
                <p className="text-slate-500">{doctorSummary.bio}</p>
              )}
            </div>
          )}

          {!isDoctorLoading && doctorError && !doctorSummary && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
              <span>
                Additional specialization and clinic address details could not
                be loaded ({doctorError}).
              </span>
              {onRetryDoctorSummary && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={onRetryDoctorSummary}
                  leftIcon={<RefreshCw className="h-3 w-3" />}
                >
                  Retry
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
