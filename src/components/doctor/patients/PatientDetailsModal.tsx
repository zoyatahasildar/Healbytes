"use client";

import * as React from "react";
import {
  Calendar,
  FileText,
  Loader2,
  Mail,
  Phone,
  RefreshCw,
  ShieldCheck,
  Stethoscope,
  User,
} from "lucide-react";
import { useAuth } from "@/hooks";
import { cn } from "@/lib/cn";
import { formatDateOnly, formatDateTime } from "@/lib/formatters";
import { doctorPatientsService, doctorPrescriptionsService } from "@/services";
import type {
  DoctorPatientRecord,
  DoctorPrescription,
  PatientStatus,
} from "@/types";
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Modal,
  type BadgeVariant,
} from "@/components/ui";
import {
  AppointmentModeBadge,
  AppointmentStatusBadge,
} from "../appointments/AppointmentStatusBadge";
import { MedicalRecordsSection } from "./MedicalRecordsSection";

type DetailTab = "overview" | "records" | "consultations" | "prescriptions";

export interface PatientDetailsModalProps {
  patientId: string | null;
  onClose: () => void;
}

const PATIENT_STATUS_META: Record<
  PatientStatus,
  { label: string; variant: BadgeVariant }
> = {
  active: { label: "Active Care", variant: "teal" },
  follow_up: { label: "Follow-up", variant: "primary" },
  inactive: { label: "Inactive", variant: "neutral" },
};

export function PatientDetailsModal({
  patientId,
  onClose,
}: PatientDetailsModalProps) {
  const { token } = useAuth();

  const [patient, setPatient] = React.useState<DoctorPatientRecord | null>(null);
  const [patientPrescriptions, setPatientPrescriptions] = React.useState<
    DoctorPrescription[] | null
  >(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [activeTab, setActiveTab] = React.useState<DetailTab>("overview");

  const loadPatient = React.useCallback(async () => {
    if (!patientId) return;
    setIsLoading(true);
    setError(null);

    try {
      const [patientRes, rxRes] = await Promise.all([
        doctorPatientsService.getPatientById(patientId, token ?? undefined),
        doctorPrescriptionsService
          .listPatientPrescriptions(patientId, token ?? undefined)
          .catch(() => null),
      ]);
      setPatient(patientRes.data);
      setPatientPrescriptions(
        rxRes ? rxRes.data.filter((rx) => rx.status !== "draft") : null
      );
    } catch (err) {
      setPatient(null);
      setPatientPrescriptions(null);
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load authorized patient details."
      );
    } finally {
      setIsLoading(false);
    }
  }, [patientId, token]);

  React.useEffect(() => {
    if (!patientId) return;
    let active = true;

    async function hydrate() {
      try {
        const [patientRes, rxRes] = await Promise.all([
          doctorPatientsService.getPatientById(
            patientId as string,
            token ?? undefined
          ),
          doctorPrescriptionsService
            .listPatientPrescriptions(patientId as string, token ?? undefined)
            .catch(() => null),
        ]);
        if (!active) return;
        setPatient(patientRes.data);
        setPatientPrescriptions(
          rxRes ? rxRes.data.filter((rx) => rx.status !== "draft") : null
        );
        setError(null);
      } catch (err) {
        if (!active) return;
        setPatient(null);
        setPatientPrescriptions(null);
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load authorized patient details."
        );
      } finally {
        if (active) setIsLoading(false);
      }
    }

    hydrate();

    return () => {
      active = false;
    };
  }, [patientId, token]);

  if (!patientId) return null;

  const statusMeta = patient?.status
    ? PATIENT_STATUS_META[patient.status]
    : null;

  const tabs: { key: DetailTab; label: string }[] = [
    { key: "overview", label: "Overview & Appointments" },
    {
      key: "records",
      label: `Medical Records (${patient?.medicalRecords.length ?? 0})`,
    },
    { key: "consultations", label: "Consultations & Notes" },
    {
      key: "prescriptions",
      label: `Prescriptions (${
        patientPrescriptions !== null
          ? patientPrescriptions.length
          : patient?.prescriptions.length ?? 0
      })`,
    },
  ];

  return (
    <Modal
      isOpen={Boolean(patientId)}
      onClose={onClose}
      title="Patient Details & Medical Records"
      description="Scoped to authorized records for the signed-in doctor."
      size="xl"
      footer={
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          Close
        </Button>
      }
    >
      {isLoading ? (
        <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
          <Loader2
            className="h-6 w-6 animate-spin text-sky-600"
            aria-hidden="true"
          />
          <p className="text-sm font-medium text-slate-700">
            Verifying authorization and loading patient records...
          </p>
        </div>
      ) : error || !patient ? (
        <Alert variant="error" title="Access or load error">
          <div className="space-y-3">
            <p>{error || "Patient record unavailable."}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={loadPatient}
            >
              Retry
            </Button>
          </div>
        </Alert>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3.5">
              <Avatar name={patient.fullName} size="lg" />
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-semibold text-slate-900">
                    {patient.fullName}
                  </h3>
                  <Badge variant="neutral">
                    {patient.patientCode || patient.id}
                  </Badge>
                  {statusMeta && (
                    <Badge variant={statusMeta.variant} dot>
                      {statusMeta.label}
                    </Badge>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1">
                    <User className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    {[
                      patient.age !== undefined ? `${patient.age} yrs` : null,
                      patient.dateOfBirth
                        ? `DOB: ${formatDateOnly(patient.dateOfBirth)}`
                        : null,
                      patient.gender ?? null,
                    ]
                      .filter(Boolean)
                      .join(" • ") || "Demographics not provided"}
                  </span>

                  {patient.contact?.isContactAuthorized ? (
                    <>
                      {patient.contact.phoneNumber && (
                        <span className="inline-flex items-center gap-1">
                          <Phone
                            className="h-3.5 w-3.5 text-slate-400"
                            aria-hidden="true"
                          />
                          {patient.contact.phoneNumber}
                        </span>
                      )}
                      {patient.contact.email && (
                        <span className="inline-flex items-center gap-1">
                          <Mail
                            className="h-3.5 w-3.5 text-slate-400"
                            aria-hidden="true"
                          />
                          {patient.contact.email}
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="text-slate-400">
                      Contact restricted / not shared
                    </span>
                  )}
                </div>
              </div>
            </div>

            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Authorized Access
            </span>
          </div>

          <div
            role="tablist"
            aria-label="Patient record sections"
            className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-3"
          >
            {tabs.map((tab) => {
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.key)}
                  className={cn(
                    "rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors",
                    active
                      ? "border-sky-600 bg-sky-600 text-white"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {activeTab === "overview" && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 p-3.5">
                  <p className="text-xs font-medium text-slate-500 uppercase">
                    Primary Condition
                  </p>
                  <p className="mt-1 text-sm font-medium text-slate-900">
                    {patient.primaryCondition || "Not specified"}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 p-3.5">
                  <p className="text-xs font-medium text-slate-500 uppercase">
                    Last Appointment
                  </p>
                  <p className="mt-1 text-sm font-medium text-slate-900">
                    {patient.lastVisitAt
                      ? formatDateTime(patient.lastVisitAt)
                      : "No prior visits"}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 p-3.5">
                  <p className="text-xs font-medium text-slate-500 uppercase">
                    Next Appointment
                  </p>
                  <p className="mt-1 text-sm font-medium text-slate-900">
                    {patient.nextAppointmentAt
                      ? formatDateTime(patient.nextAppointmentAt)
                      : "None scheduled"}
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                <h4 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  Appointment History
                </h4>
                {patient.appointmentHistory.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center text-xs text-slate-500">
                    No appointment history available for this patient.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {patient.appointmentHistory.map((appt) => (
                      <div
                        key={appt.id}
                        className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="space-y-0.5">
                          <p className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-900">
                            <Calendar
                              className="h-3.5 w-3.5 text-sky-600"
                              aria-hidden="true"
                            />
                            {formatDateTime(appt.scheduledAt)} (
                            {appt.durationMinutes} min)
                          </p>
                          <p className="text-xs text-slate-600">
                            {appt.reason || "Consultation"}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <AppointmentModeBadge mode={appt.mode} />
                          <AppointmentStatusBadge status={appt.status} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === "records" && (
            <MedicalRecordsSection records={patient.medicalRecords} />
          )}

          {activeTab === "consultations" && (
            <div className="space-y-5">
              <div className="space-y-2.5">
                <h4 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  Previous Consultations
                </h4>
                {patient.consultations.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center text-xs text-slate-500">
                    No consultation records available yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {patient.consultations.map((con) => (
                      <div
                        key={con.id}
                        className="space-y-1.5 rounded-xl border border-slate-200 bg-white p-3.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-900">
                            <Stethoscope
                              className="h-3.5 w-3.5 text-teal-600"
                              aria-hidden="true"
                            />
                            {con.chiefComplaint}
                          </span>
                          <div className="flex items-center gap-2">
                            <AppointmentModeBadge mode={con.mode} />
                            <span className="text-xs text-slate-500">
                              {formatDateOnly(con.date)}
                            </span>
                          </div>
                        </div>
                        {con.assessment && (
                          <p className="text-xs text-slate-600">
                            {con.assessment}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2.5">
                <h4 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  Clinical Notes
                </h4>
                {patient.clinicalNotes.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center text-xs text-slate-500">
                    No clinical notes recorded for this patient.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {patient.clinicalNotes.map((note) => (
                      <div
                        key={note.id}
                        className="rounded-xl border border-slate-200 bg-white p-3.5"
                      >
                        <p className="text-xs text-slate-500">
                          {note.authorName} • {formatDateTime(note.recordedAt)}
                        </p>
                        <p className="mt-1 text-sm text-slate-700">
                          {note.summary}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === "prescriptions" && (
            <div className="space-y-2.5">
              <h4 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                Issued &amp; Historical Prescriptions
              </h4>
              {patientPrescriptions !== null ? (
                patientPrescriptions.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-8 text-center">
                    <FileText
                      className="mx-auto h-5 w-5 text-slate-400"
                      aria-hidden="true"
                    />
                    <p className="mt-2 text-sm font-medium text-slate-800">
                      No issued prescriptions on file
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Prescriptions issued to this patient via the Prescriptions
                      module appear here automatically.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {patientPrescriptions.map((rx) => (
                      <div
                        key={rx.id}
                        className="space-y-2 rounded-xl border border-slate-200 bg-white p-3.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-slate-900">
                              {rx.diagnosis}
                            </p>
                            <p className="font-mono text-xs text-slate-500">
                              {rx.prescriptionCode} •{" "}
                              {formatDateOnly(rx.issuedAt || rx.prescribedAt)}
                            </p>
                          </div>
                          <Badge
                            variant={
                              rx.status === "issued"
                                ? "teal"
                                : rx.status === "cancelled"
                                  ? "danger"
                                  : "warning"
                            }
                            dot
                          >
                            {rx.status.charAt(0).toUpperCase() +
                              rx.status.slice(1)}
                          </Badge>
                        </div>

                        <ul className="space-y-1 border-t border-slate-100 pt-2 text-xs text-slate-700">
                          {rx.medicines.map((med) => (
                            <li key={med.id}>
                              <span className="font-medium text-slate-900">
                                {med.medicineName} {med.strength}
                              </span>{" "}
                              — {med.dosage}, {med.frequency} for {med.duration}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )
              ) : patient.prescriptions.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-8 text-center">
                  <FileText
                    className="mx-auto h-5 w-5 text-slate-400"
                    aria-hidden="true"
                  />
                  <p className="mt-2 text-sm font-medium text-slate-800">
                    No prescriptions on file
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Prescriptions issued for this patient will appear here.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {patient.prescriptions.map((rx) => (
                    <div
                      key={rx.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5"
                    >
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {rx.medicationName}
                        </p>
                        <p className="text-xs text-slate-600">
                          {rx.dosage} • Prescribed{" "}
                          {formatDateOnly(rx.prescribedAt)}
                        </p>
                      </div>
                      <Badge
                        variant={rx.status === "active" ? "teal" : "neutral"}
                      >
                        {rx.status === "active" ? "Active" : "Completed"}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
