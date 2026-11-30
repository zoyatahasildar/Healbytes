import type { PrescriptionStatus } from "@/types";
import { Badge, type BadgeVariant } from "@/components/ui";

const STATUS_META: Record<
  PrescriptionStatus,
  { label: string; variant: BadgeVariant }
> = {
  draft: { label: "Draft", variant: "neutral" },
  issued: { label: "Issued", variant: "teal" },
  cancelled: { label: "Cancelled", variant: "danger" },
  expired: { label: "Expired", variant: "warning" },
};

export function PrescriptionStatusBadge({
  status,
}: {
  status: PrescriptionStatus;
}) {
  const cfg = STATUS_META[status];
  return (
    <Badge variant={cfg.variant} dot>
      {cfg.label}
    </Badge>
  );
}
