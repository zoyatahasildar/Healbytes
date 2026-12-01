import {
  Bell,
  CalendarClock,
  FileText,
  FolderHeart,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/cn";
import {
  countUnreadNotifications,
  selectUpcomingAppointments,
} from "@/lib/patient-dashboard.helpers";
import type { PatientDashboardSnapshot } from "@/types";
import { Card } from "@/components/ui";

export interface PatientDashboardStatsProps {
  snapshot: PatientDashboardSnapshot | null;
  isLoading: boolean;
  referenceNow?: string;
}

interface KpiItem {
  key: string;
  label: string;
  value: string | number;
  helperText: string;
  icon: LucideIcon;
  accent: "sky" | "teal";
  isUnavailable: boolean;
}

export function PatientDashboardStats({
  snapshot,
  isLoading,
  referenceNow,
}: PatientDashboardStatsProps) {
  if (isLoading && !snapshot) {
    return (
      <section
        aria-label="Patient dashboard summary metrics"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {Array.from({ length: 4 }).map((_, index) => (
          <Card key={index} padding="md" className="animate-pulse">
            <div className="flex items-start justify-between gap-4">
              <div className="w-full space-y-2.5">
                <div className="h-3 w-28 rounded bg-slate-200" />
                <div className="h-7 w-14 rounded bg-slate-200" />
                <div className="h-3 w-36 rounded bg-slate-100" />
              </div>
              <div className="h-10 w-10 shrink-0 rounded-xl bg-slate-100" />
            </div>
          </Card>
        ))}
      </section>
    );
  }

  const upcomingCount =
    snapshot?.appointments.status === "fulfilled"
      ? selectUpcomingAppointments(snapshot.appointments.data, {
          now: referenceNow,
        }).length
      : null;

  const recordsCount =
    snapshot?.medicalRecords.status === "fulfilled"
      ? snapshot.medicalRecords.data.length
      : null;

  const prescriptionsCount =
    snapshot?.prescriptions.status === "fulfilled"
      ? snapshot.prescriptions.data.length
      : null;

  const unreadNotificationsCount =
    snapshot?.notifications.status === "fulfilled"
      ? countUnreadNotifications(snapshot.notifications.data)
      : null;

  const items: KpiItem[] = [
    {
      key: "upcoming-appointments",
      label: "Upcoming Appointments",
      value: upcomingCount !== null ? upcomingCount : "Unavailable",
      helperText:
        upcomingCount !== null
          ? upcomingCount === 0
            ? "No upcoming consultations"
            : "Scheduled or pending review"
          : "Appointments section failed to load",
      icon: CalendarClock,
      accent: "sky",
      isUnavailable: upcomingCount === null,
    },
    {
      key: "medical-records",
      label: "Medical Records",
      value: recordsCount !== null ? recordsCount : "Unavailable",
      helperText:
        recordsCount !== null
          ? recordsCount === 0
            ? "No documents uploaded yet"
            : "Uploaded clinical documents"
          : "Records section failed to load",
      icon: FolderHeart,
      accent: "teal",
      isUnavailable: recordsCount === null,
    },
    {
      key: "prescriptions",
      label: "Prescriptions",
      value: prescriptionsCount !== null ? prescriptionsCount : "Unavailable",
      helperText:
        prescriptionsCount !== null
          ? prescriptionsCount === 0
            ? "No prescriptions issued yet"
            : "Issued by your doctors"
          : "Prescriptions section failed to load",
      icon: FileText,
      accent: "sky",
      isUnavailable: prescriptionsCount === null,
    },
    {
      key: "unread-notifications",
      label: "Unread Notifications",
      value:
        unreadNotificationsCount !== null
          ? unreadNotificationsCount
          : "Unavailable",
      helperText:
        unreadNotificationsCount !== null
          ? unreadNotificationsCount === 0
            ? "All caught up"
            : "Alerts awaiting review"
          : "Notifications section failed to load",
      icon: Bell,
      accent: "teal",
      isUnavailable: unreadNotificationsCount === null,
    },
  ];

  return (
    <section
      aria-label="Patient dashboard summary metrics"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
    >
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <Card
            key={item.key}
            padding="md"
            className="hb-interactive-card flex items-start justify-between gap-4 border-slate-200/85 bg-gradient-to-br from-white via-white to-slate-50/70 hover:border-sky-200"
          >
            <div className="min-w-0 space-y-1">
              <p className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                {item.label}
              </p>
              <p
                className={cn(
                  "font-bold tracking-tight",
                  item.isUnavailable
                    ? "text-base text-amber-700"
                    : "text-2xl text-slate-900"
                )}
              >
                {item.value}
              </p>
              <p className="text-xs text-slate-500">{item.helperText}</p>
            </div>

            <div
              className={cn(
                "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border shadow-2xs",
                item.isUnavailable
                  ? "border-amber-200 bg-amber-50 text-amber-600"
                  : item.accent === "teal"
                    ? "border-teal-100 bg-gradient-to-br from-teal-50 to-emerald-50/70 text-teal-600"
                    : "border-sky-100 bg-gradient-to-br from-sky-50 to-cyan-50/70 text-sky-600"
              )}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
            </div>
          </Card>
        );
      })}
    </section>
  );
}
