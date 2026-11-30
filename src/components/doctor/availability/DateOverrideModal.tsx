"use client";

import * as React from "react";
import { Plus } from "lucide-react";
import {
  getTodayDateInTimezone,
  validateDateOverrideInput,
  type DateOverrideValidationResult,
} from "@/lib/doctor-availability.validators";
import type {
  DateOverride,
  TimeInterval,
  UnavailableDateEntry,
} from "@/types";
import { Alert, Button, Input, Modal } from "@/components/ui";
import { IntervalEditorRow } from "./IntervalEditorRow";

export interface DateOverrideModalProps {
  isOpen: boolean;
  initialOverride: DateOverride | null;
  existingOverrides: DateOverride[];
  unavailableDates: UnavailableDateEntry[];
  timezone: string;
  onClose: () => void;
  onSave: (override: DateOverride) => void;
}

function createId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function DateOverrideModal({
  isOpen,
  initialOverride,
  existingOverrides,
  unavailableDates,
  timezone,
  onClose,
  onSave,
}: DateOverrideModalProps) {
  const minDate = React.useMemo(
    () => getTodayDateInTimezone(timezone),
    [timezone]
  );

  const [overrideId] = React.useState(() =>
    initialOverride ? initialOverride.id : createId("ovr")
  );
  const [date, setDate] = React.useState(() =>
    initialOverride ? initialOverride.date : minDate
  );
  const [reason, setReason] = React.useState(
    () => initialOverride?.reason ?? ""
  );
  const [workingIntervals, setWorkingIntervals] = React.useState<
    TimeInterval[]
  >(() =>
    initialOverride
      ? initialOverride.workingIntervals.map((item) => ({ ...item }))
      : [{ id: createId("ovr_shift"), startTime: "10:00", endTime: "16:00" }]
  );
  const [breaks, setBreaks] = React.useState<TimeInterval[]>(() =>
    initialOverride
      ? initialOverride.breaks.map((item) => ({ ...item }))
      : []
  );
  const [validation, setValidation] =
    React.useState<DateOverrideValidationResult | null>(null);

  const handleSave = () => {
    const candidate: DateOverride = {
      id: overrideId,
      date: date.trim(),
      reason: reason.trim() || undefined,
      workingIntervals,
      breaks,
    };

    const result = validateDateOverrideInput(
      candidate,
      existingOverrides,
      unavailableDates,
      timezone
    );

    const hasErrors =
      Boolean(result.dateError) ||
      Boolean(result.scheduleErrors.dayError) ||
      Object.keys(result.scheduleErrors.intervalErrors).length > 0 ||
      Object.keys(result.scheduleErrors.breakErrors).length > 0;

    if (hasErrors) {
      setValidation(result);
      return;
    }

    onSave(candidate);
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        initialOverride ? "Edit Date Override" : "Add Date-Specific Override"
      }
      description="Override your standard weekly working hours for a specific calendar date."
      size="lg"
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" variant="primary" onClick={handleSave}>
            {initialOverride ? "Update Override" : "Add Override"}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Override Date"
            type="date"
            min={minDate}
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              setValidation(null);
            }}
            error={validation?.dateError}
            required
          />

          <Input
            label="Reason / Label (Optional)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g., Extended evening clinic"
          />
        </div>

        {validation?.scheduleErrors.dayError && (
          <Alert variant="error">{validation.scheduleErrors.dayError}</Alert>
        )}

        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-slate-800">
              Working Shifts
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => {
                setWorkingIntervals((prev) => [
                  ...prev,
                  {
                    id: createId("ovr_shift"),
                    startTime: "17:00",
                    endTime: "19:00",
                  },
                ]);
                setValidation(null);
              }}
            >
              Add Shift
            </Button>
          </div>

          <div className="space-y-2">
            {workingIntervals.map((interval, idx) => (
              <IntervalEditorRow
                key={interval.id}
                interval={interval}
                labelPrefix={`Override shift ${idx + 1}`}
                canRemove={workingIntervals.length > 1}
                error={validation?.scheduleErrors.intervalErrors[interval.id]}
                onChange={(updated) => {
                  setWorkingIntervals((prev) =>
                    prev.map((item) =>
                      item.id === interval.id ? updated : item
                    )
                  );
                  setValidation(null);
                }}
                onRemove={() => {
                  setWorkingIntervals((prev) =>
                    prev.filter((item) => item.id !== interval.id)
                  );
                  setValidation(null);
                }}
              />
            ))}
          </div>
        </div>

        <div className="space-y-2.5 border-t border-slate-100 pt-4">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-slate-800">
              Break Intervals
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => {
                setBreaks((prev) => [
                  ...prev,
                  {
                    id: createId("ovr_break"),
                    startTime: "13:00",
                    endTime: "13:30",
                  },
                ]);
                setValidation(null);
              }}
            >
              Add Break
            </Button>
          </div>

          {breaks.length === 0 ? (
            <p className="text-xs text-slate-500">
              No breaks added for this override date.
            </p>
          ) : (
            <div className="space-y-2">
              {breaks.map((brk, idx) => (
                <IntervalEditorRow
                  key={brk.id}
                  interval={brk}
                  labelPrefix={`Override break ${idx + 1}`}
                  error={validation?.scheduleErrors.breakErrors[brk.id]}
                  onChange={(updated) => {
                    setBreaks((prev) =>
                      prev.map((item) => (item.id === brk.id ? updated : item))
                    );
                    setValidation(null);
                  }}
                  onRemove={() => {
                    setBreaks((prev) =>
                      prev.filter((item) => item.id !== brk.id)
                    );
                    setValidation(null);
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
