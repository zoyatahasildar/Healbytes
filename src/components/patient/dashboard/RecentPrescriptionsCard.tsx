import { Eye, FileText, Pill, RefreshCw } from "lucide-react";
import {
  formatDateOnlyConsistent,
  selectRecentPrescriptions,
} from "@/lib/patient-dashboard.helpers";
import type {
  PatientDashboardPrescription,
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

export interface RecentPrescriptionsCardProps {
  section:
    | PatientDashboardSectionResult<PatientDashboardPrescription[]>
    | null;
  isLoading: boolean;
  downloadingPrescriptionId?: number | null;
  downloadError?: string | null;
  onViewPrescription?: (prescription: PatientDashboardPrescription) => void;
  onDownloadPdf?: (prescriptionId: number) => void;
  onRetry?: () => void;
}

export function RecentPrescriptionsCard({
  section,
  isLoading,
  downloadingPrescriptionId = null,
  downloadError = null,
  onViewPrescription,
  onDownloadPdf,
  onRetry,
}: RecentPrescriptionsCardProps) {
  const recentPrescriptions =
    section?.status === "fulfilled"
      ? selectRecentPrescriptions(section.data, 5)
      : [];

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Recent Prescriptions</CardTitle>
          <CardDescription>
            Digital prescriptions issued after your consultations
          </CardDescription>
        </div>
        <Badge variant="teal">E-Prescriptions</Badge>
      </CardHeader>

      <CardContent className="space-y-3">
        {downloadError && (
          <Alert variant="error" title="PDF download failed">
            {downloadError}
          </Alert>
        )}

        {isLoading && !section ? (
          <div className="space-y-3" aria-label="Loading prescriptions">
            {Array.from({ length: 2 }).map((_, idx) => (
              <div
                key={idx}
                className="animate-pulse rounded-xl border border-slate-100 p-3.5"
              >
                <div className="h-4 w-52 rounded bg-slate-200" />
                <div className="mt-2 h-3 w-40 rounded bg-slate-100" />
              </div>
            ))}
          </div>
        ) : section?.status === "rejected" ? (
          <Alert variant="error" title="Unable to load prescriptions">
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
        ) : recentPrescriptions.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-8 text-center">
            <FileText
              className="h-8 w-8 text-slate-300"
              aria-hidden="true"
            />
            <p className="mt-2 text-sm font-medium text-slate-700">
              No prescriptions yet
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Medications and dosage guidance issued by your doctor will appear
              here.
            </p>
          </div>
        ) : (
          <ul className="space-y-3">
            {recentPrescriptions.map((prescription) => {
              const doctorName =
                prescription.doctor?.fullName ||
                `Doctor #${prescription.doctorId}`;
              const specialization = prescription.doctor?.specialization;
              const medicineCount = prescription.medicines.length;
              const isDownloading =
                downloadingPrescriptionId === prescription.id;

              return (
                <li
                  key={prescription.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/40 p-3.5 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {prescription.diagnosis}
                    </p>
                    <p className="text-xs text-slate-600">
                      <span className="font-medium text-slate-700">
                        {doctorName}
                      </span>
                      {specialization ? ` • ${specialization}` : ""}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Pill
                          className="h-3.5 w-3.5 text-teal-600"
                          aria-hidden="true"
                        />
                        {medicineCount}{" "}
                        {medicineCount === 1 ? "medicine" : "medicines"}
                      </span>
                      <span>
                        Issued{" "}
                        {formatDateOnlyConsistent(prescription.createdAt, {
                          includeYear: true,
                        })}
                      </span>
                    </div>
                  </div>

                  <Button
                    size="sm"
                    variant="outline"
                    isLoading={isDownloading}
                    disabled={
                      downloadingPrescriptionId !== null && !isDownloading
                    }
                    onClick={() =>
                      onViewPrescription
                        ? onViewPrescription(prescription)
                        : onDownloadPdf?.(prescription.id)
                    }
                    leftIcon={<Eye className="h-3.5 w-3.5" />}
                    aria-label={`View prescription ${prescription.diagnosis}`}
                  >
                    View
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
