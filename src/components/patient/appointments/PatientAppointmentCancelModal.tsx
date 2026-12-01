"use client";

import * as React from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import {
  canCancelAppointment,
  PATIENT_APPOINTMENT_REASON_MAX_LENGTH,
  validateCancelAppointmentRequest,
} from "@/lib/patient-appointments.helpers";
import {
  formatClockTime,
  formatDateOnlyConsistent,
} from "@/lib/patient-dashboard.helpers";
import type {
  PatientAppointment,
  PatientAppointmentCancelRequest,
} from "@/types";
import { Alert, Button, Checkbox, Modal, Textarea } from "@/components/ui";
import { PatientAppointmentStatusBadge } from "./PatientAppointmentStatusBadge";

export interface PatientAppointmentCancelModalProps {
  isOpen: boolean;
  appointment: PatientAppointment | null;
  onClose: () => void;
  onConfirmCancel: (
    appointmentId: number,
    payload: PatientAppointmentCancelRequest
  ) => Promise<PatientAppointment>;
  initialReason?: string;
  initialConfirmed?: boolean;
  initialSubmitError?: string | null;
  initialResult?: PatientAppointment | null;
}

export function PatientAppointmentCancelModal(
  props: PatientAppointmentCancelModalProps
) {
  if (!props.isOpen || !props.appointment) {
    return null;
  }

  return (
    <PatientAppointmentCancelModalContent
      key={String(props.appointment.id)}
      {...props}
      appointment={props.appointment}
    />
  );
}

interface PatientAppointmentCancelModalContentProps
  extends Omit<PatientAppointmentCancelModalProps, "appointment"> {
  appointment: PatientAppointment;
}

function PatientAppointmentCancelModalContent({
  isOpen,
  appointment,
  onClose,
  onConfirmCancel,
  initialReason = "",
  initialConfirmed = false,
  initialSubmitError = null,
  initialResult = null,
}: PatientAppointmentCancelModalContentProps) {
  const [confirmed, setConfirmed] = React.useState(initialConfirmed);
  const [reason, setReason] = React.useState(initialReason);
  const [confirmError, setConfirmError] = React.useState<string | null>(null);
  const [reasonError, setReasonError] = React.useState<string | null>(null);
  const [submitError, setSubmitError] = React.useState<string | null>(
    initialSubmitError
  );
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [cancelledAppointment, setCancelledAppointment] =
    React.useState<PatientAppointment | null>(initialResult);

  const submittingRef = React.useRef(false);
  const isMountedRef = React.useRef(true);

  React.useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const isEligible = canCancelAppointment(appointment);
  const doctorName =
    appointment.doctor?.fullName || `Doctor #${appointment.doctorId}`;
  const trimmedReasonLength = reason.trim().length;

  const handleClose = () => {
    if (isSubmitting || submittingRef.current) return;
    onClose();
  };

  const handleReasonChange = (
    event: React.ChangeEvent<HTMLTextAreaElement>
  ) => {
    const nextValue = event.target.value;
    setReason(nextValue);
    setSubmitError(null);

    const validation = validateCancelAppointmentRequest({ reason: nextValue });
    setReasonError(validation.valid ? null : (validation.reasonError ?? null));
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isEligible || isSubmitting || submittingRef.current) {
      return;
    }

    let hasError = false;
    if (!confirmed) {
      setConfirmError(
        "Please confirm that you want to cancel this appointment."
      );
      hasError = true;
    } else {
      setConfirmError(null);
    }

    const validation = validateCancelAppointmentRequest({ reason });
    if (!validation.valid) {
      setReasonError(
        validation.reasonError ||
          `Cancellation reason must not exceed ${PATIENT_APPOINTMENT_REASON_MAX_LENGTH} characters.`
      );
      hasError = true;
    } else {
      setReasonError(null);
    }

    if (hasError) {
      return;
    }

    setSubmitError(null);
    submittingRef.current = true;
    setIsSubmitting(true);

    try {
      const trimmedReason = reason.trim();
      const updated = await onConfirmCancel(appointment.id, {
        reason: trimmedReason ? trimmedReason : undefined,
      });

      if (!isMountedRef.current) return;
      setCancelledAppointment(updated);
    } catch (error) {
      if (!isMountedRef.current) return;
      setSubmitError(
        error instanceof Error
          ? error.message
          : "Unable to cancel this appointment right now. Please try again."
      );
    } finally {
      submittingRef.current = false;
      if (isMountedRef.current) {
        setIsSubmitting(false);
      }
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      closeOnBackdropClick={!isSubmitting}
      size="md"
      title={
        cancelledAppointment
          ? "Appointment Cancelled"
          : "Cancel Appointment"
      }
      description={
        cancelledAppointment
          ? `Appointment #${cancelledAppointment.id} has been updated.`
          : `Review and confirm cancellation for Appointment #${appointment.id}.`
      }
      footer={
        cancelledAppointment ? (
          <Button type="button" onClick={handleClose}>
            Done
          </Button>
        ) : (
          <>
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={handleClose}
            >
              Keep Appointment
            </Button>
            <Button
              type="submit"
              form="patient-cancel-appointment-form"
              variant="danger"
              isLoading={isSubmitting}
              disabled={!isEligible || isSubmitting}
            >
              Confirm Cancellation
            </Button>
          </>
        )
      }
    >
      {cancelledAppointment ? (
        <div className="space-y-4">
          <Alert variant="success" title="Appointment cancelled">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Your consultation with {doctorName} has been cancelled.
            </span>
          </Alert>

          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                Returned Status
              </span>
              <PatientAppointmentStatusBadge
                status={cancelledAppointment.status}
              />
            </div>

            <div className="space-y-1 text-xs text-slate-600">
              <p>
                <strong className="font-medium text-slate-800">Doctor:</strong>{" "}
                {doctorName}
              </p>
              <p>
                <strong className="font-medium text-slate-800">
                  Original Schedule:
                </strong>{" "}
                {formatDateOnlyConsistent(
                  cancelledAppointment.appointmentDate,
                  { includeWeekday: true, includeYear: true }
                )}{" "}
                at {formatClockTime(cancelledAppointment.startTime)}
              </p>
            </div>

            <div className="border-t border-slate-200 pt-2.5">
              <p className="text-xs font-medium text-slate-700">
                Cancellation Reason
              </p>
              <p className="mt-1 text-sm text-slate-800">
                {cancelledAppointment.rejectionReason?.trim() ||
                  "No cancellation reason provided."}
              </p>
            </div>
          </div>
        </div>
      ) : (
        <form
          id="patient-cancel-appointment-form"
          onSubmit={handleSubmit}
          noValidate
          className="space-y-4"
        >
          {!isEligible && (
            <Alert variant="error" title="Cancellation unavailable">
              Appointments with status{" "}
              <span className="font-semibold">{appointment.status}</span> cannot
              be cancelled.
            </Alert>
          )}

          {submitError && (
            <Alert variant="error" title="Could not cancel appointment">
              {submitError}
            </Alert>
          )}

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-slate-900">{doctorName}</p>
              <PatientAppointmentStatusBadge status={appointment.status} />
            </div>
            <p className="mt-1 text-xs text-slate-600">
              {formatDateOnlyConsistent(appointment.appointmentDate, {
                includeWeekday: true,
                includeYear: true,
              })}{" "}
              • {formatClockTime(appointment.startTime)} –{" "}
              {formatClockTime(appointment.endTime)}
            </p>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
              aria-hidden="true"
            />
            <p>
              Cancelling this appointment releases your reserved consultation
              slot and cannot be undone.
            </p>
          </div>

          <div className="space-y-1.5">
            <Textarea
              label="Cancellation Reason (Optional)"
              name="cancellationReason"
              rows={3}
              value={reason}
              onChange={handleReasonChange}
              disabled={!isEligible || isSubmitting}
              error={reasonError ?? undefined}
              placeholder="Share an optional reason for cancelling (up to 500 characters)..."
              hint={`${trimmedReasonLength} / ${PATIENT_APPOINTMENT_REASON_MAX_LENGTH} characters`}
            />
          </div>

          <div className="space-y-1.5">
            <Checkbox
              name="confirmCancel"
              checked={confirmed}
              disabled={!isEligible || isSubmitting}
              onChange={(event) => {
                setConfirmed(event.target.checked);
                if (event.target.checked) {
                  setConfirmError(null);
                }
              }}
              label="I confirm that I want to cancel this appointment"
              description="My reserved consultation time will be cancelled immediately."
            />
            {confirmError && (
              <p role="alert" className="text-xs font-medium text-rose-600">
                {confirmError}
              </p>
            )}
          </div>
        </form>
      )}
    </Modal>
  );
}
