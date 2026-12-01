import Link from "next/link";
import {
  ArrowRight,
  CalendarCheck,
  FileText,
  FolderHeart,
  type LucideIcon,
  MessageSquare,
  Stethoscope,
} from "lucide-react";
import { PATIENT_PAGE_META, PATIENT_ROUTES } from "@/constants";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui";

interface QuickActionItem {
  label: string;
  description: string;
  href: string;
  icon: LucideIcon;
}

const QUICK_ACTIONS: readonly QuickActionItem[] = [
  {
    label: "Find Doctors",
    description: "Browse specialists and view consultation availability",
    href: PATIENT_ROUTES.doctors,
    icon: Stethoscope,
  },
  {
    label: "Appointments",
    description: "Review upcoming bookings and consultation requests",
    href: PATIENT_ROUTES.appointments,
    icon: CalendarCheck,
  },
  {
    label: "Medical Records",
    description: "Access lab reports and uploaded health documents",
    href: PATIENT_ROUTES.records,
    icon: FolderHeart,
  },
  {
    label: "Prescriptions",
    description: "Inspect medication lists and dosage guidance",
    href: PATIENT_ROUTES.prescriptions,
    icon: FileText,
  },
  {
    label: "Messages",
    description: "Chat with doctors about ongoing consultations",
    href: PATIENT_ROUTES.messages,
    icon: MessageSquare,
  },
];

export function QuickActionsCard() {
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Quick Actions</CardTitle>
          <CardDescription>
            Shortcuts to Patient Portal care modules
          </CardDescription>
        </div>
        <Badge variant="neutral">Portal Modules</Badge>
      </CardHeader>

      <CardContent>
        <ul className="space-y-2">
          {QUICK_ACTIONS.map((action) => {
            const Icon = action.icon;
            const isImplemented = Boolean(
              PATIENT_PAGE_META[action.href]?.implemented
            );

            if (isImplemented) {
              return (
                <li key={action.href}>
                  <Link
                    href={action.href}
                    className="group flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white p-3 transition-colors hover:border-sky-200 hover:bg-sky-50/50"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-sky-100 bg-sky-50 text-sky-600">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900">
                          {action.label}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {action.description}
                        </p>
                      </div>
                    </div>
                    <ArrowRight
                      className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-sky-600"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              );
            }

            return (
              <li key={action.href}>
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  title={`${action.label} — Coming soon`}
                  className="flex w-full cursor-not-allowed items-center justify-between gap-3 rounded-xl border border-slate-200/70 bg-slate-50/60 p-3 text-left opacity-80"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-400">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-600">
                        {action.label}
                      </p>
                      <p className="truncate text-xs text-slate-400">
                        {action.description}
                      </p>
                    </div>
                  </div>
                  <Badge variant="neutral" className="shrink-0">
                    Coming Soon
                  </Badge>
                </button>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
