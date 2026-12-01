"use client";

import {
  Calendar,
  Clock,
  ExternalLink,
  FileText,
  Phone,
  User,
} from "lucide-react";
import { getAllowedAppointmentActions } from "@/lib/doctor-appointments.validators";
import { formatDateTime } from "@/lib/formatters";
import type { DoctorAppointment } from "@/types";
import { Alert, Avatar, Badge, Button, Modal } from "@/components/ui";
import {
  AppointmentModeBadge,
  AppointmentStatusBadge,
  getAppointmentStatusLabel,
} from "./AppointmentStatusBadge";

export interface AppointmentDetailsModalProps {
  appointment: DoctorAppointment | null;
  isBusy: boolean;
  actionError?: string | null;
  actionSuccess?: string | null;
  onClose: () => void;
  onApprove: (appointment: DoctorAppointment) => void;
  onOpenReject: (appointment: DoctorAppointment) => void;
  onOpenReschedule: (appointment: DoctorAppointment) => void;
  onStartConsultation: (appointment: DoctorAppointment) => void;
  onComplete: (appointment: DoctorAppointment) => void;
  onOpenCancel: (appointment: DoctorAppointment) => void;
}

const RECORD_TYPE_LABELS = {
  lab_report: "Lab Report",
  prescription: "Prescription",
  visit_summary: "Visit Summary",
  imaging: "Imaging",
} as const;

export function AppointmentDetailsModal({
  appointment,
  isBusy,
  actionError,
  actionSuccess,
  onClose,
  onApprove,
  onOpenReject,
  onOpenReschedule,
  onStartConsultation,
  onComplete,
  onOpenCancel,
}: AppointmentDetailsModalProps) {
  if (!appointment) return null;

  const actions = getAllowedAppointmentActions(appointment);

  return (
    <Modal
      isOpen={Boolean(appointment)}
      onClose={onClose}
      title="Appointment Details"
      description="Authorized appointment context, patient notes, and status history."
      size="lg"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {actions.canApprove && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                isLoading={isBusy}
                onClick={() => onApprove(appointment)}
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
                rightIcon={<ExternalLink className="h-3.5 w-3.5" />}
                onClick={() => onStartConsultation(appointment)}
              >
                Start Virtual Call
              </Button>
            )}
            {actions.canJoinMeeting && appointment.meetingUrl && (
              <a
                href={appointment.meetingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-sky-600 px-3 text-xs font-medium text-white transition-colors hover:bg-sky-700"
              >
                Join Virtual Meeting
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            )}
            {actions.canComplete && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                isLoading={isBusy}
                onClick={() => onComplete(appointment)}
              >
                Mark Completed
              </Button>
            )}
            {actions.canReschedule && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isBusy}
                onClick={() => onOpenReschedule(appointment)}
              >
                Reschedule
              </Button>
            )}
            {actions.canReject && (
              <Button
                type="button"
                variant="danger"
                size="sm"
                disabled={isBusy}
                onClick={() => onOpenReject(appointment)}
              >
                Reject
              </Button>
            )}
            {actions.canCancel && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isBusy}
                className="text-rose-600 hover:border-rose-200 hover:bg-rose-50"
                onClick={() => onOpenCancel(appointment)}
              >
                Cancel
              </Button>
            )}
          </div>

          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        {actionError && (
          <Alert variant="error" title="Action blocked">
            {actionError}
          </Alert>
        )}

        {actionSuccess && (
          <Alert variant="success" title="Appointment updated">
            {actionSuccess}
          </Alert>
        )}

        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Avatar name={appointment.patient.fullName} size="lg" />
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                {appointment.patient.fullName}
              </h3>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                {(appointment.patient.age || appointment.patient.gender) && (
                  <span className="inline-flex items-center gap-1">
                    <User className="h-3.5 w-3.5" aria-hidden="true" />
                    {[
                      appointment.patient.age
                        ? `${appointment.patient.age} yrs`
                        : null,
                      appointment.patient.gender,
                    ]
                      .filter(Boolean)
                      .join(" • ")}
                  </span>
                )}
                {appointment.patient.phoneNumber && (
                  <span className="inline-flex items-center gap-1">
                    <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                    {appointment.patient.phoneNumber}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <AppointmentModeBadge mode={appointment.mode} />
            <AppointmentStatusBadge status={appointment.status} />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-200 p-3.5">
            <p className="text-xs font-medium text-slate-500 uppercase">
              Scheduled Date &amp; Time
            </p>
            <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900">
              <Calendar
                className="h-4 w-4 text-sky-600"
                aria-hidden="true"
              />
              {formatDateTime(appointment.scheduledAt)}
            </p>
            <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-slate-500">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {appointment.durationMinutes} minutes
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 p-3.5">
            <p className="text-xs font-medium text-slate-500 uppercase">
              Reason for Visit
            </p>
            <p className="mt-1 text-sm text-slate-800">
              {appointment.reason || "No visit reason specified."}
            </p>
          </div>
        </div>

        {appointment.proposedRescheduleAt && (
          <Alert variant="info" title="Proposed Reschedule Time">
            Proposed new slot:{" "}
            <span className="font-semibold">
              {formatDateTime(appointment.proposedRescheduleAt)}
            </span>
          </Alert>
        )}

        {appointment.statusReason && (
          <Alert
            variant={
              appointment.status === "rejected" ||
              appointment.status === "cancelled"
                ? "warning"
                : "info"
            }
            title="Status Note"
          >
            {appointment.statusReason}
          </Alert>
        )}

        {appointment.meetingUrl ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50/60 px-4 py-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-sky-900">
                Virtual Consultation Room
              </p>
              <p className="truncate font-mono text-xs text-sky-700">
                {appointment.meetingUrl}
              </p>
            </div>
            {actions.canStartConsultation && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                isLoading={isBusy}
                rightIcon={<ExternalLink className="h-3.5 w-3.5" />}
                onClick={() => onStartConsultation(appointment)}
              >
                Launch Consultation
              </Button>
            )}
            {actions.canJoinMeeting && (
              <a
                href={appointment.meetingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-sky-600 px-3 text-xs font-medium text-white transition-colors hover:bg-sky-700"
              >
                Open Meeting Link
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            )}
          </div>
        ) : (
          appointment.mode === "video" && (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-3 text-xs text-slate-500">
              {appointment.status === "scheduled"
                ? "Virtual meeting link will be generated by the backend upon approval."
                : "No virtual meeting link is available for this appointment."}
            </div>
          )
        )}

        <div className="space-y-1.5">
          <h4 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
            Patient Notes
          </h4>
          <p className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-700">
            {appointment.patientNotes ||
              "No additional notes provided by the patient."}
          </p>
        </div>

        <div className="space-y-2">
          <h4 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
            Authorized Medical Record References
          </h4>
          {appointment.authorizedRecords.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-3.5 py-3 text-xs text-slate-500">
              No medical record references shared for this appointment.
            </p>
          ) : (
            <div className="space-y-2">
              {appointment.authorizedRecords.map((record) => (
                <div
                  key={record.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3"
                >
                  <div className="flex items-start gap-2.5">
                    <FileText
                      className="mt-0.5 h-4 w-4 shrink-0 text-teal-600"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        {record.title}
                      </p>
                      {record.summary && (
                        <p className="mt-0.5 text-xs text-slate-500">
                          {record.summary}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <Badge variant="neutral">
                      {RECORD_TYPE_LABELS[record.recordType]}
                    </Badge>
                    <p className="mt-1 text-[11px] text-slate-400">
                      {formatDateTime(record.recordedAt)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-2">
          <h4 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
            Status History
          </h4>
          <ol className="space-y-2 border-l border-slate-200 pl-4">
            {appointment.statusHistory.map((entry) => (
              <li key={entry.id} className="relative text-xs">
                <span
                  className="absolute top-1.5 -left-[21px] h-2.5 w-2.5 rounded-full border-2 border-white bg-sky-600"
                  aria-hidden="true"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-slate-800">
                    {getAppointmentStatusLabel(entry.toStatus)}
                  </span>
                  <span className="text-slate-400">
                    • {formatDateTime(entry.changedAt)} ({entry.actor})
                  </span>
                </div>
                {entry.note && (
                  <p className="mt-0.5 text-slate-600">{entry.note}</p>
                )}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </Modal>
  );
}
