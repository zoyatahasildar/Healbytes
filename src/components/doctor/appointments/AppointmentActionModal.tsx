"use client";

import * as React from "react";
import {
  validateOptionalReason,
  validateRescheduleProposal,
} from "@/lib/doctor-appointments.validators";
import { formatDateTime } from "@/lib/formatters";
import type { DoctorAppointment, DoctorAvailabilityConfig } from "@/types";
import { Alert, Button, Input, Modal, Textarea } from "@/components/ui";

export type AppointmentActionModalType = "reject" | "reschedule" | "cancel";

export interface AppointmentActionModalProps {
  isOpen: boolean;
  actionType: AppointmentActionModalType;
  appointment: DoctorAppointment;
  allAppointments: DoctorAppointment[];
  availability: DoctorAvailabilityConfig | null;
  isSubmitting: boolean;
  serverError: string | null;
  onClose: () => void;
  onConfirmReject: (reason?: string) => Promise<void>;
  onConfirmReschedule: (proposedAt: string, reason?: string) => Promise<void>;
  onConfirmCancel: (reason?: string) => Promise<void>;
}

function toLocalDateTimeInputValue(iso?: string): string {
  const base = iso ? new Date(iso) : new Date(Date.now() + 86_400_000);
  if (Number.isNaN(base.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${base.getFullYear()}-${pad(base.getMonth() + 1)}-${pad(base.getDate())}T${pad(base.getHours())}:${pad(base.getMinutes())}`;
}

export function AppointmentActionModal({
  isOpen,
  actionType,
  appointment,
  allAppointments,
  availability,
  isSubmitting,
  serverError,
  onClose,
  onConfirmReject,
  onConfirmReschedule,
  onConfirmCancel,
}: AppointmentActionModalProps) {
  const [proposedAt, setProposedAt] = React.useState(() =>
    toLocalDateTimeInputValue(
      appointment.proposedRescheduleAt || appointment.scheduledAt
    )
  );
  const [reason, setReason] = React.useState("");
  const [proposedAtError, setProposedAtError] = React.useState<
    string | undefined
  >(undefined);
  const [reasonError, setReasonError] = React.useState<string | undefined>(
    undefined
  );

  const modalCopy = {
    reject: {
      title: "Reject Appointment Request",
      description: `Reject ${appointment.patientName}'s request for ${formatDateTime(appointment.scheduledAt)}.`,
      confirmLabel: "Confirm Rejection",
      variant: "danger" as const,
      reasonLabel: "Reason for Rejection (Optional)",
      reasonPlaceholder:
        "e.g., Outside clinical specialty scope or schedule unavailable.",
    },
    reschedule: {
      title: "Request Rescheduling",
      description: `Propose a new consultation date and time for ${appointment.patientName}.`,
      confirmLabel: "Send Reschedule Proposal",
      variant: "primary" as const,
      reasonLabel: "Note for Patient (Optional)",
      reasonPlaceholder:
        "e.g., Moving consultation to avoid an emergency hospital round.",
    },
    cancel: {
      title: "Cancel Appointment",
      description: `Cancel the appointment with ${appointment.patientName} scheduled for ${formatDateTime(appointment.scheduledAt)}.`,
      confirmLabel: "Confirm Cancellation",
      variant: "danger" as const,
      reasonLabel: "Cancellation Reason (Optional)",
      reasonPlaceholder: "e.g., Unforeseen clinical unavailability.",
    },
  }[actionType];

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setProposedAtError(undefined);
    setReasonError(undefined);

    if (actionType === "reschedule") {
      const check = validateRescheduleProposal(
        appointment,
        proposedAt,
        reason,
        allAppointments,
        availability
      );
      if (check.proposedAtError || check.reasonError) {
        setProposedAtError(check.proposedAtError);
        setReasonError(check.reasonError);
        return;
      }

      await onConfirmReschedule(
        new Date(proposedAt).toISOString(),
        reason.trim() || undefined
      );
      return;
    }

    const rErr = validateOptionalReason(reason);
    if (rErr) {
      setReasonError(rErr);
      return;
    }

    if (actionType === "reject") {
      await onConfirmReject(reason.trim() || undefined);
    } else {
      await onConfirmCancel(reason.trim() || undefined);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={isSubmitting ? () => undefined : onClose}
      title={modalCopy.title}
      description={modalCopy.description}
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {serverError && <Alert variant="error">{serverError}</Alert>}

        {(actionType === "reject" || actionType === "cancel") && (
          <Alert variant="warning">
            This action cannot be undone. Once{" "}
            {actionType === "reject" ? "rejected" : "cancelled"}, the
            appointment cannot be approved or started again.
          </Alert>
        )}

        {actionType === "reschedule" && (
          <Input
            label="Proposed Date & Time"
            type="datetime-local"
            min={toLocalDateTimeInputValue(new Date().toISOString())}
            value={proposedAt}
            onChange={(e) => {
              setProposedAt(e.target.value);
              setProposedAtError(undefined);
            }}
            error={proposedAtError}
            disabled={isSubmitting}
            required
          />
        )}

        <Textarea
          label={modalCopy.reasonLabel}
          rows={3}
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            setReasonError(undefined);
          }}
          placeholder={modalCopy.reasonPlaceholder}
          hint={`${reason.trim().length} / 500 characters`}
          error={reasonError}
          disabled={isSubmitting}
        />

        <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isSubmitting}
          >
            Back
          </Button>
          <Button
            type="submit"
            variant={modalCopy.variant}
            isLoading={isSubmitting}
          >
            {modalCopy.confirmLabel}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
