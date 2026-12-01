"use client";

import * as React from "react";
import {
  Calendar,
  CalendarClock,
  Clock,
  Info,
  RefreshCw,
} from "lucide-react";
import {
  canRescheduleAppointment,
  PATIENT_APPOINTMENT_REASON_MAX_LENGTH,
  validateRescheduleAppointmentRequest,
} from "@/lib/patient-appointments.helpers";
import {
  formatClockTime,
  formatDateOnlyConsistent,
  getReferenceDateAndTime,
} from "@/lib/patient-dashboard.helpers";
import { cn } from "@/lib/cn";
import type {
  PatientAppointment,
  PatientAppointmentRescheduleRequest,
  PatientDoctorAvailableSlot,
} from "@/types";
import { Alert, Button, Input, Modal, Textarea } from "@/components/ui";
import { PatientAppointmentStatusBadge } from "./PatientAppointmentStatusBadge";

type RescheduleMode = "slot" | "custom";

export interface PatientAppointmentRescheduleModalProps {
  isOpen: boolean;
  appointment: PatientAppointment | null;
  onClose: () => void;
  loadAvailableSlots: (
    doctorId: number,
    signal?: AbortSignal
  ) => Promise<PatientDoctorAvailableSlot[]>;
  onSubmitReschedule: (
    appointmentId: number,
    payload: PatientAppointmentRescheduleRequest
  ) => Promise<PatientAppointment>;
  initialSlots?: PatientDoctorAvailableSlot[];
  initialSlotsError?: string | null;
  initialRequestedDate?: string;
  initialRequestedTime?: string;
  initialReason?: string;
  initialSubmitError?: string | null;
  initialResult?: PatientAppointment | null;
  referenceNow?: string;
}

export function PatientAppointmentRescheduleModal(
  props: PatientAppointmentRescheduleModalProps
) {
  if (!props.isOpen || !props.appointment) {
    return null;
  }

  return (
    <PatientAppointmentRescheduleModalContent
      key={String(props.appointment.id)}
      {...props}
      appointment={props.appointment}
    />
  );
}

interface PatientAppointmentRescheduleModalContentProps
  extends Omit<PatientAppointmentRescheduleModalProps, "appointment"> {
  appointment: PatientAppointment;
}

function PatientAppointmentRescheduleModalContent({
  isOpen,
  appointment,
  onClose,
  loadAvailableSlots,
  onSubmitReschedule,
  initialSlots,
  initialSlotsError = null,
  initialRequestedDate = "",
  initialRequestedTime = "",
  initialReason = "",
  initialSubmitError = null,
  initialResult = null,
  referenceNow,
}: PatientAppointmentRescheduleModalContentProps) {
  const isEligible = canRescheduleAppointment(appointment);
  const shouldAutoLoadSlots = isEligible && initialSlots === undefined;

  const [slots, setSlots] = React.useState<PatientDoctorAvailableSlot[]>(
    () => initialSlots ?? []
  );
  const [isSlotsLoading, setIsSlotsLoading] =
    React.useState<boolean>(shouldAutoLoadSlots);
  const [slotsError, setSlotsError] = React.useState<string | null>(
    initialSlotsError
  );

  const [mode, setMode] = React.useState<RescheduleMode>(() =>
    initialSlots && initialSlots.length === 0 ? "custom" : "slot"
  );
  const [selectedSlotId, setSelectedSlotId] = React.useState<number | null>(
    () => initialSlots?.[0]?.id ?? null
  );
  const [requestedDate, setRequestedDate] = React.useState(
    initialRequestedDate
  );
  const [requestedTime, setRequestedTime] = React.useState(
    initialRequestedTime
  );
  const [reason, setReason] = React.useState(initialReason);

  const [formError, setFormError] = React.useState<string | null>(null);
  const [slotError, setSlotError] = React.useState<string | null>(null);
  const [dateError, setDateError] = React.useState<string | null>(null);
  const [timeError, setTimeError] = React.useState<string | null>(null);
  const [reasonError, setReasonError] = React.useState<string | null>(null);
  const [submitError, setSubmitError] = React.useState<string | null>(
    initialSubmitError
  );

  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [submittedResult, setSubmittedResult] =
    React.useState<PatientAppointment | null>(initialResult);
  const [submittedViaSlot, setSubmittedViaSlot] = React.useState(false);

  const submittingRef = React.useRef(false);
  const isMountedRef = React.useRef(true);
  const slotsAbortRef = React.useRef<AbortController | null>(null);

  const runSlotFetch = React.useCallback(
    async (doctorId: number, externalSignal?: AbortSignal) => {
      slotsAbortRef.current?.abort();
      const controller = new AbortController();
      slotsAbortRef.current = controller;

      const onExternalAbort = () => controller.abort();
      if (externalSignal) {
        if (externalSignal.aborted) {
          controller.abort();
        } else {
          externalSignal.addEventListener("abort", onExternalAbort, {
            once: true,
          });
        }
      }

      try {
        const fetched = await loadAvailableSlots(doctorId, controller.signal);
        if (!isMountedRef.current || controller.signal.aborted) {
          return;
        }

        const available = fetched.filter((slot) => slot.status === "AVAILABLE");
        setSlots(available);
        if (available.length > 0) {
          setMode("slot");
          setSelectedSlotId((prev) =>
            prev && available.some((s) => s.id === prev)
              ? prev
              : available[0].id
          );
        } else {
          setMode("custom");
          setSelectedSlotId(null);
        }
      } catch (error) {
        if (
          !isMountedRef.current ||
          controller.signal.aborted ||
          (error instanceof Error && error.name === "AbortError")
        ) {
          return;
        }
        setSlots([]);
        setSelectedSlotId(null);
        setMode("custom");
        setSlotsError(
          error instanceof Error
            ? error.message
            : "Unable to load open slots for this doctor."
        );
      } finally {
        if (externalSignal) {
          externalSignal.removeEventListener("abort", onExternalAbort);
        }
        if (isMountedRef.current && !controller.signal.aborted) {
          setIsSlotsLoading(false);
        }
      }
    },
    [loadAvailableSlots]
  );

  React.useEffect(() => {
    isMountedRef.current = true;
    const controller = new AbortController();

    if (shouldAutoLoadSlots) {
      void Promise.resolve().then(() => {
        if (!controller.signal.aborted) {
          void runSlotFetch(appointment.doctorId, controller.signal);
        }
      });
    }

    return () => {
      isMountedRef.current = false;
      controller.abort();
      slotsAbortRef.current?.abort();
    };
  }, [appointment.doctorId, runSlotFetch, shouldAutoLoadSlots]);

  const doctorName =
    appointment.doctor?.fullName || `Doctor #${appointment.doctorId}`;
  const selectedSlot =
    slots.find((slot) => slot.id === selectedSlotId) ?? null;

  const minDateValue =
    getReferenceDateAndTime(referenceNow ?? new Date())?.date ?? undefined;

  const handleClose = () => {
    if (isSubmitting || submittingRef.current) return;
    onClose();
  };

  const handleRetrySlots = () => {
    setIsSlotsLoading(true);
    setSlotsError(null);
    void runSlotFetch(appointment.doctorId);
  };

  const clearValidationErrors = () => {
    setFormError(null);
    setSlotError(null);
    setDateError(null);
    setTimeError(null);
    setReasonError(null);
    setSubmitError(null);
  };

  const handleModeChange = (nextMode: RescheduleMode) => {
    setMode(nextMode);
    clearValidationErrors();
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isEligible || isSubmitting || submittingRef.current) {
      return;
    }

    const trimmedReason = reason.trim();
    const payload: PatientAppointmentRescheduleRequest =
      mode === "slot"
        ? {
            newSlotId: selectedSlotId ?? undefined,
            reason: trimmedReason ? trimmedReason : undefined,
          }
        : {
            rescheduleRequestedDate: requestedDate.trim(),
            rescheduleRequestedTime: requestedTime.trim(),
            reason: trimmedReason ? trimmedReason : undefined,
          };

    const validation = validateRescheduleAppointmentRequest(payload, {
      now: referenceNow ?? new Date(),
    });

    setFormError(validation.formError ?? null);
    setSlotError(validation.slotError ?? null);
    setDateError(validation.dateError ?? null);
    setTimeError(validation.timeError ?? null);
    setReasonError(validation.reasonError ?? null);

    if (!validation.valid) {
      return;
    }

    if (mode === "slot" && !selectedSlotId) {
      setSlotError("Select an available time slot.");
      return;
    }

    setSubmitError(null);
    submittingRef.current = true;
    setIsSubmitting(true);

    try {
      const updated = await onSubmitReschedule(appointment.id, payload);
      if (!isMountedRef.current) return;
      setSubmittedViaSlot(mode === "slot");
      setSubmittedResult(updated);
    } catch (error) {
      if (!isMountedRef.current) return;
      setSubmitError(
        error instanceof Error
          ? error.message
          : "Unable to submit reschedule request. Please try again."
      );
    } finally {
      submittingRef.current = false;
      if (isMountedRef.current) {
        setIsSubmitting(false);
      }
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      closeOnBackdropClick={!isSubmitting}
      size="lg"
      title={
        submittedResult
          ? "Reschedule Request Submitted"
          : "Reschedule Appointment"
      }
      description={
        submittedResult
          ? `Appointment #${submittedResult.id} is awaiting doctor review.`
          : `Request a new schedule for Appointment #${appointment.id} with ${doctorName}.`
      }
      footer={
        submittedResult ? (
          <Button type="button" onClick={handleClose}>
            Done
          </Button>
        ) : (
          <>
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={handleClose}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="patient-reschedule-appointment-form"
              isLoading={isSubmitting}
              disabled={!isEligible || isSubmitting || isSlotsLoading}
            >
              Submit Reschedule Request
            </Button>
          </>
        )
      }
    >
      {submittedResult ? (
        <div className="space-y-4">
          <Alert
            variant="info"
            title="Pending Doctor Review — Not Approved Yet"
          >
            Your reschedule request has been received with status{" "}
            <strong className="font-semibold">
              {submittedResult.status}
            </strong>
            . Your doctor must review and approve this change before it is
            confirmed.
          </Alert>

          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                Updated Request Status
              </span>
              <PatientAppointmentStatusBadge status={submittedResult.status} />
            </div>

            <div className="grid gap-3 border-t border-slate-200 pt-3 sm:grid-cols-2">
              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <p className="text-xs font-semibold text-slate-500 uppercase">
                  {submittedViaSlot
                    ? "Selected Slot (Pending Approval)"
                    : "Current Scheduled Slot"}
                </p>
                <p className="mt-1 font-medium text-slate-900">
                  {formatDateOnlyConsistent(submittedResult.appointmentDate, {
                    includeWeekday: true,
                    includeYear: true,
                  })}
                </p>
                <p className="text-xs text-slate-600">
                  {formatClockTime(submittedResult.startTime)} –{" "}
                  {formatClockTime(submittedResult.endTime)}
                </p>
              </div>

              {(submittedResult.rescheduleRequestedDate ||
                submittedResult.rescheduleRequestedTime) && (
                <div className="rounded-lg border border-cyan-200 bg-cyan-50/60 p-3">
                  <p className="text-xs font-semibold text-cyan-800 uppercase">
                    Requested Schedule (Pending)
                  </p>
                  <p className="mt-1 font-medium text-slate-900">
                    {submittedResult.rescheduleRequestedDate
                      ? formatDateOnlyConsistent(
                          submittedResult.rescheduleRequestedDate,
                          { includeWeekday: true, includeYear: true }
                        )
                      : "Date pending"}
                  </p>
                  {submittedResult.rescheduleRequestedTime && (
                    <p className="text-xs text-slate-700">
                      {formatClockTime(submittedResult.rescheduleRequestedTime)}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <form
          id="patient-reschedule-appointment-form"
          onSubmit={handleSubmit}
          noValidate
          className="space-y-5"
        >
          {!isEligible && (
            <Alert variant="error" title="Rescheduling unavailable">
              {appointment.status === "PENDING"
                ? "Pending appointments cannot be rescheduled until they are approved. You may cancel this request instead if needed."
                : `Appointments with status ${appointment.status} cannot be rescheduled.`}
            </Alert>
          )}

          {submitError && (
            <Alert variant="error" title="Reschedule request failed">
              {submitError}
            </Alert>
          )}

          {formError && (
            <Alert variant="error" title="Incomplete reschedule details">
              {formError}
            </Alert>
          )}

          {/* Current Schedule Section (clearly separated from Proposed Schedule) */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                Current Scheduled Appointment
              </p>
              <PatientAppointmentStatusBadge status={appointment.status} />
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
              <span className="font-semibold text-slate-900">{doctorName}</span>
              <span className="inline-flex items-center gap-1.5 text-slate-700">
                <Calendar className="h-3.5 w-3.5 text-sky-600" aria-hidden="true" />
                {formatDateOnlyConsistent(appointment.appointmentDate, {
                  includeWeekday: true,
                  includeYear: true,
                })}
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-700">
                <Clock className="h-3.5 w-3.5 text-sky-600" aria-hidden="true" />
                {formatClockTime(appointment.startTime)} –{" "}
                {formatClockTime(appointment.endTime)}
              </span>
            </div>

            {(appointment.rescheduleRequestedDate ||
              appointment.rescheduleRequestedTime) && (
              <p className="mt-2 border-t border-slate-200 pt-2 text-xs text-cyan-800">
                <strong className="font-medium">
                  Existing pending request:
                </strong>{" "}
                {appointment.rescheduleRequestedDate
                  ? formatDateOnlyConsistent(
                      appointment.rescheduleRequestedDate,
                      { includeWeekday: true, includeYear: true }
                    )
                  : "Date pending"}
                {appointment.rescheduleRequestedTime
                  ? ` at ${formatClockTime(appointment.rescheduleRequestedTime)}`
                  : ""}{" "}
                (awaiting doctor approval)
              </p>
            )}
          </div>

          {isEligible && (
            <div className="space-y-4 rounded-xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Proposed New Schedule
                  </h3>
                  <p className="text-xs text-slate-500">
                    Select an open slot when available, or submit a preferred
                    date and time for doctor review.
                  </p>
                </div>

                {slots.length > 0 && (
                  <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => handleModeChange("slot")}
                      className={cn(
                        "rounded-md px-2.5 py-1 font-medium transition-colors",
                        mode === "slot"
                          ? "bg-white text-sky-700 shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      )}
                    >
                      Available Slots ({slots.length})
                    </button>
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => handleModeChange("custom")}
                      className={cn(
                        "rounded-md px-2.5 py-1 font-medium transition-colors",
                        mode === "custom"
                          ? "bg-white text-sky-700 shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      )}
                    >
                      Custom Date &amp; Time
                    </button>
                  </div>
                )}
              </div>

              {isSlotsLoading ? (
                <div
                  className="space-y-2.5"
                  aria-label="Loading available doctor slots"
                >
                  <div className="h-14 animate-pulse rounded-lg bg-slate-100" />
                  <div className="h-14 animate-pulse rounded-lg bg-slate-100" />
                  <p className="text-xs text-slate-500">
                    Loading available slots for {doctorName}...
                  </p>
                </div>
              ) : mode === "slot" && slots.length > 0 ? (
                <div className="space-y-2.5">
                  <div
                    role="radiogroup"
                    aria-label="Available doctor slots"
                    className="grid gap-2.5 sm:grid-cols-2"
                  >
                    {slots.map((slot) => {
                      const isSelected = selectedSlotId === slot.id;
                      return (
                        <label
                          key={slot.id}
                          className={cn(
                            "flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors",
                            isSelected
                              ? "border-sky-500 bg-sky-50/70 ring-1 ring-sky-500/30"
                              : "border-slate-200 bg-white hover:border-slate-300"
                          )}
                        >
                          <input
                            type="radio"
                            name="newSlotId"
                            value={slot.id}
                            checked={isSelected}
                            disabled={isSubmitting}
                            onChange={() => {
                              setSelectedSlotId(slot.id);
                              setSlotError(null);
                              setFormError(null);
                              setSubmitError(null);
                            }}
                            className="mt-0.5 h-4 w-4 accent-sky-600"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900">
                              {formatDateOnlyConsistent(slot.date, {
                                includeWeekday: true,
                                includeYear: true,
                              })}
                            </p>
                            <p className="text-xs text-slate-600">
                              {formatClockTime(slot.startTime)} –{" "}
                              {formatClockTime(slot.endTime)} (
                              {slot.slotDuration} min)
                            </p>
                          </div>
                        </label>
                      );
                    })}
                  </div>

                  {slotError && (
                    <p role="alert" className="text-xs font-medium text-rose-600">
                      {slotError}
                    </p>
                  )}

                  {selectedSlot && (
                    <p className="text-xs text-slate-600">
                      Selected slot:{" "}
                      <span className="font-medium text-slate-900">
                        {formatDateOnlyConsistent(selectedSlot.date, {
                          includeWeekday: true,
                          includeYear: true,
                        })}{" "}
                        at {formatClockTime(selectedSlot.startTime)}
                      </span>{" "}
                      — submitted as a pending request for doctor approval.
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  {slotsError ? (
                    <Alert variant="warning" title="Could not load open slots">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span>
                          {slotsError} You can propose a custom future date and
                          time below.
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isSubmitting}
                          onClick={handleRetrySlots}
                          leftIcon={<RefreshCw className="h-3 w-3" />}
                        >
                          Retry slots
                        </Button>
                      </div>
                    </Alert>
                  ) : slots.length === 0 ? (
                    <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-600">
                      <CalendarClock
                        className="mt-0.5 h-4 w-4 shrink-0 text-slate-400"
                        aria-hidden="true"
                      />
                      <span>
                        No pre-opened slots are currently listed for{" "}
                        {doctorName}. Request a preferred future date and time
                        below for doctor review.
                      </span>
                    </div>
                  ) : null}

                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input
                      type="date"
                      name="rescheduleRequestedDate"
                      label="Preferred Date"
                      required
                      min={minDateValue}
                      value={requestedDate}
                      disabled={isSubmitting}
                      error={dateError ?? undefined}
                      onChange={(event) => {
                        setRequestedDate(event.target.value);
                        setDateError(null);
                        setFormError(null);
                        setSubmitError(null);
                      }}
                    />
                    <Input
                      type="time"
                      name="rescheduleRequestedTime"
                      label="Preferred Time"
                      required
                      value={requestedTime}
                      disabled={isSubmitting}
                      error={timeError ?? undefined}
                      onChange={(event) => {
                        setRequestedTime(event.target.value);
                        setTimeError(null);
                        setFormError(null);
                        setSubmitError(null);
                      }}
                    />
                  </div>
                </div>
              )}

              <div className="border-t border-slate-100 pt-3">
                <Textarea
                  name="rescheduleReason"
                  label="Reason / Note (Optional)"
                  rows={2}
                  value={reason}
                  disabled={isSubmitting}
                  error={reasonError ?? undefined}
                  onChange={(event) => {
                    const nextValue = event.target.value;
                    setReason(nextValue);
                    setSubmitError(null);
                    const check = validateRescheduleAppointmentRequest({
                      newSlotId: 1,
                      reason: nextValue,
                    });
                    setReasonError(check.reasonError ?? null);
                  }}
                  placeholder="Optional note about your scheduling preference..."
                  hint={`${reason.trim().length} / ${PATIENT_APPOINTMENT_REASON_MAX_LENGTH} characters. Note: reschedule reasons are not currently saved on the appointment record by the server.`}
                />
              </div>

              <div className="flex items-start gap-2 rounded-lg border border-sky-100 bg-sky-50/70 px-3 py-2 text-xs text-sky-900">
                <Info
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-600"
                  aria-hidden="true"
                />
                <span>
                  Submitting updates the appointment status to{" "}
                  <strong>RESCHEDULE_REQUESTED</strong>. Changes are pending
                  until your doctor approves them.
                </span>
              </div>
            </div>
          )}
        </form>
      )}
    </Modal>
  );
}
