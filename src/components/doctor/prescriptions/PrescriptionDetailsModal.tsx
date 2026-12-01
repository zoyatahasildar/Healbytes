"use client";

import * as React from "react";
import {
  Ban,
  Calendar,
  CheckCircle2,
  Download,
  Edit3,
  FileCheck2,
  GitBranch,
  History,
  Printer,
  Send,
  Stethoscope,
  User,
} from "lucide-react";
import { env } from "@/lib/env";
import {
  canAmendPrescription,
  canCancelPrescription,
  canEditPrescription,
  canIssuePrescription,
  getFoodTimingLabel,
  getMedicineRouteLabel,
} from "@/lib/doctor-prescriptions.validators";
import { formatDateOnly, formatDateTime } from "@/lib/formatters";
import { doctorPrescriptionsService } from "@/services";
import { downloadDoctorPrescriptionPdf } from "@/services/prescriptions/doctor-prescriptions.api.adapter";
import type { DoctorPrescription, PrescriptionAuditEntry } from "@/types";
import { Alert, Badge, Button, Input, Modal } from "@/components/ui";
import { PrescriptionStatusBadge } from "./PrescriptionStatusBadge";

export interface PrescriptionDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  prescription: DoctorPrescription | null;
  onEditDraft: (prescription: DoctorPrescription) => void;
  onIssued: (prescription: DoctorPrescription) => void;
  onCancelled: (prescription: DoctorPrescription) => void;
  onAmendedDraftCreated: (draft: DoctorPrescription) => void;
  token?: string | null;
}

const AUDIT_ACTION_LABELS: Record<PrescriptionAuditEntry["action"], string> = {
  created_draft: "Draft Created",
  updated_draft: "Draft Updated",
  issued: "Prescription Issued",
  cancelled: "Prescription Cancelled",
  amended_copy: "Correction Draft Created",
};

export function PrescriptionDetailsModal({
  isOpen,
  onClose,
  prescription,
  onEditDraft,
  onIssued,
  onCancelled,
  onAmendedDraftCreated,
  token,
}: PrescriptionDetailsModalProps) {
  const authToken = token ?? undefined;
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [busyAction, setBusyAction] = React.useState<
    "issue" | "cancel" | "amend" | null
  >(null);
  const [showCancelConfirm, setShowCancelConfirm] = React.useState(false);
  const [cancellationReason, setCancellationReason] = React.useState("");

  if (!prescription) return null;

  const editable = canEditPrescription(prescription.status);
  const issuable = canIssuePrescription(prescription.status);
  const cancellable = canCancelPrescription(prescription.status);
  const amendable = canAmendPrescription(prescription.status);

  const handlePrint = () => {
    if (typeof window !== "undefined") {
      window.print();
    }
  };

  const handleIssue = async () => {
    setBusyAction("issue");
    setActionError(null);
    try {
      const response = await doctorPrescriptionsService.issuePrescription(
        prescription.id,
        authToken
      );
      if (!response.success || !response.data) {
        setActionError(
          response.message || "Unable to issue prescription right now."
        );
        return;
      }
      onIssued(response.data);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "Unable to issue prescription right now."
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmCancel = async () => {
    setBusyAction("cancel");
    setActionError(null);
    try {
      const response = await doctorPrescriptionsService.cancelPrescription(
        prescription.id,
        { reason: cancellationReason.trim() || undefined },
        authToken
      );
      if (!response.success || !response.data) {
        setActionError(
          response.message || "Unable to cancel prescription right now."
        );
        return;
      }
      setShowCancelConfirm(false);
      setCancellationReason("");
      onCancelled(response.data);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "Unable to cancel prescription right now."
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateAmendmentDraft = async () => {
    setBusyAction("amend");
    setActionError(null);
    try {
      const response = await doctorPrescriptionsService.createAmendmentDraft(
        prescription.id,
        authToken
      );
      if (!response.success || !response.data) {
        setActionError(
          response.message || "Unable to create correction draft right now."
        );
        return;
      }
      onAmendedDraftCreated(response.data);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "Unable to create correction draft right now."
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadPdf = async () => {
    setActionError(null);
    try {
      const blob = await downloadDoctorPrescriptionPdf(
        prescription.id,
        authToken
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${prescription.prescriptionCode || `prescription-${prescription.id}`}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "Unable to download prescription PDF right now."
      );
    }
  };

  const footer = (
    <div className="hb-print-hidden flex w-full flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {!env.useMockAuth && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => void handleDownloadPdf()}
            disabled={Boolean(busyAction)}
            leftIcon={<Download className="h-4 w-4" />}
          >
            Download PDF
          </Button>
        )}

        <Button
          variant="outline"
          size="sm"
          onClick={handlePrint}
          disabled={Boolean(busyAction)}
          leftIcon={<Printer className="h-4 w-4" />}
        >
          Print Prescription
        </Button>

        {editable && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => onEditDraft(prescription)}
            disabled={Boolean(busyAction)}
            leftIcon={<Edit3 className="h-4 w-4" />}
          >
            Edit Draft
          </Button>
        )}

        {amendable && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => void handleCreateAmendmentDraft()}
            isLoading={busyAction === "amend"}
            disabled={Boolean(busyAction)}
            leftIcon={<GitBranch className="h-4 w-4" />}
          >
            Create Correction Draft
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {cancellable && !showCancelConfirm && (
          <Button
            variant="danger"
            size="sm"
            onClick={() => setShowCancelConfirm(true)}
            disabled={Boolean(busyAction)}
            leftIcon={<Ban className="h-4 w-4" />}
          >
            Cancel Prescription
          </Button>
        )}

        {issuable && (
          <Button
            variant="primary"
            size="sm"
            onClick={() => void handleIssue()}
            isLoading={busyAction === "issue"}
            disabled={Boolean(busyAction)}
            leftIcon={<Send className="h-4 w-4" />}
          >
            Issue Prescription
          </Button>
        )}

        <Button
          variant="ghost"
          size="sm"
          onClick={onClose}
          disabled={Boolean(busyAction)}
        >
          Close
        </Button>
      </div>
    </div>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={busyAction ? () => undefined : onClose}
      title={`Prescription ${prescription.prescriptionCode}`}
      description="Structured clinical medication order and audit record"
      size="xl"
      closeOnBackdropClick={!busyAction}
      footer={footer}
    >
      <div className="space-y-5">
        {actionError && (
          <Alert
            variant="error"
            title="Unable to complete action"
            className="hb-print-hidden"
          >
            {actionError}
          </Alert>
        )}

        {showCancelConfirm && (
          <div className="hb-print-hidden space-y-3 rounded-xl border border-rose-200 bg-rose-50/70 p-4">
            <p className="text-sm font-semibold text-rose-900">
              Confirm Prescription Cancellation
            </p>
            <p className="text-xs text-rose-700">
              Cancelling this prescription marks it inactive in the audit record.
              Provide an optional clinical reason below.
            </p>
            <Input
              label="Cancellation Reason (Optional)"
              value={cancellationReason}
              onChange={(event) => setCancellationReason(event.target.value)}
              placeholder="e.g. Updated therapy via revised prescription"
            />
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setShowCancelConfirm(false);
                  setCancellationReason("");
                }}
                disabled={busyAction === "cancel"}
              >
                Keep Prescription
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={() => void handleConfirmCancel()}
                isLoading={busyAction === "cancel"}
              >
                Confirm Cancellation
              </Button>
            </div>
          </div>
        )}

        {/* Print-friendly clinical sheet */}
        <div className="hb-print-sheet space-y-5 rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          {/* Clinic / Header */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
                  <FileCheck2 className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-xs font-semibold tracking-wider text-sky-700 uppercase">
                    HealBytes Medical Prescription
                  </p>
                  <h3 className="text-lg font-bold text-slate-900">
                    {prescription.prescriptionCode}
                  </h3>
                </div>
              </div>
              {prescription.supersedesPrescriptionId && (
                <p className="text-xs text-slate-500">
                  Correction draft superseding{" "}
                  <span className="font-medium text-slate-700">
                    {prescription.supersedesPrescriptionId}
                  </span>
                </p>
              )}
            </div>

            <div className="flex flex-col items-start gap-1.5 sm:items-end">
              <PrescriptionStatusBadge status={prescription.status} />
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" />
                  Prescribed: {formatDateOnly(prescription.prescribedAt)}
                </span>
                {prescription.issuedAt && (
                  <span>Issued: {formatDateOnly(prescription.issuedAt)}</span>
                )}
                {prescription.expiresAt && (
                  <span>Valid until: {formatDateOnly(prescription.expiresAt)}</span>
                )}
              </div>
            </div>
          </div>

          {/* Patient & Doctor Details */}
          <div className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50/50 p-4 sm:grid-cols-2">
            <div className="space-y-1">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 uppercase">
                <User className="h-3.5 w-3.5 text-sky-600" />
                Patient Information
              </p>
              <p className="text-sm font-semibold text-slate-900">
                {prescription.patientName}
              </p>
              <p className="text-xs text-slate-600">
                {prescription.patientCode
                  ? `Patient ID: ${prescription.patientCode}`
                  : `Ref: ${prescription.patientId}`}
                {prescription.patientAge !== undefined
                  ? ` • ${prescription.patientAge} yrs`
                  : ""}
                {prescription.patientGender
                  ? ` • ${prescription.patientGender}`
                  : ""}
              </p>
            </div>

            <div className="space-y-1">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 uppercase">
                <Stethoscope className="h-3.5 w-3.5 text-teal-600" />
                Prescribing Clinician
              </p>
              <p className="text-sm font-semibold text-slate-900">
                {prescription.doctorName}
              </p>
              <p className="text-xs text-slate-600">
                {prescription.doctorSpecialization || "Attending Physician"}
                {prescription.doctorLicenseNumber
                  ? ` • Reg. ${prescription.doctorLicenseNumber}`
                  : ""}
              </p>
            </div>
          </div>

          {prescription.status === "cancelled" && (
            <Alert variant="warning" title="Prescription Cancelled">
              Cancelled on{" "}
              {prescription.cancelledAt
                ? formatDateTime(prescription.cancelledAt)
                : "record"}
              .{" "}
              {prescription.cancellationReason
                ? `Reason: ${prescription.cancellationReason}`
                : "No cancellation reason was specified."}
            </Alert>
          )}

          {/* Diagnosis & Clinical Notes */}
          <div className="space-y-3">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase">
                Diagnosis
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-900">
                {prescription.diagnosis}
              </p>
            </div>

            {prescription.clinicalNotes && (
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase">
                  Clinical Notes
                </p>
                <p className="mt-1 text-sm leading-relaxed text-slate-700">
                  {prescription.clinicalNotes}
                </p>
              </div>
            )}

            {prescription.investigationRefs.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase">
                  Referenced Investigations
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {prescription.investigationRefs.map((ref) => (
                    <Badge key={ref} variant="neutral">
                      {ref}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Medications */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-500 uppercase">
                Prescribed Medications ({prescription.medicines.length})
              </p>
            </div>

            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full border-collapse text-left text-xs sm:text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
                  <tr>
                    <th className="px-3.5 py-2.5">Medicine</th>
                    <th className="px-3.5 py-2.5">Dosage & Route</th>
                    <th className="px-3.5 py-2.5">Frequency & Timing</th>
                    <th className="px-3.5 py-2.5">Duration & Qty</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {prescription.medicines.map((med, idx) => (
                    <tr key={med.id} className="align-top">
                      <td className="px-3.5 py-3">
                        <p className="font-semibold text-slate-900">
                          {idx + 1}. {med.medicineName}
                        </p>
                        <p className="text-xs text-slate-500">{med.strength}</p>
                        {med.instructions && (
                          <p className="mt-1 text-xs text-slate-600">
                            Note: {med.instructions}
                          </p>
                        )}
                      </td>
                      <td className="px-3.5 py-3">
                        <p className="font-medium text-slate-900">
                          {med.dosage}
                        </p>
                        <p className="text-xs text-slate-500">
                          {getMedicineRouteLabel(med.route)}
                        </p>
                      </td>
                      <td className="px-3.5 py-3">
                        <p className="font-medium text-slate-900">
                          {med.frequency}
                        </p>
                        <p className="text-xs text-slate-500">
                          {getFoodTimingLabel(med.foodTiming)}
                        </p>
                      </td>
                      <td className="px-3.5 py-3">
                        <p className="font-medium text-slate-900">
                          {med.duration}
                        </p>
                        <p className="text-xs text-slate-500">
                          Qty: {med.quantity}
                        </p>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* General Instructions */}
          {prescription.generalInstructions && (
            <div className="rounded-lg border border-teal-200 bg-teal-50/50 p-3.5">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-teal-900 uppercase">
                <CheckCircle2 className="h-3.5 w-3.5 text-teal-600" />
                General Instructions
              </p>
              <p className="mt-1 text-sm text-teal-900">
                {prescription.generalInstructions}
              </p>
            </div>
          )}

          {/* Print signature line */}
          <div className="hidden border-t border-slate-200 pt-4 text-xs text-slate-500 print:flex print:items-center print:justify-between">
            <span>Generated by HealBytes Doctor Workspace</span>
            <span>
              Authorized Signature: {prescription.doctorName}
              {prescription.doctorLicenseNumber
                ? ` (${prescription.doctorLicenseNumber})`
                : ""}
            </span>
          </div>
        </div>

        {/* Audit Trail (screen-only) */}
        {prescription.auditLog.length > 0 && (
          <section className="hb-print-hidden space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
            <h4 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-700 uppercase">
              <History className="h-3.5 w-3.5 text-slate-500" />
              Clinical Audit Log
            </h4>
            <ul className="space-y-2">
              {prescription.auditLog.map((entry) => (
                <li
                  key={entry.id}
                  className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-semibold text-slate-900">
                      {AUDIT_ACTION_LABELS[entry.action]}
                    </span>
                    <span className="text-slate-500">
                      {" "}
                      by {entry.actorName}
                    </span>
                    {entry.note && (
                      <p className="mt-0.5 text-slate-600">{entry.note}</p>
                    )}
                  </div>
                  <span className="text-slate-400">
                    {formatDateTime(entry.timestamp)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </Modal>
  );
}
