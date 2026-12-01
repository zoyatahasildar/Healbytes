"use client";

import * as React from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  FilePlus2,
  Plus,
  Save,
  Send,
  Trash2,
  UserCheck,
} from "lucide-react";
import {
  FOOD_TIMING_OPTIONS,
  MEDICINE_ROUTE_OPTIONS,
  getFoodTimingLabel,
  getMedicineRouteLabel,
  validateSavePrescriptionPayload,
  type PrescriptionValidationResult,
} from "@/lib/doctor-prescriptions.validators";
import { doctorPrescriptionsService } from "@/services";
import type {
  DoctorPatientRecord,
  DoctorPrescription,
  FoodTimingInstruction,
  MedicineAdministrationRoute,
  PrescriptionMedicineItem,
  SavePrescriptionPayload,
  SelectOption,
} from "@/types";
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  Input,
  Modal,
  Select,
  Textarea,
} from "@/components/ui";

export interface PrescriptionFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialPrescription?: DoctorPrescription | null;
  defaultPatientId?: string | null;
  patients: DoctorPatientRecord[];
  isLoadingPatients?: boolean;
  patientsError?: string | null;
  onRetryPatients?: () => void;
  onSaved: (
    prescription: DoctorPrescription,
    action: "draft" | "issued"
  ) => void;
  token?: string | null;
}

function createEmptyMedicineItem(indexSeed?: number): PrescriptionMedicineItem {
  const randomPart = Math.random().toString(36).slice(2, 7);
  return {
    id: `med_row_${Date.now()}_${indexSeed ?? 0}_${randomPart}`,
    medicineName: "",
    strength: "",
    dosage: "",
    route: "oral",
    frequency: "",
    duration: "",
    quantity: "",
    foodTiming: "after_food",
    instructions: "",
  };
}

function buildInitialMedicines(
  initialPrescription?: DoctorPrescription | null
): PrescriptionMedicineItem[] {
  if (initialPrescription && initialPrescription.medicines.length > 0) {
    return initialPrescription.medicines.map((item) => ({
      ...item,
      instructions: item.instructions ?? "",
    }));
  }
  return [createEmptyMedicineItem(1)];
}

export function PrescriptionFormModal({
  isOpen,
  onClose,
  initialPrescription,
  defaultPatientId,
  patients,
  isLoadingPatients = false,
  patientsError = null,
  onRetryPatients,
  onSaved,
  token,
}: PrescriptionFormModalProps) {
  const authToken = token ?? undefined;
  const isEditingDraft = Boolean(initialPrescription);

  const [step, setStep] = React.useState<"edit" | "review">("edit");
  const [patientId, setPatientId] = React.useState<string>(
    () => initialPrescription?.patientId ?? defaultPatientId ?? ""
  );
  const [diagnosis, setDiagnosis] = React.useState<string>(
    () => initialPrescription?.diagnosis ?? ""
  );
  const [clinicalNotes, setClinicalNotes] = React.useState<string>(
    () => initialPrescription?.clinicalNotes ?? ""
  );
  const [investigationRefs, setInvestigationRefs] = React.useState<string[]>(
    () => initialPrescription?.investigationRefs ?? []
  );
  const [generalInstructions, setGeneralInstructions] = React.useState<string>(
    () => initialPrescription?.generalInstructions ?? ""
  );
  const [medicines, setMedicines] = React.useState<PrescriptionMedicineItem[]>(
    () => buildInitialMedicines(initialPrescription)
  );

  const [validation, setValidation] =
    React.useState<PrescriptionValidationResult | null>(null);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [submittingAction, setSubmittingAction] = React.useState<
    "draft" | "issued" | null
  >(null);

  const selectedPatient = React.useMemo(
    () => patients.find((patient) => patient.id === patientId) ?? null,
    [patients, patientId]
  );

  const patientOptions: SelectOption<string>[] = React.useMemo(
    () =>
      patients.map((patient) => ({
        value: patient.id,
        label: patient.patientCode
          ? `${patient.fullName} (${patient.patientCode})`
          : patient.fullName,
      })),
    [patients]
  );

  const patientRecordLabels = React.useMemo(() => {
    if (!selectedPatient) return [];
    return selectedPatient.medicalRecords.map((record) => ({
      id: record.id,
      value: `${record.title} [${record.id}]`,
      title: record.title,
      category: record.category.replace(/_/g, " "),
    }));
  }, [selectedPatient]);

  const handleSelectPatient = (nextPatientId: string) => {
    setPatientId(nextPatientId);
    setInvestigationRefs([]);
    setSubmitError(null);
    if (validation?.patientIdError) {
      setValidation((prev) =>
        prev ? { ...prev, patientIdError: undefined } : prev
      );
    }
  };

  const handleToggleInvestigation = (refValue: string, checked: boolean) => {
    setInvestigationRefs((prev) => {
      if (checked) {
        return prev.includes(refValue) ? prev : [...prev, refValue];
      }
      return prev.filter((item) => item !== refValue);
    });
  };

  const handleAddMedicine = () => {
    setMedicines((prev) => [...prev, createEmptyMedicineItem(prev.length + 1)]);
    setValidation((prev) =>
      prev ? { ...prev, medicinesListError: undefined } : prev
    );
  };

  const handleRemoveMedicine = (medicineId: string) => {
    setMedicines((prev) => prev.filter((item) => item.id !== medicineId));
  };

  const handleUpdateMedicine = <K extends keyof PrescriptionMedicineItem>(
    medicineId: string,
    field: K,
    value: PrescriptionMedicineItem[K]
  ) => {
    setMedicines((prev) =>
      prev.map((item) =>
        item.id === medicineId ? { ...item, [field]: value } : item
      )
    );

    if (validation?.medicineErrors[medicineId]) {
      setValidation((prev) => {
        if (!prev) return prev;
        const currentItemErrs = prev.medicineErrors[medicineId];
        if (!currentItemErrs) return prev;
        const nextItemErrs = { ...currentItemErrs };
        if (field in nextItemErrs) {
          delete nextItemErrs[field as keyof typeof nextItemErrs];
        }
        return {
          ...prev,
          medicineErrors: {
            ...prev.medicineErrors,
            [medicineId]: nextItemErrs,
          },
        };
      });
    }
  };

  const buildPayload = (): SavePrescriptionPayload => ({
    patientId: patientId.trim(),
    diagnosis: diagnosis.trim(),
    clinicalNotes: clinicalNotes.trim() || undefined,
    investigationRefs,
    generalInstructions: generalInstructions.trim() || undefined,
    medicines: medicines.map((item) => ({
      ...item,
      medicineName: item.medicineName.trim(),
      strength: item.strength.trim(),
      dosage: item.dosage.trim(),
      frequency: item.frequency.trim(),
      duration: item.duration.trim(),
      quantity: item.quantity.trim(),
      instructions: item.instructions?.trim() || undefined,
    })),
  });

  const runValidation = (): SavePrescriptionPayload | null => {
    const payload = buildPayload();
    const result = validateSavePrescriptionPayload(payload);
    setValidation(result);
    if (!result.isValid) {
      setSubmitError(
        "Please complete all required patient, diagnosis, and medicine fields before proceeding."
      );
      return null;
    }
    setSubmitError(null);
    return payload;
  };

  const handleSaveDraft = async () => {
    const payload = runValidation();
    if (!payload) return;

    setSubmittingAction("draft");
    try {
      const response =
        isEditingDraft && initialPrescription
          ? await doctorPrescriptionsService.updateDraft(
              initialPrescription.id,
              payload,
              authToken
            )
          : await doctorPrescriptionsService.createDraft(payload, authToken);

      if (!response.success || !response.data) {
        setSubmitError(
          response.message || "Unable to save prescription draft."
        );
        return;
      }

      onSaved(response.data, "draft");
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : "Unable to save prescription draft."
      );
    } finally {
      setSubmittingAction(null);
    }
  };

  const handleProceedToReview = () => {
    const payload = runValidation();
    if (!payload) return;
    setStep("review");
  };

  const handleConfirmAndIssue = async () => {
    const payload = runValidation();
    if (!payload) {
      setStep("edit");
      return;
    }

    setSubmittingAction("issued");
    setSubmitError(null);
    try {
      if (isEditingDraft && initialPrescription) {
        const updateResponse = await doctorPrescriptionsService.updateDraft(
          initialPrescription.id,
          payload,
          authToken
        );
        if (!updateResponse.success || !updateResponse.data) {
          setSubmitError(
            updateResponse.message || "Unable to update draft before issuing."
          );
          return;
        }
        const issueResponse = await doctorPrescriptionsService.issuePrescription(
          initialPrescription.id,
          authToken
        );
        if (!issueResponse.success || !issueResponse.data) {
          setSubmitError(
            issueResponse.message || "Unable to issue prescription."
          );
          return;
        }
        onSaved(issueResponse.data, "issued");
        return;
      }

      const response =
        await doctorPrescriptionsService.createAndIssuePrescription(
          payload,
          authToken
        );
      if (!response.success || !response.data) {
        setSubmitError(response.message || "Unable to issue prescription.");
        return;
      }
      onSaved(response.data, "issued");
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Unable to issue prescription."
      );
    } finally {
      setSubmittingAction(null);
    }
  };

  const modalTitle =
    step === "review"
      ? "Review & Issue Prescription"
      : isEditingDraft
        ? `Edit Draft (${initialPrescription?.prescriptionCode ?? ""})`
        : "New Prescription";

  const modalDescription =
    step === "review"
      ? "Verify patient details, diagnosis, and medication schedule before finalizing."
      : "Select an authorized patient, document clinical diagnosis, and prescribe one or more medicines.";

  const footer =
    step === "review" ? (
      <div className="flex w-full flex-wrap items-center justify-between gap-2">
        <Button
          variant="outline"
          onClick={() => setStep("edit")}
          disabled={Boolean(submittingAction)}
          leftIcon={<ArrowLeft className="h-4 w-4" />}
        >
          Back to Edit
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="ghost"
            onClick={onClose}
            disabled={Boolean(submittingAction)}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => void handleConfirmAndIssue()}
            isLoading={submittingAction === "issued"}
            disabled={Boolean(submittingAction)}
            leftIcon={<Send className="h-4 w-4" />}
          >
            Confirm & Issue Prescription
          </Button>
        </div>
      </div>
    ) : (
      <div className="flex w-full flex-wrap items-center justify-between gap-2">
        <Button
          variant="ghost"
          onClick={onClose}
          disabled={Boolean(submittingAction)}
        >
          Cancel
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            onClick={() => void handleSaveDraft()}
            isLoading={submittingAction === "draft"}
            disabled={Boolean(submittingAction) || patients.length === 0}
            leftIcon={<Save className="h-4 w-4" />}
          >
            {isEditingDraft ? "Update Draft" : "Save as Draft"}
          </Button>
          <Button
            variant="primary"
            onClick={handleProceedToReview}
            disabled={Boolean(submittingAction) || patients.length === 0}
            leftIcon={<ClipboardCheck className="h-4 w-4" />}
          >
            Review & Issue
          </Button>
        </div>
      </div>
    );

  return (
    <Modal
      isOpen={isOpen}
      onClose={submittingAction ? () => undefined : onClose}
      title={modalTitle}
      description={modalDescription}
      size="xl"
      closeOnBackdropClick={!submittingAction}
      footer={footer}
    >
      <div className="space-y-5">
        {submitError && (
          <Alert variant="error" title="Action required">
            {submitError}
          </Alert>
        )}

        {patientsError && (
          <Alert variant="error" title="Unable to load authorized patients">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>{patientsError}</span>
              {onRetryPatients && (
                <Button variant="outline" size="sm" onClick={onRetryPatients}>
                  Retry
                </Button>
              )}
            </div>
          </Alert>
        )}

        {step === "edit" ? (
          <>
            {/* Patient Selection */}
            <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900">
                  1. Patient Selection
                </h3>
                {initialPrescription?.supersedesPrescriptionId && (
                  <Badge variant="info">Correction Draft</Badge>
                )}
              </div>

              <Select
                label="Authorized Patient"
                required
                value={patientId}
                onChange={(event) => handleSelectPatient(event.target.value)}
                options={patientOptions}
                placeholder={
                  isLoadingPatients
                    ? "Loading authorized patients..."
                    : patients.length === 0
                      ? "No authorized patients available"
                      : "Select an authorized patient"
                }
                disabled={isLoadingPatients || patients.length === 0}
                error={validation?.patientIdError}
              />

              {selectedPatient ? (
                <div className="flex flex-wrap items-center gap-3 rounded-lg border border-sky-200 bg-white px-3.5 py-2.5 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                    <UserCheck className="h-3.5 w-3.5 text-sky-600" />
                    {selectedPatient.fullName}
                  </span>
                  {selectedPatient.patientCode && (
                    <Badge variant="neutral">
                      ID: {selectedPatient.patientCode}
                    </Badge>
                  )}
                  {selectedPatient.age !== undefined && (
                    <span>Age: {selectedPatient.age} yrs</span>
                  )}
                  {selectedPatient.gender && (
                    <span>Gender: {selectedPatient.gender}</span>
                  )}
                  <span>
                    Records on file: {selectedPatient.medicalRecords.length}
                  </span>
                </div>
              ) : (
                !isLoadingPatients &&
                patients.length === 0 && (
                  <Alert variant="warning" title="No authorized patients">
                    Only doctors with assigned or previously consulted patients
                    can create prescriptions.
                  </Alert>
                )
              )}
            </section>

            {/* Diagnosis & Clinical Notes */}
            <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4">
              <h3 className="text-sm font-semibold text-slate-900">
                2. Diagnosis & Clinical Context
              </h3>

              <Input
                label="Primary Diagnosis"
                required
                value={diagnosis}
                onChange={(event) => {
                  setDiagnosis(event.target.value);
                  if (validation?.diagnosisError) {
                    setValidation((prev) =>
                      prev ? { ...prev, diagnosisError: undefined } : prev
                    );
                  }
                }}
                placeholder="e.g. Acute bacterial sinusitis / Essential hypertension review"
                error={validation?.diagnosisError}
              />

              <Textarea
                label="Clinical Notes"
                rows={3}
                value={clinicalNotes}
                onChange={(event) => setClinicalNotes(event.target.value)}
                placeholder="Document relevant examination findings, symptom course, or follow-up rationale"
                error={validation?.clinicalNotesError}
              />

              {patientRecordLabels.length > 0 && (
                <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
                  <p className="text-xs font-semibold text-slate-700">
                    Link Patient Investigation References (Optional)
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {patientRecordLabels.map((rec) => (
                      <Checkbox
                        key={rec.id}
                        label={rec.title}
                        description={rec.category}
                        checked={investigationRefs.includes(rec.value)}
                        onChange={(event) =>
                          handleToggleInvestigation(
                            rec.value,
                            event.target.checked
                          )
                        }
                      />
                    ))}
                  </div>
                </div>
              )}

              <Textarea
                label="General Instructions"
                rows={2}
                value={generalInstructions}
                onChange={(event) => setGeneralInstructions(event.target.value)}
                placeholder="Hydration, follow-up interval, or warning symptoms requiring earlier review"
                error={validation?.generalInstructionsError}
              />
            </section>

            {/* Medicines List */}
            <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">
                    3. Prescribed Medicines
                  </h3>
                  <Badge variant="primary">{medicines.length}</Badge>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleAddMedicine}
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                >
                  Add Medicine
                </Button>
              </div>

              {validation?.medicinesListError && (
                <Alert variant="error">{validation.medicinesListError}</Alert>
              )}

              <div className="space-y-4">
                {medicines.map((item, idx) => {
                  const rowErrors = validation?.medicineErrors[item.id];
                  return (
                    <div
                      key={item.id}
                      data-testid={`medicine-row-${idx}`}
                      className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-700 uppercase">
                          <FilePlus2 className="h-3.5 w-3.5 text-sky-600" />
                          Medicine #{idx + 1}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleRemoveMedicine(item.id)}
                          aria-label={`Remove medicine ${idx + 1}`}
                          leftIcon={
                            <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                          }
                          className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                        >
                          Remove
                        </Button>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <Input
                          label="Medicine Name"
                          required
                          value={item.medicineName}
                          onChange={(event) =>
                            handleUpdateMedicine(
                              item.id,
                              "medicineName",
                              event.target.value
                            )
                          }
                          placeholder="e.g. Amoxicillin"
                          error={rowErrors?.medicineName}
                        />
                        <Input
                          label="Strength"
                          required
                          value={item.strength}
                          onChange={(event) =>
                            handleUpdateMedicine(
                              item.id,
                              "strength",
                              event.target.value
                            )
                          }
                          placeholder="e.g. 500 mg"
                          error={rowErrors?.strength}
                        />
                        <Input
                          label="Dosage"
                          required
                          value={item.dosage}
                          onChange={(event) =>
                            handleUpdateMedicine(
                              item.id,
                              "dosage",
                              event.target.value
                            )
                          }
                          placeholder="e.g. 1 capsule"
                          error={rowErrors?.dosage}
                        />
                        <Select
                          label="Route"
                          required
                          value={item.route}
                          onChange={(event) =>
                            handleUpdateMedicine(
                              item.id,
                              "route",
                              event.target.value as MedicineAdministrationRoute
                            )
                          }
                          options={MEDICINE_ROUTE_OPTIONS}
                        />
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <Input
                          label="Frequency"
                          required
                          value={item.frequency}
                          onChange={(event) =>
                            handleUpdateMedicine(
                              item.id,
                              "frequency",
                              event.target.value
                            )
                          }
                          placeholder="e.g. Twice daily"
                          error={rowErrors?.frequency}
                        />
                        <Input
                          label="Duration"
                          required
                          value={item.duration}
                          onChange={(event) =>
                            handleUpdateMedicine(
                              item.id,
                              "duration",
                              event.target.value
                            )
                          }
                          placeholder="e.g. 7 days"
                          error={rowErrors?.duration}
                        />
                        <Input
                          label="Quantity"
                          required
                          value={item.quantity}
                          onChange={(event) =>
                            handleUpdateMedicine(
                              item.id,
                              "quantity",
                              event.target.value
                            )
                          }
                          placeholder="e.g. 14 capsules"
                          error={rowErrors?.quantity}
                        />
                        <Select
                          label="Food Timing"
                          required
                          value={item.foodTiming}
                          onChange={(event) =>
                            handleUpdateMedicine(
                              item.id,
                              "foodTiming",
                              event.target.value as FoodTimingInstruction
                            )
                          }
                          options={FOOD_TIMING_OPTIONS}
                        />
                      </div>

                      <Input
                        label="Medicine-Specific Instructions (Optional)"
                        value={item.instructions ?? ""}
                        onChange={(event) =>
                          handleUpdateMedicine(
                            item.id,
                            "instructions",
                            event.target.value
                          )
                        }
                        placeholder="e.g. Take with a full glass of water; complete full course"
                      />
                    </div>
                  );
                })}
              </div>
            </section>
          </>
        ) : (
          /* Review Before Issue Step */
          <div className="space-y-4">
            <Alert variant="info" title="Review before issuing prescription">
              Once issued, this prescription is locked from direct edits to
              preserve clinical audit integrity. Later adjustments must be made
              via cancellation or a linked correction draft.
            </Alert>

            <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/40 p-5">
              <div className="grid gap-4 border-b border-slate-200 pb-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase">
                    Patient
                  </p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    {selectedPatient?.fullName ??
                      initialPrescription?.patientName ??
                      patientId}
                  </p>
                  <p className="text-xs text-slate-500">
                    {selectedPatient?.patientCode ??
                      initialPrescription?.patientCode ??
                      patientId}
                    {selectedPatient?.age !== undefined
                      ? ` • ${selectedPatient.age} yrs`
                      : ""}
                    {selectedPatient?.gender
                      ? ` • ${selectedPatient.gender}`
                      : ""}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase">
                    Primary Diagnosis
                  </p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    {diagnosis}
                  </p>
                </div>
              </div>

              {clinicalNotes.trim() && (
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase">
                    Clinical Notes
                  </p>
                  <p className="mt-1 text-sm text-slate-700">
                    {clinicalNotes}
                  </p>
                </div>
              )}

              {investigationRefs.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase">
                    Investigation References
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {investigationRefs.map((ref) => (
                      <Badge key={ref} variant="neutral">
                        {ref}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-500 uppercase">
                  Medicines ({medicines.length})
                </p>
                <div className="space-y-2">
                  {medicines.map((med, idx) => (
                    <div
                      key={med.id}
                      className="rounded-lg border border-slate-200 bg-white p-3 text-sm"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">
                          {idx + 1}. {med.medicineName} ({med.strength})
                        </span>
                        <span className="text-xs font-medium text-sky-700">
                          {getMedicineRouteLabel(med.route)} •{" "}
                          {getFoodTimingLabel(med.foodTiming)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        Dosage: {med.dosage} | Frequency: {med.frequency} |
                        Duration: {med.duration} | Quantity: {med.quantity}
                      </p>
                      {med.instructions?.trim() && (
                        <p className="mt-1 text-xs text-slate-500">
                          Instructions: {med.instructions}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {generalInstructions.trim() && (
                <div className="rounded-lg border border-teal-200 bg-teal-50/60 p-3">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-teal-900">
                    <CheckCircle2 className="h-3.5 w-3.5 text-teal-600" />
                    General Patient Instructions
                  </p>
                  <p className="mt-1 text-xs text-teal-800">
                    {generalInstructions}
                  </p>
                </div>
              )}

              {!selectedPatient && (
                <div className="flex items-center gap-2 text-xs text-amber-700">
                  <AlertTriangle className="h-4 w-4" />
                  Selected patient details are unavailable; verify patient ID.
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
