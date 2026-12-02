"use client";

import * as React from "react";
import { Eye, FileText, Loader2, Pill, RefreshCw } from "lucide-react";
import { usePatientAuth } from "@/hooks";
import { env } from "@/lib/env";
import { formatDateTime } from "@/lib/formatters";
import { patientDashboardService } from "@/services";
import { fetchPrescriptionPdfBlob } from "@/services/prescriptions/doctor-prescriptions.api.adapter";
import type { PatientDashboardPrescription } from "@/types";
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
} from "@/components/ui";

export function PatientPrescriptionsWorkspace() {
  const { accessToken: token } = usePatientAuth();

  const [prescriptions, setPrescriptions] = React.useState<
    PatientDashboardPrescription[]
  >([]);
  const [search, setSearch] = React.useState("");
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [viewingRx, setViewingRx] =
    React.useState<PatientDashboardPrescription | null>(null);

  const loadPrescriptions = React.useCallback(async () => {
    if (!token) return;
    setIsLoading(true);
    setError(null);
    try {
      const res = await patientDashboardService.getPrescriptions({
        token,
        role: "PATIENT",
      });
      setPrescriptions(res.data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load your prescriptions."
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
        const res = await patientDashboardService.getPrescriptions({
          token: token ?? undefined,
          role: "PATIENT",
        });
        if (!active) return;
        setPrescriptions(res.data);
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load your prescriptions."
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

  const loadViewedPrescription = React.useCallback(
    async (rx: PatientDashboardPrescription, signal: AbortSignal) => {
      if (!token) {
        throw new Error("Authentication credentials were not provided.");
      }
      if (env.useMockAuth) {
        const result = await patientDashboardService.downloadPrescriptionPdf(
          rx.id,
          { token, role: "PATIENT", signal }
        );
        return {
          blob: result.blob,
          mimeType: "application/pdf",
          filename: result.filename,
        };
      }
      return fetchPrescriptionPdfBlob(String(rx.id), token, signal, true);
    },
    [token]
  );

  const visible = React.useMemo(() => {
    if (!search.trim()) return prescriptions;
    const q = search.trim().toLowerCase();
    return prescriptions.filter(
      (rx) =>
        rx.diagnosis.toLowerCase().includes(q) ||
        (rx.doctor?.fullName.toLowerCase().includes(q) ?? false) ||
        rx.medicines.some((m) => m.name.toLowerCase().includes(q))
    );
  }, [prescriptions, search]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Prescriptions"
        description="Review digital e-prescriptions issued by your doctors, medication schedules, and official prescription previews."
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void loadPrescriptions()}
            disabled={isLoading}
            leftIcon={<RefreshCw className="h-4 w-4" />}
          >
            Refresh
          </Button>
        }
      />

      {error && (
        <Alert variant="error" title="Prescription error">
          {error}
        </Alert>
      )}

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Issued Prescriptions</CardTitle>
            <CardDescription>
              {visible.length} of {prescriptions.length} prescription(s)
            </CardDescription>
          </div>
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search diagnosis, medicine, or doctor..."
            className="w-64"
          />
        </CardHeader>

        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
              Loading prescriptions...
            </div>
          ) : visible.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-6 py-12 text-center">
              <FileText className="mx-auto h-6 w-6 text-slate-400" />
              <p className="mt-2 text-sm font-medium text-slate-800">
                No prescriptions found
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Digital prescriptions issued after your consultations will
                appear here automatically.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {visible.map((rx) => (
                <div
                  key={rx.id}
                  className="space-y-3 rounded-xl border border-slate-200 bg-white p-5"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="teal">RX #{rx.id}</Badge>
                        <h4 className="text-base font-semibold text-slate-900">
                          {rx.diagnosis}
                        </h4>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        Prescribed by{" "}
                        <span className="font-medium text-slate-700">
                          {rx.doctor?.fullName
                            ? `Dr. ${rx.doctor.fullName}`
                            : `Doctor #${rx.doctorId}`}
                        </span>
                        {rx.doctor?.specialization
                          ? ` (${rx.doctor.specialization})`
                          : ""}{" "}
                        • {formatDateTime(rx.createdAt)}
                      </p>
                    </div>

                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={() => setViewingRx(rx)}
                      leftIcon={<Eye className="h-3.5 w-3.5" />}
                    >
                      View Prescription
                    </Button>
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2">
                    {rx.medicines.map((med, idx) => (
                      <div
                        key={`${rx.id}-med-${idx}`}
                        className="rounded-lg border border-slate-100 bg-slate-50/80 p-3 text-xs"
                      >
                        <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                          <Pill className="h-3.5 w-3.5 text-sky-600" />
                          {med.name} — {med.dosage}
                        </div>
                        <p className="mt-1 text-slate-600">
                          {med.frequency} • {med.duration}
                        </p>
                        {med.instructions && (
                          <p className="mt-0.5 text-slate-500">
                            {med.instructions}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>

                  {(rx.dosageInstructions || rx.additionalNotes) && (
                    <div className="rounded-lg bg-sky-50/50 px-3.5 py-2.5 text-xs text-slate-700">
                      {rx.dosageInstructions && (
                        <p>
                          <strong>Instructions:</strong>{" "}
                          {rx.dosageInstructions}
                        </p>
                      )}
                      {rx.additionalNotes && (
                        <p className="mt-0.5">
                          <strong>Notes:</strong> {rx.additionalNotes}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {viewingRx && (
        <DocumentViewerModal
          isOpen={Boolean(viewingRx)}
          onClose={() => setViewingRx(null)}
          title={`Prescription RX #${viewingRx.id} — ${viewingRx.diagnosis}`}
          subtitle={
            viewingRx.doctor?.fullName
              ? `Prescribed by Dr. ${viewingRx.doctor.fullName} • ${formatDateTime(viewingRx.createdAt)}`
              : formatDateTime(viewingRx.createdAt)
          }
          mimeTypeHint="application/pdf"
          loadDocument={(signal) => loadViewedPrescription(viewingRx, signal)}
        />
      )}
    </div>
  );
}
