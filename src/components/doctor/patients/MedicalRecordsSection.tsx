"use client";

import * as React from "react";
import { Download, Eye, FileText, Paperclip, ShieldAlert } from "lucide-react";
import { useAuth } from "@/hooks";
import { env } from "@/lib/env";
import {
  MEDICAL_RECORD_CATEGORY_META,
  filterPatientMedicalRecords,
  getMedicalRecordCategoryLabel,
  isValidDocumentReference,
} from "@/lib/doctor-patients.validators";
import { formatDateTime } from "@/lib/formatters";
import { medicalRecordsService } from "@/services";
import type { MedicalRecordCategory, PatientMedicalRecord } from "@/types";
import { DocumentViewerModal } from "@/components/shared/DocumentViewerModal";
import { Alert, Badge, Button, Select } from "@/components/ui";

export interface MedicalRecordsSectionProps {
  records: PatientMedicalRecord[];
}

export function MedicalRecordsSection({ records }: MedicalRecordsSectionProps) {
  const { token } = useAuth();
  const [selectedCategory, setSelectedCategory] = React.useState<
    MedicalRecordCategory | "all"
  >("all");
  const [downloadingId, setDownloadingId] = React.useState<string | null>(null);
  const [downloadError, setDownloadError] = React.useState<string | null>(null);
  const [viewingRecord, setViewingRecord] =
    React.useState<PatientMedicalRecord | null>(null);

  const categoryCounts = React.useMemo(() => {
    const map = new Map<MedicalRecordCategory, number>();
    for (const rec of records) {
      map.set(rec.category, (map.get(rec.category) ?? 0) + 1);
    }
    return map;
  }, [records]);

  const categoryOptions = React.useMemo(
    () => [
      { label: `All Categories (${records.length})`, value: "all" },
      ...MEDICAL_RECORD_CATEGORY_META.map((cat) => ({
        label: `${cat.label} (${categoryCounts.get(cat.key) ?? 0})`,
        value: cat.key,
      })),
    ],
    [categoryCounts, records.length]
  );

  const filteredRecords = React.useMemo(
    () => filterPatientMedicalRecords(records, selectedCategory),
    [records, selectedCategory]
  );

  const handleDownload = async (record: PatientMedicalRecord) => {
    if (!record.fileReference?.downloadEndpoint) return;
    setDownloadError(null);
    setDownloadingId(record.id);
    try {
      await medicalRecordsService.downloadFile(
        record.fileReference.downloadEndpoint,
        record.fileReference.fileName || `${record.title}.pdf`,
        token
      );
    } catch (error) {
      setDownloadError(
        error instanceof Error
          ? error.message
          : "Unable to download medical document."
      );
    } finally {
      setDownloadingId(null);
    }
  };

  if (records.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-8 text-center">
        <FileText
          className="mx-auto h-5 w-5 text-slate-400"
          aria-hidden="true"
        />
        <p className="mt-2 text-sm font-medium text-slate-800">
          No medical records available
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Authorized laboratory, diagnostic, imaging, biopsy, and medication
          documents appear here once uploaded.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <Select
          label="Filter by Medical Record Category"
          value={selectedCategory}
          options={categoryOptions}
          onChange={(e) =>
            setSelectedCategory(
              e.target.value as MedicalRecordCategory | "all"
            )
          }
          wrapperClassName="sm:max-w-xs"
        />

        <p className="text-xs text-slate-500">
          Showing {filteredRecords.length} of {records.length} authorized{" "}
          {records.length === 1 ? "document" : "documents"}
        </p>
      </div>

      {downloadError && (
        <Alert variant="error" title="Download failed">
          {downloadError}
        </Alert>
      )}

      {filteredRecords.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center">
          <p className="text-sm font-medium text-slate-800">
            No records in &ldquo;
            {selectedCategory === "all"
              ? "All Categories"
              : getMedicalRecordCategoryLabel(selectedCategory)}
            &rdquo;
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Select another category above to view other medical documents.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredRecords.map((record) => {
            const isUnclassified =
              record.classificationStatus === "unclassified" ||
              record.category === "unclassified";
            const hasValidFile = isValidDocumentReference(record.fileReference);

            return (
              <div
                key={record.id}
                className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-4"
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <FileText
                        className="h-4 w-4 shrink-0 text-teal-600"
                        aria-hidden="true"
                      />
                      <h5 className="text-sm font-semibold text-slate-900">
                        {record.title}
                      </h5>
                    </div>
                    <p className="text-xs text-slate-500">
                      Recorded: {formatDateTime(record.recordedAt)}
                      {record.sourceFacility
                        ? ` • ${record.sourceFacility}`
                        : ""}
                      {record.uploadedBy ? ` • ${record.uploadedBy}` : ""}
                    </p>
                  </div>

                  <Badge
                    variant={isUnclassified ? "warning" : "primary"}
                    dot
                    className="shrink-0"
                  >
                    {isUnclassified
                      ? "Unclassified"
                      : getMedicalRecordCategoryLabel(record.category)}
                  </Badge>
                </div>

                {record.summary && (
                  <p className="text-xs leading-relaxed text-slate-600">
                    {record.summary}
                  </p>
                )}

                {record.fileReference && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/80 px-3 py-2 text-xs">
                    {hasValidFile ? (
                      <>
                        <div className="flex min-w-0 items-center gap-2 text-slate-700">
                          <Paperclip
                            className="h-3.5 w-3.5 shrink-0 text-slate-400"
                            aria-hidden="true"
                          />
                          <span className="truncate font-mono font-medium">
                            {record.fileReference.fileName}
                          </span>
                          {record.fileReference.sizeLabel && (
                            <span className="text-slate-400">
                              ({record.fileReference.sizeLabel})
                            </span>
                          )}
                        </div>
                        {!env.useMockAuth &&
                        record.fileReference.downloadEndpoint ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              onClick={() => setViewingRecord(record)}
                              leftIcon={<Eye className="h-3.5 w-3.5" />}
                            >
                              View
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              isLoading={downloadingId === record.id}
                              onClick={() => void handleDownload(record)}
                              leftIcon={<Download className="h-3.5 w-3.5" />}
                            >
                              Download
                            </Button>
                          </div>
                        ) : (
                          <span className="font-mono text-[11px] text-slate-400">
                            Ref: {record.fileReference.documentId}
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-amber-700">
                        <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                        Document reference failed metadata validation.
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {viewingRecord && viewingRecord.fileReference?.downloadEndpoint && (
        <DocumentViewerModal
          isOpen={Boolean(viewingRecord)}
          onClose={() => setViewingRecord(null)}
          title={viewingRecord.title}
          subtitle={`${getMedicalRecordCategoryLabel(viewingRecord.category)} • ${formatDateTime(viewingRecord.recordedAt)}`}
          mimeTypeHint={viewingRecord.fileReference.mimeType}
          loadDocument={(signal) =>
            medicalRecordsService.fetchFileBlob(
              viewingRecord.fileReference!.downloadEndpoint!,
              token,
              signal
            )
          }
        />
      )}
    </div>
  );
}
