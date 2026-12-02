"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Edit3,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { DOCTOR_ROUTES } from "@/constants";
import { useToast } from "@/context";
import { useAuth } from "@/hooks";
import {
  getTodayDateInTimezone,
  validateAvailabilitySlotForm,
  type AvailabilitySlotFormValues,
} from "@/lib/doctor-availability.validators";
import { doctorAvailabilityService } from "@/services";
import type {
  AvailabilitySlotStatus,
  DoctorAvailabilitySlot,
  SelectOption,
} from "@/types";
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
} from "@/components/ui";

const EDITABLE_STATUS_OPTIONS: SelectOption<AvailabilitySlotStatus>[] = [
  { label: "Available", value: "AVAILABLE" },
  { label: "Blocked", value: "BLOCKED" },
];

function getDefaultFormValues(dateStr: string): AvailabilitySlotFormValues {
  return {
    date: dateStr,
    startTime: "10:00",
    endTime: "10:30",
    slotDurationMinutes: "30",
  };
}

function getStatusBadgeProps(status: AvailabilitySlotStatus): {
  variant: "teal" | "warning" | "primary" | "danger";
  label: string;
} {
  switch (status) {
    case "AVAILABLE":
      return { variant: "teal", label: "Available" };
    case "REQUESTED":
      return { variant: "warning", label: "Requested" };
    case "BOOKED":
      return { variant: "primary", label: "Booked" };
    case "BLOCKED":
      return { variant: "danger", label: "Blocked" };
  }
}

export interface LiveAvailabilitySlotsWorkspaceProps {
  embedded?: boolean;
}

export function LiveAvailabilitySlotsWorkspace({
  embedded = false,
}: LiveAvailabilitySlotsWorkspaceProps = {}) {
  const { token } = useAuth();
  const { showToast } = useToast();
  const today = React.useMemo(() => getTodayDateInTimezone(), []);

  const [slots, setSlots] = React.useState<DoctorAvailabilitySlot[]>([]);
  const [filterDate, setFilterDate] = React.useState("");
  const [isLoading, setIsLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  const [formValues, setFormValues] = React.useState<AvailabilitySlotFormValues>(
    () => getDefaultFormValues(today)
  );
  const [editingSlotId, setEditingSlotId] = React.useState<string | null>(null);
  const [editingStatus, setEditingStatus] =
    React.useState<AvailabilitySlotStatus>("AVAILABLE");

  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>(
    {}
  );
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(
    null
  );
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [busySlotId, setBusySlotId] = React.useState<string | null>(null);

  const fetchSlots = React.useCallback(
    async (dateFilter?: string) => {
      if (!doctorAvailabilityService.listSlots) return;
      setIsLoading(true);
      setLoadError(null);

      try {
        const res = await doctorAvailabilityService.listSlots(
          dateFilter ? { slotDate: dateFilter } : undefined,
          token ?? undefined
        );
        setSlots(res.data);
      } catch (error) {
        setLoadError(
          error instanceof Error
            ? error.message
            : "Unable to load your availability slots."
        );
      } finally {
        setIsLoading(false);
      }
    },
    [token]
  );

  React.useEffect(() => {
    if (!doctorAvailabilityService.listSlots) return;
    let active = true;

    async function hydrateSlots() {
      try {
        const res = await doctorAvailabilityService.listSlots!(
          filterDate ? { slotDate: filterDate } : undefined,
          token ?? undefined
        );
        if (!active) return;
        setSlots(res.data);
        setLoadError(null);
      } catch (error) {
        if (!active) return;
        setLoadError(
          error instanceof Error
            ? error.message
            : "Unable to load your availability slots."
        );
      } finally {
        if (active) setIsLoading(false);
      }
    }

    hydrateSlots();

    return () => {
      active = false;
    };
  }, [filterDate, token]);

  const statusCounts = React.useMemo(() => {
    const counts: Record<AvailabilitySlotStatus, number> = {
      AVAILABLE: 0,
      REQUESTED: 0,
      BOOKED: 0,
      BLOCKED: 0,
    };
    for (const slot of slots) {
      counts[slot.status] = (counts[slot.status] ?? 0) + 1;
    }
    return counts;
  }, [slots]);

  const resetForm = () => {
    setEditingSlotId(null);
    setEditingStatus("AVAILABLE");
    setFormValues(getDefaultFormValues(filterDate || today));
    setFieldErrors({});
  };

  const handleStartEdit = (slot: DoctorAvailabilitySlot) => {
    setActionError(null);
    setSuccessMessage(null);
    setFieldErrors({});
    setEditingSlotId(slot.id);
    setEditingStatus(slot.status === "BLOCKED" ? "BLOCKED" : "AVAILABLE");
    setFormValues({
      date: slot.date,
      startTime: slot.startTime,
      endTime: slot.endTime,
      slotDurationMinutes: String(slot.slotDurationMinutes),
    });
  };

  const handleSubmitSlot = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setActionError(null);
    setSuccessMessage(null);

    const errors = validateAvailabilitySlotForm(
      formValues,
      slots,
      editingSlotId ?? undefined
    );
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsSubmitting(true);
    try {
      const duration = Number(formValues.slotDurationMinutes);
      if (editingSlotId && doctorAvailabilityService.updateSlot) {
        const res = await doctorAvailabilityService.updateSlot(
          editingSlotId,
          {
            date: formValues.date.trim(),
            startTime: formValues.startTime,
            endTime: formValues.endTime,
            slotDurationMinutes: duration,
            status: editingStatus,
          },
          token ?? undefined
        );
        const msg = res.message || "Availability slot updated.";
        setSuccessMessage(msg);
        showToast({ variant: "success", title: "Slot Updated", message: msg });
      } else if (doctorAvailabilityService.createSlot) {
        const res = await doctorAvailabilityService.createSlot(
          {
            date: formValues.date.trim(),
            startTime: formValues.startTime,
            endTime: formValues.endTime,
            slotDurationMinutes: duration,
          },
          token ?? undefined
        );
        const msg = res.message || "Availability slot created.";
        setSuccessMessage(msg);
        showToast({ variant: "success", title: "Slot Created", message: msg });
      }

      resetForm();
      await fetchSlots(filterDate || undefined);
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : "Unable to save availability slot.";
      setActionError(msg);
      showToast({ variant: "error", title: "Availability Error", message: msg });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleBlock = async (slot: DoctorAvailabilitySlot) => {
    if (!doctorAvailabilityService.updateSlot) return;
    setActionError(null);
    setSuccessMessage(null);
    setBusySlotId(slot.id);

    const nextStatus: AvailabilitySlotStatus =
      slot.status === "BLOCKED" ? "AVAILABLE" : "BLOCKED";

    try {
      const res = await doctorAvailabilityService.updateSlot(
        slot.id,
        { status: nextStatus },
        token ?? undefined
      );
      setSlots((prev) =>
        prev.map((item) => (item.id === slot.id ? res.data : item))
      );
      setSuccessMessage(
        nextStatus === "BLOCKED"
          ? `Blocked slot on ${slot.date} (${slot.startTime}–${slot.endTime}).`
          : `Reopened slot on ${slot.date} (${slot.startTime}–${slot.endTime}).`
      );
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "Unable to update slot status."
      );
    } finally {
      setBusySlotId(null);
    }
  };

  const handleDeleteSlot = async (slot: DoctorAvailabilitySlot) => {
    if (!doctorAvailabilityService.deleteSlot) return;
    setActionError(null);
    setSuccessMessage(null);
    setBusySlotId(slot.id);

    try {
      const res = await doctorAvailabilityService.deleteSlot(
        slot.id,
        token ?? undefined
      );
      if (editingSlotId === slot.id) {
        resetForm();
      }
      setSlots((prev) => prev.filter((item) => item.id !== slot.id));
      setSuccessMessage(res.message || "Availability slot deleted.");
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "Unable to delete availability slot."
      );
    } finally {
      setBusySlotId(null);
    }
  };

  return (
    <div className="space-y-6">
      {!embedded && (
        <PageHeader
          title="Availability"
          description="Create, update, block, and delete individual bookable consultation slots."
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
      )}

      <Alert variant="info" title="Bookable Consultation Slots">
        Manage individual consultation slots (
        <code className="rounded bg-sky-100/80 px-1 py-0.5 font-mono text-xs">
          AVAILABLE
        </code>
        ,{" "}
        <code className="rounded bg-sky-100/80 px-1 py-0.5 font-mono text-xs">
          REQUESTED
        </code>
        ,{" "}
        <code className="rounded bg-sky-100/80 px-1 py-0.5 font-mono text-xs">
          BOOKED
        </code>
        ,{" "}
        <code className="rounded bg-sky-100/80 px-1 py-0.5 font-mono text-xs">
          BLOCKED
        </code>
        ) below, or switch to the Weekly Schedule tab to configure recurring
        hours, breaks, date overrides, leave dates, and auto-generate slots.
      </Alert>

      {actionError && (
        <Alert variant="error" title="Availability action failed">
          {actionError}
        </Alert>
      )}

      {successMessage && (
        <Alert variant="success" title="Availability updated">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            {successMessage}
          </span>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <div>
            <CardTitle>
              {editingSlotId ? "Edit Availability Slot" : "Add Availability Slot"}
            </CardTitle>
            <CardDescription>
              Schedule a consultation slot for an upcoming date (10 to 240
              minutes).
            </CardDescription>
          </div>
          {editingSlotId && (
            <Badge variant="primary">Editing Slot #{editingSlotId}</Badge>
          )}
        </CardHeader>

        <CardContent>
          <form onSubmit={handleSubmitSlot} className="space-y-4" noValidate>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <Input
                label="Date"
                type="date"
                name="slotDate"
                min={today}
                value={formValues.date}
                onChange={(e) => {
                  setFormValues((prev) => ({ ...prev, date: e.target.value }));
                  if (fieldErrors.date) {
                    setFieldErrors((prev) => ({ ...prev, date: "" }));
                  }
                }}
                error={fieldErrors.date || undefined}
                disabled={isSubmitting}
                required
              />

              <Input
                label="Start Time"
                type="time"
                name="startTime"
                value={formValues.startTime}
                onChange={(e) => {
                  setFormValues((prev) => ({
                    ...prev,
                    startTime: e.target.value,
                  }));
                  if (fieldErrors.startTime) {
                    setFieldErrors((prev) => ({ ...prev, startTime: "" }));
                  }
                }}
                error={fieldErrors.startTime || undefined}
                disabled={isSubmitting}
                required
              />

              <Input
                label="End Time"
                type="time"
                name="endTime"
                value={formValues.endTime}
                onChange={(e) => {
                  setFormValues((prev) => ({
                    ...prev,
                    endTime: e.target.value,
                  }));
                  if (fieldErrors.endTime) {
                    setFieldErrors((prev) => ({ ...prev, endTime: "" }));
                  }
                }}
                error={fieldErrors.endTime || undefined}
                disabled={isSubmitting}
                required
              />

              <Input
                label="Duration (Minutes)"
                type="number"
                name="slotDurationMinutes"
                min={10}
                max={240}
                step={5}
                value={formValues.slotDurationMinutes}
                onChange={(e) => {
                  setFormValues((prev) => ({
                    ...prev,
                    slotDurationMinutes: e.target.value,
                  }));
                  if (fieldErrors.slotDurationMinutes) {
                    setFieldErrors((prev) => ({
                      ...prev,
                      slotDurationMinutes: "",
                    }));
                  }
                }}
                error={fieldErrors.slotDurationMinutes || undefined}
                disabled={isSubmitting}
                required
              />

              {editingSlotId ? (
                <Select
                  label="Slot Status"
                  name="slotStatus"
                  value={editingStatus}
                  options={EDITABLE_STATUS_OPTIONS}
                  disabled={isSubmitting}
                  onChange={(e) =>
                    setEditingStatus(e.target.value as AvailabilitySlotStatus)
                  }
                />
              ) : (
                <div className="flex items-end">
                  <Button
                    type="submit"
                    variant="primary"
                    className="w-full"
                    isLoading={isSubmitting}
                    leftIcon={<Plus className="h-4 w-4" />}
                  >
                    Add Slot
                  </Button>
                </div>
              )}
            </div>

            {editingSlotId && (
              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  onClick={resetForm}
                  disabled={isSubmitting}
                >
                  Cancel Edit
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  isLoading={isSubmitting}
                >
                  Update Slot
                </Button>
              </div>
            )}
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Scheduled Availability Slots</CardTitle>
            <CardDescription>
              Slots marked Requested or Booked cannot be edited or deleted while
              an appointment is active.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="teal">{statusCounts.AVAILABLE} Available</Badge>
            <Badge variant="warning">{statusCounts.REQUESTED} Requested</Badge>
            <Badge variant="primary">{statusCounts.BOOKED} Booked</Badge>
            <Badge variant="danger">{statusCounts.BLOCKED} Blocked</Badge>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
            <div className="flex flex-wrap items-end gap-3">
              <Input
                label="Filter by Date"
                type="date"
                name="filterSlotDate"
                value={filterDate}
                onChange={(e) => {
                  setIsLoading(true);
                  setFilterDate(e.target.value);
                }}
                wrapperClassName="w-48"
              />
              {filterDate && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setIsLoading(true);
                    setFilterDate("");
                  }}
                >
                  Show All Dates
                </Button>
              )}
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              disabled={isLoading}
              onClick={() => fetchSlots(filterDate || undefined)}
            >
              Refresh
            </Button>
          </div>

          {isLoading ? (
            <div className="flex flex-col items-center justify-center gap-2.5 py-12 text-center">
              <Loader2
                className="h-6 w-6 animate-spin text-sky-600"
                aria-hidden="true"
              />
              <p className="text-sm font-medium text-slate-600">
                Loading availability slots...
              </p>
            </div>
          ) : loadError ? (
            <Alert variant="error" title="Could not load availability slots">
              <div className="space-y-2.5">
                <p>{loadError}</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fetchSlots(filterDate || undefined)}
                >
                  Retry
                </Button>
              </div>
            </Alert>
          ) : slots.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-10 text-center">
              <CalendarClock
                className="mx-auto h-6 w-6 text-slate-400"
                aria-hidden="true"
              />
              <p className="mt-2 text-sm font-semibold text-slate-700">
                No availability slots found
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {filterDate
                  ? `No slots are scheduled for ${filterDate}.`
                  : "Use the form above to add your first bookable consultation slot."}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
              {slots.map((slot) => {
                const badge = getStatusBadgeProps(slot.status);
                const isLocked =
                  slot.status === "BOOKED" || slot.status === "REQUESTED";
                const isBusy = busySlotId === slot.id;

                return (
                  <div
                    key={slot.id}
                    className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="font-mono text-sm font-semibold text-slate-900">
                          {slot.date}
                        </span>
                        <span className="font-mono text-sm text-slate-700">
                          {slot.startTime} – {slot.endTime}
                        </span>
                        <Badge variant={badge.variant} dot>
                          {badge.label}
                        </Badge>
                        <Badge variant="neutral">
                          {slot.slotDurationMinutes} min
                        </Badge>
                      </div>
                      <p className="text-xs text-slate-500">
                        Slot ID #{slot.id}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {isLocked ? (
                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-600">
                          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                          Locked by appointment
                        </span>
                      ) : (
                        <>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isBusy || isSubmitting}
                            leftIcon={<ShieldAlert className="h-3.5 w-3.5" />}
                            onClick={() => handleToggleBlock(slot)}
                          >
                            {slot.status === "BLOCKED" ? "Unblock" : "Block"}
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={isBusy || isSubmitting}
                            leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                            onClick={() => handleStartEdit(slot)}
                          >
                            Edit
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={isBusy || isSubmitting}
                            className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                            leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                            onClick={() => handleDeleteSlot(slot)}
                          >
                            Delete
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
