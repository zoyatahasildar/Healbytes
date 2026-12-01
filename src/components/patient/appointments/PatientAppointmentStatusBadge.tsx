import * as React from "react";
import type { PatientAppointmentStatus } from "@/types";
import { Badge, type BadgeVariant } from "@/components/ui";

export const PATIENT_APPOINTMENT_STATUS_META: Record<
  PatientAppointmentStatus,
  { label: string; variant: BadgeVariant }
> = {
  PENDING: { label: "Pending Approval", variant: "warning" },
  APPROVED: { label: "Approved", variant: "success" },
  IN_PROGRESS: { label: "In Progress", variant: "primary" },
  RESCHEDULE_REQUESTED: { label: "Reschedule Requested", variant: "info" },
  RESCHEDULED: { label: "Rescheduled", variant: "primary" },
  COMPLETED: { label: "Completed", variant: "teal" },
  CANCELLED: { label: "Cancelled", variant: "neutral" },
  REJECTED: { label: "Declined", variant: "danger" },
};

export interface PatientAppointmentStatusBadgeProps {
  status: PatientAppointmentStatus;
  className?: string;
}

export function PatientAppointmentStatusBadge({
  status,
  className,
}: PatientAppointmentStatusBadgeProps) {
  const meta = PATIENT_APPOINTMENT_STATUS_META[status];

  return (
    <Badge variant={meta.variant} dot className={className}>
      {meta.label}
    </Badge>
  );
}
