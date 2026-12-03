import Link from "next/link";
import {
  ArrowRight,
  Award,
  CalendarClock,
  CheckCircle2,
  Clock,
  MapPin,
  ShieldAlert,
  Stethoscope,
  Video,
  XCircle,
} from "lucide-react";
import { Avatar, Badge, type BadgeVariant, Card, CardContent } from "@/components/ui";
import {
  formatClockTime,
  formatDateOnlyConsistent,
} from "@/lib/patient-dashboard.helpers";
import {
  groupDoctorSlotsByDate,
  isPositiveIntegerId,
} from "@/lib/patient-doctors.helpers";
import type {
  PatientConsultationType,
  PatientDoctorAvailableSlot,
  PatientDoctorDirectoryItem,
} from "@/types";

export interface DoctorDirectoryCardProps {
  doctor: PatientDoctorDirectoryItem;
  referenceNow?: string | Date;
}

function getVerificationBadgeConfig(status: string): {
  label: string;
  variant: BadgeVariant;
  icon: typeof CheckCircle2;
} {
  const normalized = status.trim().toUpperCase();
  switch (normalized) {
    case "VERIFIED":
      return {
        label: "Verified",
        variant: "success",
        icon: CheckCircle2,
      };
    case "PENDING":
      return {
        label: "Pending Verification",
        variant: "warning",
        icon: ShieldAlert,
      };
    case "REJECTED":
      return {
        label: "Not Verified",
        variant: "danger",
        icon: XCircle,
      };
    default:
      return {
        label: status.trim() || "Unknown Status",
        variant: "neutral",
        icon: ShieldAlert,
      };
  }
}

function formatConsultationModeLabel(mode: PatientConsultationType | string): string {
  if (mode === "IN_PERSON") return "In-Person";
  if (mode === "VIRTUAL") return "Virtual";
  return String(mode);
}

export function getNextAvailableDoctorSlot(
  slots: readonly PatientDoctorAvailableSlot[] | undefined,
  referenceNow?: string | Date
): PatientDoctorAvailableSlot | null {
  if (!Array.isArray(slots) || slots.length === 0) {
    return null;
  }

  const grouped = groupDoctorSlotsByDate(slots, {
    onlyAvailable: true,
    excludePast: true,
    now: referenceNow,
  });

  return grouped[0]?.slots[0] ?? null;
}

export function DoctorDirectoryCard({
  doctor,
  referenceNow,
}: DoctorDirectoryCardProps) {
  const verification = getVerificationBadgeConfig(doctor.verificationStatus);
  const VerificationIcon = verification.icon;
  const nextSlot = getNextAvailableDoctorSlot(doctor.availableSlots, referenceNow);
  const hasValidDoctorId = isPositiveIntegerId(doctor.doctorId);
  const profileHref = hasValidDoctorId ? `/doctors/${doctor.doctorId}` : null;

  const experienceLabel =
    typeof doctor.experienceYears === "number" &&
    Number.isFinite(doctor.experienceYears) &&
    doctor.experienceYears >= 0
      ? `${doctor.experienceYears} ${doctor.experienceYears === 1 ? "year" : "years"} experience`
      : "Experience not listed";

  const feeLabel =
    typeof doctor.consultationFee === "number" &&
    Number.isFinite(doctor.consultationFee) &&
    doctor.consultationFee >= 0
      ? `₹${doctor.consultationFee}`
      : "Fee unavailable";

  const modes = Array.isArray(doctor.consultationModes)
    ? doctor.consultationModes
    : [];

  return (
    <Card className="hb-interactive-card flex h-full flex-col justify-between border-slate-200/85 bg-white hover:border-sky-200">
      <CardContent className="flex h-full flex-col justify-between gap-4 p-5">
        <div className="space-y-4">
          {/* Header: Avatar, Name, Specialization, Verification */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-3">
              <Avatar
                name={doctor.fullName}
                size="lg"
                className="shrink-0"
              />
              <div className="min-w-0">
                <h2 className="truncate text-base font-semibold text-slate-900">
                  {doctor.fullName}
                </h2>
                <p className="mt-0.5 flex items-center gap-1.5 text-sm font-medium text-sky-700">
                  <Stethoscope className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{doctor.specialization}</span>
                </p>
                {doctor.qualification && (
                  <p className="mt-1 truncate text-xs text-slate-500">
                    {doctor.qualification}
                  </p>
                )}
              </div>
            </div>

            <Badge
              variant={verification.variant}
              className="shrink-0 whitespace-nowrap"
            >
              <VerificationIcon className="h-3 w-3" aria-hidden="true" />
              {verification.label}
            </Badge>
          </div>

          {/* Metadata: Experience & Fee */}
          <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-slate-500">Experience</p>
              <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs font-semibold text-slate-800">
                <Award className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                <span className="truncate">{experienceLabel}</span>
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-slate-500">
                Consultation Fee
              </p>
              <p className="mt-0.5 truncate text-sm font-semibold text-slate-900">
                {feeLabel}
              </p>
            </div>
          </div>

          {/* Supported Consultation Modes */}
          <div className="space-y-1.5">
            <p className="text-[11px] font-medium tracking-wide text-slate-500 uppercase">
              Consultation Modes
            </p>
            <div className="flex flex-wrap gap-1.5">
              {modes.length > 0 ? (
                modes.map((mode) => (
                  <Badge
                    key={mode}
                    variant={mode === "VIRTUAL" ? "info" : "teal"}
                  >
                    {mode === "VIRTUAL" ? (
                      <Video className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <MapPin className="h-3 w-3" aria-hidden="true" />
                    )}
                    {formatConsultationModeLabel(mode)}
                  </Badge>
                ))
              ) : (
                <Badge variant="neutral">Modes not specified</Badge>
              )}
            </div>
          </div>

          {/* Next Available Slot */}
          <div className="rounded-xl border border-slate-200/80 bg-white px-3 py-2.5">
            <p className="text-[11px] font-medium text-slate-500">
              Next Available Slot
            </p>
            {nextSlot ? (
              <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                <CalendarClock
                  className="h-3.5 w-3.5 shrink-0 text-emerald-600"
                  aria-hidden="true"
                />
                <span>
                  {formatDateOnlyConsistent(nextSlot.date, {
                    includeYear: false,
                  })}{" "}
                  at {formatClockTime(nextSlot.startTime)}
                </span>
              </p>
            ) : (
              <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                <span>No upcoming slots listed</span>
              </p>
            )}
          </div>
        </div>

        {/* View Profile Action */}
        <div className="border-t border-slate-100 pt-3">
          {profileHref ? (
            <Link
              href={profileHref}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-sky-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
            >
              <span>View Profile</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          ) : (
            <button
              type="button"
              disabled
              aria-disabled="true"
              className="inline-flex min-h-[44px] w-full cursor-not-allowed items-center justify-center gap-2 rounded-xl bg-slate-100 px-4 text-sm font-medium text-slate-400"
            >
              Profile Unavailable
            </button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
