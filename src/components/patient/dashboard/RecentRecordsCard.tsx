import { Eye, FolderHeart, Lock, RefreshCw } from "lucide-react";
import {
  formatDateOnlyConsistent,
  formatFileSize,
  selectRecentMedicalRecords,
} from "@/lib/patient-dashboard.helpers";
import type {
  PatientDashboardMedicalRecord,
  PatientDashboardSectionResult,
} from "@/types";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui";

export interface RecentRecordsCardProps {
  section: PatientDashboardSectionResult<PatientDashboardMedicalRecord[]> | null;
  isLoading: boolean;
  onViewRecord?: (record: PatientDashboardMedicalRecord) => void;
  onRetry?: () => void;
}

function formatFileTypeLabel(mimeOrType: string): string {
  const normalized = mimeOrType.trim().toLowerCase();
  if (normalized === "application/pdf" || normalized.endsWith("/pdf")) {
    return "PDF";
  }
  if (normalized.startsWith("image/")) {
    return normalized.replace("image/", "").toUpperCase();
  }
  const slashIndex = normalized.lastIndexOf("/");
  if (slashIndex !== -1 && slashIndex < normalized.length - 1) {
    return normalized.slice(slashIndex + 1).toUpperCase();
  }
  return mimeOrType.toUpperCase();
}

export function RecentRecordsCard({
  section,
  isLoading,
  onViewRecord,
  onRetry,
}: RecentRecordsCardProps) {
  const recentRecords =
    section?.status === "fulfilled"
      ? selectRecentMedicalRecords(section.data, 5)
      : [];

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Recent Medical Records</CardTitle>
          <CardDescription>
            Latest lab reports and clinical documents on your account
          </CardDescription>
        </div>
        <Badge variant="neutral" className="gap-1">
          <Lock className="h-3 w-3" aria-hidden="true" />
          Protected Files
        </Badge>
      </CardHeader>

      <CardContent>
        {isLoading && !section ? (
          <div className="space-y-3" aria-label="Loading medical records">
            {Array.from({ length: 2 }).map((_, idx) => (
              <div
                key={idx}
                className="animate-pulse rounded-xl border border-slate-100 p-3.5"
              >
                <div className="h-4 w-48 rounded bg-slate-200" />
                <div className="mt-2 h-3 w-36 rounded bg-slate-100" />
              </div>
            ))}
          </div>
        ) : section?.status === "rejected" ? (
          <Alert variant="error" title="Unable to load medical records">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <span>{section.error.message}</span>
              {onRetry && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={onRetry}
                  leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                >
                  Retry
                </Button>
              )}
            </div>
          </Alert>
        ) : recentRecords.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-8 text-center">
            <FolderHeart
              className="h-8 w-8 text-slate-300"
              aria-hidden="true"
            />
            <p className="mt-2 text-sm font-medium text-slate-700">
              No medical records yet
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Lab reports and diagnostic documents shared with your care team
              will appear here.
            </p>
          </div>
        ) : (
          <ul className="space-y-2.5">
            {recentRecords.map((record) => (
              <li
                key={record.id}
                className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/40 p-3.5 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {record.title}
                    </p>
                    <Badge variant="primary">
                      {formatFileTypeLabel(record.fileType)}
                    </Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                    <span>
                      Uploaded{" "}
                      {formatDateOnlyConsistent(record.createdAt, {
                        includeYear: true,
                      })}
                    </span>
                    <span>{formatFileSize(record.fileSize)}</span>
                  </div>
                </div>
                {onViewRecord && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => onViewRecord(record)}
                    leftIcon={<Eye className="h-3.5 w-3.5" />}
                    aria-label={`View medical record ${record.title}`}
                  >
                    View
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
