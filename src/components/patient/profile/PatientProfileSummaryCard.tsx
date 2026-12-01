import { CalendarClock, Mail, ShieldCheck, UserCheck } from "lucide-react";
import { computePatientProfileCompleteness } from "@/lib/patient-dashboard.helpers";
import { formatProfileTimestamp } from "@/lib/patient-profile.helpers";
import type { PatientProfile } from "@/types";
import { Avatar, Badge, Card, CardContent } from "@/components/ui";

export interface PatientProfileSummaryCardProps {
  profile: PatientProfile | null;
  accountCreatedAt?: string | null;
  accountUpdatedAt?: string | null;
  isDirty?: boolean;
}

const MISSING_FIELD_LABELS: Record<string, string> = {
  fullName: "Full name",
  email: "Email",
  phoneNumber: "Phone",
  dateOfBirth: "Date of birth",
  gender: "Gender",
  bloodGroup: "Blood group",
  address: "Address",
  emergencyContact: "Emergency contact",
};

export function PatientProfileSummaryCard({
  profile,
  accountCreatedAt,
  accountUpdatedAt,
  isDirty = false,
}: PatientProfileSummaryCardProps) {
  const completeness = computePatientProfileCompleteness(profile);
  const displayName = profile?.fullName || "Patient Account";
  const displayEmail = profile?.email || "Email unavailable";
  const createdLabel = formatProfileTimestamp(
    profile?.createdAt ?? accountCreatedAt
  );
  const updatedLabel = formatProfileTimestamp(
    profile?.updatedAt ?? accountUpdatedAt
  );

  return (
    <Card>
      <CardContent className="space-y-5 pt-0">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <Avatar name={displayName} size="lg" />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-base font-semibold text-slate-900">
                  {displayName}
                </h2>
                <Badge variant="teal" dot>
                  <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                  Patient Account
                </Badge>
                {isDirty && <Badge variant="warning">Unsaved changes</Badge>}
              </div>

              <p className="flex items-center gap-1.5 truncate text-sm text-slate-500">
                <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                <span className="truncate">{displayEmail}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={completeness.isComplete ? "teal" : "primary"} dot>
              {completeness.percentage}% Complete
            </Badge>
            {profile?.bloodGroup && (
              <Badge variant="neutral">Blood Group: {profile.bloodGroup}</Badge>
            )}
          </div>
        </div>

        <div className="grid gap-4 border-t border-slate-100 pt-4 lg:grid-cols-12 lg:items-center">
          <div className="space-y-2 lg:col-span-7">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-medium text-slate-700">
                <UserCheck
                  className="h-3.5 w-3.5 text-teal-600"
                  aria-hidden="true"
                />
                Profile Completeness
              </span>
              <span className="font-semibold text-slate-900">
                {completeness.completedCount}/{completeness.totalCount} fields
              </span>
            </div>

            <div
              role="progressbar"
              aria-label="Patient profile completeness"
              aria-valuenow={completeness.percentage}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-2 w-full overflow-hidden rounded-full bg-slate-200"
            >
              <div
                className="h-full rounded-full bg-teal-600 transition-all duration-300"
                style={{ width: `${completeness.percentage}%` }}
              />
            </div>

            {completeness.missingFields.length > 0 ? (
              <p className="text-xs text-slate-500">
                Missing:{" "}
                {completeness.missingFields
                  .map((field) => MISSING_FIELD_LABELS[field] ?? field)
                  .join(", ")}
              </p>
            ) : (
              <p className="text-xs text-teal-700">
                All core personal, contact, and emergency details are on file.
              </p>
            )}
          </div>

          {(createdLabel || updatedLabel) && (
            <dl className="grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2 lg:col-span-5">
              {createdLabel && (
                <div className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2">
                  <dt className="flex items-center gap-1 font-medium text-slate-500">
                    <CalendarClock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    Account Created
                  </dt>
                  <dd className="mt-0.5 font-medium text-slate-800">
                    {createdLabel}
                  </dd>
                </div>
              )}
              {updatedLabel && (
                <div className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2">
                  <dt className="flex items-center gap-1 font-medium text-slate-500">
                    <CalendarClock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    Last Updated
                  </dt>
                  <dd className="mt-0.5 font-medium text-slate-800">
                    {updatedLabel}
                  </dd>
                </div>
              )}
            </dl>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
