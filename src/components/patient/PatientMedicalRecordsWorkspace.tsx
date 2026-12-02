"use client";

import * as React from "react";
import {
  Eye,
  FileText,
  FolderHeart,
  Loader2,
  Plus,
  RefreshCw,
  UploadCloud,
} from "lucide-react";
import { useToast } from "@/context";
import { usePatientAuth } from "@/hooks";
import { env } from "@/lib/env";
import { formatDateTime } from "@/lib/formatters";
import {
  medicalRecordsService,
  type PlatformMedicalRecord,
} from "@/services/medical-records/medical-records.service";
import { DocumentViewerModal } from "@/components/shared/DocumentViewerModal";
import { PageHeader } from "@/components/layout";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Select,
  Textarea,
} from "@/components/ui";

const CATEGORY_OPTIONS = [
  { label: "Laboratory Report", value: "laboratory_report" },
  { label: "Diagnostic / Imaging", value: "diagnostic_report" },
  { label: "Prescription Copy", value: "prescription" },
  { label: "Biopsy / Histopathology", value: "biopsy_report" },
  { label: "Other Clinical Document", value: "other" },
];

export function PatientMedicalRecordsWorkspace() {
  const { accessToken: token } = usePatientAuth();
  const { showToast } = useToast();

  const [records, setRecords] = React.useState<PlatformMedicalRecord[]>([]);
  const [search, setSearch] = React.useState("");
  const [categoryFilter, setCategoryFilter] = React.useState("all");
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const [viewingRecord, setViewingRecord] =
    React.useState<PlatformMedicalRecord | null>(null);

  const [showUploadForm, setShowUploadForm] = React.useState(false);
  const [title, setTitle] = React.useState("");
  const [category, setCategory] = React.useState("laboratory_report");
  const [sourceFacility, setSourceFacility] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [isUploading, setIsUploading] = React.useState(false);

  const loadRecords = React.useCallback(async () => {
    if (!token) return;
    setIsLoading(true);
    setError(null);
    try {
      const res = await medicalRecordsService.listMyRecords(token);
      setRecords(res.data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load your medical records."
      );
    } finally {
      setIsLoading(false);
    }
  }, [token]);

  React.useEffect(() => {
    if (!token) return;
    let active = true;
    async function hydrate() {
      try {
        const res = await medicalRecordsService.listMyRecords(token);
        if (!active) return;
        setRecords(res.data);
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load your medical records."
        );
      } finally {
        if (active) setIsLoading(false);
      }
    }
    void hydrate();
    return () => {
      active = false;
    };
  }, [token]);

  const handleUploadRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);

    if (!title.trim() || title.trim().length < 2) {
      setError("Enter a descriptive record title (at least 2 characters).");
      return;
    }
    if (!selectedFile) {
      setError("Select a PDF or image file to upload.");
      return;
    }

    setIsUploading(true);
    try {
      const fileRes = await medicalRecordsService.uploadFile(
        selectedFile,
        undefined,
        token
      );
      const created = await medicalRecordsService.createRecord(
        {
          title: title.trim(),
          category,
          sourceFacility: sourceFacility.trim() || undefined,
          description: description.trim() || undefined,
          fileUrl: fileRes.data.fileUrl,
          fileType: fileRes.data.fileType,
          fileSize: fileRes.data.fileSize,
        },
        token
      );
      setRecords((prev) => [created.data, ...prev]);
      setTitle("");
      setSourceFacility("");
      setDescription("");
      setSelectedFile(null);
      setShowUploadForm(false);
      setFeedback("Medical record uploaded and secured in your vault.");
      showToast({
        variant: "success",
        title: "Medical Record Uploaded",
        message: `${created.data.title} has been saved and shared with your care team.`,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Unable to upload medical record.";
      setError(msg);
      showToast({
        variant: "error",
        title: "Upload Failed",
        message: msg,
      });
    } finally {
      setIsUploading(false);
    }
  };

  const handleOpenViewer = (rec: PlatformMedicalRecord) => {
    setError(null);
    setViewingRecord(rec);
  };

  const visible = React.useMemo(() => {
    return records.filter((rec) => {
      if (categoryFilter !== "all" && rec.category !== categoryFilter) {
        return false;
      }
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          rec.title.toLowerCase().includes(q) ||
          (rec.sourceFacility?.toLowerCase().includes(q) ?? false) ||
          (rec.description?.toLowerCase().includes(q) ?? false)
        );
      }
      return true;
    });
  }, [categoryFilter, records, search]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Medical Records Vault"
        description="Upload, organize, and securely share laboratory reports, scans, and clinical documents."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void loadRecords()}
              disabled={isLoading}
              leftIcon={<RefreshCw className="h-4 w-4" />}
            >
              Refresh
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => setShowUploadForm((v) => !v)}
              leftIcon={<Plus className="h-4 w-4" />}
            >
              {showUploadForm ? "Close Upload Form" : "Upload Document"}
            </Button>
          </div>
        }
      />

      {error && (
        <Alert variant="error" title="Medical record error">
          {error}
        </Alert>
      )}
      {feedback && (
        <Alert variant="success" title="Saved">
          {feedback}
        </Alert>
      )}

      {showUploadForm && (
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Upload Medical Document</CardTitle>
              <CardDescription>
                Accepted formats: PDF, PNG, JPEG (max 10 MB)
              </CardDescription>
            </div>
            <UploadCloud className="h-5 w-5 text-sky-600" />
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => void handleUploadRecord(e)}
              className="grid gap-4 sm:grid-cols-2"
            >
              <Input
                label="Document Title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Complete Blood Count (Dec 2026)"
                required
              />
              <Select
                label="Category"
                value={category}
                options={CATEGORY_OPTIONS}
                onChange={(e) => setCategory(e.target.value)}
              />
              <Input
                label="Lab / Hospital / Source"
                value={sourceFacility}
                onChange={(e) => setSourceFacility(e.target.value)}
                placeholder="Optional clinic or diagnostics lab"
              />
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Document File *
                </label>
                <input
                  type="file"
                  accept=".pdf,image/png,image/jpeg,image/webp"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                  className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-sky-50 file:px-3 file:py-1 file:text-xs file:font-semibold file:text-sky-700"
                />
              </div>
              <div className="sm:col-span-2">
                <Textarea
                  label="Clinical Summary / Notes"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Optional notes for your doctor"
                />
              </div>
              <div className="flex justify-end gap-2 sm:col-span-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowUploadForm(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  isLoading={isUploading}
                  leftIcon={<UploadCloud className="h-4 w-4" />}
                >
                  Upload &amp; Save Record
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Stored Health Records</CardTitle>
            <CardDescription>
              {visible.length} of {records.length} record(s)
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title or lab..."
              className="w-52"
            />
            <Select
              value={categoryFilter}
              options={[{ label: "All Categories", value: "all" }, ...CATEGORY_OPTIONS]}
              onChange={(e) => setCategoryFilter(e.target.value)}
            />
          </div>
        </CardHeader>

        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
              Loading records...
            </div>
          ) : visible.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-6 py-12 text-center">
              <FolderHeart className="mx-auto h-6 w-6 text-slate-400" />
              <p className="mt-2 text-sm font-medium text-slate-800">
                No medical records found
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Upload a PDF or lab image using &ldquo;Upload Document&rdquo;
                above to keep your care history organized.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {visible.map((rec) => (
                <div
                  key={rec.id}
                  className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <FileText className="h-4 w-4 text-teal-600" />
                      <h4 className="text-sm font-semibold text-slate-900">
                        {rec.title}
                      </h4>
                      <Badge variant="primary">
                        {rec.category.replace(/_/g, " ")}
                      </Badge>
                    </div>
                    {rec.description && (
                      <p className="text-xs text-slate-600">{rec.description}</p>
                    )}
                    <p className="text-xs text-slate-400">
                      Uploaded {formatDateTime(rec.createdAt)} •{" "}
                      {Math.max(1, Math.round(rec.fileSize / 1024))} KB
                      {rec.sourceFacility ? ` • ${rec.sourceFacility}` : ""}
                    </p>
                  </div>

                  {!env.useMockAuth && (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={() => handleOpenViewer(rec)}
                      leftIcon={<Eye className="h-3.5 w-3.5" />}
                    >
                      View Document
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {viewingRecord && (
        <DocumentViewerModal
          isOpen={Boolean(viewingRecord)}
          onClose={() => setViewingRecord(null)}
          title={viewingRecord.title}
          subtitle={`${viewingRecord.category.replace(/_/g, " ")} • Uploaded ${formatDateTime(viewingRecord.createdAt)}`}
          mimeTypeHint={viewingRecord.fileType}
          loadDocument={(signal) =>
            medicalRecordsService.fetchFileBlob(
              viewingRecord.fileUrl,
              token,
              signal
            )
          }
        />
      )}
    </div>
  );
}
