import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowLeft } from "lucide-react";
import { DOCTOR_ROUTES } from "@/constants";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui";
import { PageHeader } from "@/components/layout";

export interface DoctorModuleShellProps {
  title: string;
  subtitle: string;
  icon: LucideIcon;
  endpointHint?: string;
}

export function DoctorModuleShell({
  title,
  subtitle,
  icon: Icon,
  endpointHint,
}: DoctorModuleShellProps) {
  return (
    <div className="space-y-6">
      <PageHeader
        title={title}
        description={subtitle}
        actions={
          <Link
            href={DOCTOR_ROUTES.dashboard}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Dashboard
          </Link>
        }
      />

      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-sky-100 bg-sky-50 text-sky-600">
              <Icon className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <CardTitle>{title} Workspace</CardTitle>
              <p className="text-xs text-slate-500">
                Module shell initialized and ready for feature implementation.
              </p>
            </div>
          </div>
          <Badge variant="primary">Shell Ready</Badge>
        </CardHeader>

        <CardContent className="space-y-3 text-sm text-slate-600">
          <p>
            This route is connected to the HealBytes doctor navigation shell and
            uses the shared responsive layout, UI primitives, and API client
            architecture.
          </p>
          {endpointHint && (
            <p className="text-xs text-slate-500">
              Planned backend integration:{" "}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-700">
                {endpointHint}
              </code>
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
