"use client";

import * as React from "react";
import { CalendarDays, Clock } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  DAYS_OF_WEEK,
  generateAppointmentSlots,
  getTodayDateInTimezone,
  resolveSlotsForDate,
} from "@/lib/doctor-availability.validators";
import type { DayOfWeek, UpdateDoctorAvailabilityRequest } from "@/types";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui";

export interface SlotPreviewCardProps {
  config: UpdateDoctorAvailabilityRequest;
}

export function SlotPreviewCard({ config }: SlotPreviewCardProps) {
  const [previewMode, setPreviewMode] = React.useState<"weekday" | "date">(
    "weekday"
  );
  const [selectedDay, setSelectedDay] = React.useState<DayOfWeek>("monday");
  const [selectedDate, setSelectedDate] = React.useState<string>(() =>
    getTodayDateInTimezone(config.timezone)
  );

  const previewResult = React.useMemo(() => {
    if (previewMode === "date") {
      return resolveSlotsForDate(config, selectedDate);
    }

    const dayConfig = config.weeklySchedule.find(
      (item) => item.day === selectedDay
    );
    if (!dayConfig || !dayConfig.enabled) {
      return { source: "day_off" as const, slots: [] };
    }

    return {
      source: "weekly" as const,
      slots: generateAppointmentSlots(
        dayConfig.workingIntervals,
        dayConfig.breaks,
        config.slotDurationMinutes
      ),
    };
  }, [config, previewMode, selectedDate, selectedDay]);

  const sourceBadge = {
    weekly: { label: "Weekly Schedule", variant: "primary" as const },
    override: { label: "Date Override Applied", variant: "teal" as const },
    unavailable: {
      label: "Unavailable / Leave",
      variant: "danger" as const,
    },
    day_off: { label: "Day Off", variant: "neutral" as const },
    invalid_date: { label: "Invalid Date", variant: "warning" as const },
  }[previewResult.source];

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Generated Appointment Slots Preview</CardTitle>
          <CardDescription>
            Live preview of bookable {config.slotDurationMinutes}-minute
            consultation slots ({config.timezone}).
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPreviewMode("weekday")}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors",
              previewMode === "weekday"
                ? "border-sky-200 bg-sky-50 text-sky-700"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            )}
          >
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            By Weekday
          </button>

          <button
            type="button"
            onClick={() => setPreviewMode("date")}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors",
              previewMode === "date"
                ? "border-sky-200 bg-sky-50 text-sky-700"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            )}
          >
            <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
            By Specific Date
          </button>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {previewMode === "weekday" ? (
            <div className="flex flex-wrap gap-1.5">
              {DAYS_OF_WEEK.map(({ key, label }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedDay(key)}
                  className={cn(
                    "rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors",
                    selectedDay === key
                      ? "border-sky-600 bg-sky-600 text-white"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  )}
                >
                  {label.slice(0, 3)}
                </button>
              ))}
            </div>
          ) : (
            <div className="flex items-center gap-2.5">
              <label
                htmlFor="preview-date-picker"
                className="text-xs font-medium text-slate-600"
              >
                Inspect date:
              </label>
              <input
                id="preview-date-picker"
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 focus:outline-none"
              />
            </div>
          )}

          <div className="flex items-center gap-2">
            <Badge variant={sourceBadge.variant} dot>
              {sourceBadge.label}
            </Badge>
            <Badge variant="neutral">
              {previewResult.slots.length}{" "}
              {previewResult.slots.length === 1 ? "slot" : "slots"}
            </Badge>
          </div>
        </div>

        {"reason" in previewResult && previewResult.reason && (
          <p className="text-xs text-slate-500">
            Note: <span className="font-medium">{previewResult.reason}</span>
          </p>
        )}

        {previewResult.slots.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center">
            <p className="text-sm font-medium text-slate-700">
              No appointment slots available
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {previewResult.source === "unavailable"
                ? "This date is marked as unavailable / leave."
                : previewResult.source === "day_off"
                  ? "This day is currently disabled in your weekly schedule."
                  : "Adjust valid working intervals and breaks to generate bookable slots."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-6">
            {previewResult.slots.map((slot) => (
              <div
                key={`${slot.startTime}-${slot.endTime}`}
                className="rounded-lg border border-teal-200/80 bg-teal-50/50 px-2.5 py-2 text-center font-mono text-xs font-medium text-teal-800"
              >
                {slot.startTime} – {slot.endTime}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
