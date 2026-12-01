import { Calendar, Droplets, Mail, Phone, UserCheck } from "lucide-react";
import { PATIENT_PAGE_META, PATIENT_ROUTES } from "@/constants";
import {
  computePatientProfileCompleteness,
  formatDateOnlyConsistent,
} from "@/lib/patient-dashboard.helpers";
import type { PatientProfile } from "@/types";
import {
  Avatar,
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui";
import Link from "next/link";

export interface ProfileSummaryCardProps {
  profile: PatientProfile | null;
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

export function ProfileSummaryCard({ profile }: ProfileSummaryCardProps) {
  const completeness = computePatientProfileCompleteness(profile);
  const isProfilePageImplemented = Boolean(
    PATIENT_PAGE_META[PATIENT_ROUTES.profile]?.implemented
  );

  const displayName = profile?.fullName || "Patient Account";
  const formattedDob = profile?.dateOfBirth
    ? formatDateOnlyConsistent(profile.dateOfBirth, { includeYear: true })
    : null;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-3">
          <Avatar name={displayName} size="lg" />
          <div className="min-w-0">
            <CardTitle className="truncate">{displayName}</CardTitle>
            <CardDescription>Patient Profile Summary</CardDescription>
          </div>
        </div>
        <Badge variant={completeness.isComplete ? "teal" : "primary"} dot>
          {completeness.percentage}% Complete
        </Badge>
      </CardHeader>

      <CardContent className="space-y-4">
        <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
          <div className="flex items-start gap-2.5 rounded-lg border border-slate-100 bg-slate-50/70 p-2.5">
            <Mail
              className="mt-0.5 h-4 w-4 shrink-0 text-slate-400"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <dt className="text-[11px] font-medium tracking-wide text-slate-500 uppercase">
                Email
              </dt>
              <dd className="truncate font-medium text-slate-800">
                {profile?.email || "Not provided"}
              </dd>
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-lg border border-slate-100 bg-slate-50/70 p-2.5">
            <Phone
              className="mt-0.5 h-4 w-4 shrink-0 text-slate-400"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <dt className="text-[11px] font-medium tracking-wide text-slate-500 uppercase">
                Phone
              </dt>
              <dd className="truncate font-medium text-slate-800">
                {profile?.phoneNumber || "Not provided"}
              </dd>
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-lg border border-slate-100 bg-slate-50/70 p-2.5">
            <Droplets
              className="mt-0.5 h-4 w-4 shrink-0 text-rose-500"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <dt className="text-[11px] font-medium tracking-wide text-slate-500 uppercase">
                Blood Group
              </dt>
              <dd className="font-medium text-slate-800">
                {profile?.bloodGroup || "Not specified"}
              </dd>
            </div>
          </div>

          {formattedDob && (
            <div className="flex items-start gap-2.5 rounded-lg border border-slate-100 bg-slate-50/70 p-2.5">
              <Calendar
                className="mt-0.5 h-4 w-4 shrink-0 text-sky-600"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <dt className="text-[11px] font-medium tracking-wide text-slate-500 uppercase">
                  Date of Birth
                </dt>
                <dd className="font-medium text-slate-800">{formattedDob}</dd>
              </div>
            </div>
          )}
        </dl>

        <div className="space-y-2 rounded-xl border border-slate-200/80 bg-slate-50/50 p-3">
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
              All core demographic and emergency contact details are on file.
            </p>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 pt-3">
          {isProfilePageImplemented ? (
            <Link
              href={PATIENT_ROUTES.profile}
              className="text-xs font-semibold text-sky-600 hover:text-sky-700"
            >
              Manage profile details
            </Link>
          ) : (
            <span className="text-xs text-slate-500">
              Profile editing page coming soon
            </span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
