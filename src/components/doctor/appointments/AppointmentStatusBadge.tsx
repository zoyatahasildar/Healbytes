import { MapPin, Phone, Video } from "lucide-react";
import type { AppointmentStatus, ConsultationMode } from "@/types";
import { Badge, type BadgeVariant } from "@/components/ui";

const STATUS_DISPLAY: Record<
  AppointmentStatus,
  { label: string; variant: BadgeVariant }
> = {
  scheduled: { label: "Pending", variant: "warning" },
  confirmed: { label: "Approved", variant: "teal" },
  in_progress: { label: "In Progress", variant: "primary" },
  reschedule_requested: { label: "Reschedule Proposed", variant: "info" },
  rescheduled: { label: "Rescheduled", variant: "info" },
  completed: { label: "Completed", variant: "success" },
  cancelled: { label: "Cancelled", variant: "neutral" },
  rejected: { label: "Rejected", variant: "danger" },
};

export function getAppointmentStatusLabel(status: AppointmentStatus): string {
  return STATUS_DISPLAY[status].label;
}

export function AppointmentStatusBadge({
  status,
}: {
  status: AppointmentStatus;
}) {
  const config = STATUS_DISPLAY[status];
  return (
    <Badge variant={config.variant} dot>
      {config.label}
    </Badge>
  );
}

export function AppointmentModeBadge({ mode }: { mode: ConsultationMode }) {
  if (mode === "video") {
    return (
      <Badge variant="primary" className="gap-1">
        <Video className="h-3 w-3" aria-hidden="true" />
        Virtual
      </Badge>
    );
  }

  if (mode === "audio") {
    return (
      <Badge variant="info" className="gap-1">
        <Phone className="h-3 w-3" aria-hidden="true" />
        Audio
      </Badge>
    );
  }

  return (
    <Badge variant="teal" className="gap-1">
      <MapPin className="h-3 w-3" aria-hidden="true" />
      In-person
    </Badge>
  );
}
