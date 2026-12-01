"use client";

import * as React from "react";
import { useAuth } from "@/hooks";
import {
  validateOptionalReason,
  validateRescheduleProposal,
} from "@/lib/doctor-appointments.validators";
import { env } from "@/lib/env";
import { formatDateTime } from "@/lib/formatters";
import { doctorAvailabilityService } from "@/services";
import type {
  DoctorAppointment,
  DoctorAvailabilityConfig,
  DoctorAvailabilitySlot,
  SelectOption,
} from "@/types";
import { Alert, Button, Input, Modal, Select, Textarea } from "@/components/ui";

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
  onConfirmReschedule: (
    proposedAt: string,
    reason?: string,
    newSlotId?: string
  ) => Promise<void>;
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
  const { token } = useAuth();

  const [proposedAt, setProposedAt] = React.useState(() =>
    toLocalDateTimeInputValue(
      appointment.proposedRescheduleAt || appointment.scheduledAt
    )
  );
  const [selectedSlotId, setSelectedSlotId] = React.useState("");
  const [availableSlots, setAvailableSlots] = React.useState<
    DoctorAvailabilitySlot[]
  >([]);
  const [reason, setReason] = React.useState("");
  const [proposedAtError, setProposedAtError] = React.useState<
    string | undefined
  >(undefined);
  const [reasonError, setReasonError] = React.useState<string | undefined>(
    undefined
  );

  React.useEffect(() => {
    if (
      env.useMockAuth ||
      !isOpen ||
      actionType !== "reschedule" ||
      !doctorAvailabilityService.listSlots
    ) {
      return;
    }

    let active = true;
    doctorAvailabilityService
      .listSlots(undefined, token ?? undefined)
      .then((res) => {
        if (!active) return;
        const openSlots = res.data.filter(
          (slot) =>
            slot.status === "AVAILABLE" &&
            slot.id !== appointment.availabilitySlotId
        );
        setAvailableSlots(openSlots);
      })
      .catch(() => {
        if (active) setAvailableSlots([]);
      });

    return () => {
      active = false;
    };
  }, [actionType, appointment.availabilitySlotId, isOpen, token]);

  const slotOptions = React.useMemo<SelectOption[]>(() => {
    return [
      { label: "Enter custom date & time below", value: "" },
      ...availableSlots.map((slot) => ({
        label: `${slot.date} • ${slot.startTime}–${slot.endTime} (${slot.slotDurationMinutes} min)`,
        value: slot.id,
      })),
    ];
  }, [availableSlots]);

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
      title: "Reschedule Appointment",
      description: `Select an open availability slot or propose a new date and time for ${appointment.patientName}.`,
      confirmLabel: env.useMockAuth
        ? "Send Reschedule Proposal"
        : "Confirm Reschedule",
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
      if (!env.useMockAuth) {
        const rErr = validateOptionalReason(reason);
        if (rErr) {
          setReasonError(rErr);
          return;
        }

        if (selectedSlotId) {
          await onConfirmReschedule(
            proposedAt,
            reason.trim() || undefined,
            selectedSlotId
          );
          return;
        }

        if (!proposedAt.trim()) {
          setProposedAtError("Select an available slot or enter a date and time.");
          return;
        }
        const parsedMs = new Date(proposedAt).getTime();
        if (Number.isNaN(parsedMs) || parsedMs <= Date.now()) {
          setProposedAtError("Reschedule date and time must be in the future.");
          return;
        }

        await onConfirmReschedule(proposedAt, reason.trim() || undefined);
        return;
      }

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
            appointment cannot be approved or completed again.
          </Alert>
        )}

        {actionType === "reschedule" && !env.useMockAuth && availableSlots.length > 0 && (
          <Select
            label="Use Existing Available Slot (Recommended)"
            name="newSlotId"
            value={selectedSlotId}
            options={slotOptions}
            disabled={isSubmitting}
            onChange={(e) => {
              setSelectedSlotId(e.target.value);
              setProposedAtError(undefined);
            }}
          />
        )}

        {actionType === "reschedule" && (!selectedSlotId || env.useMockAuth) && (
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
