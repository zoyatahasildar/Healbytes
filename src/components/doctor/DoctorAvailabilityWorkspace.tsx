"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarOff,
  CheckCircle2,
  Copy,
  Edit3,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { DOCTOR_ROUTES } from "@/constants";
import { useAuth, useDisclosure } from "@/hooks";
import {
  ALLOWED_SLOT_DURATIONS,
  DAYS_OF_WEEK,
  getTodayDateInTimezone,
  validateDoctorAvailability,
  validateUnavailableDateInput,
  type AvailabilityValidationSummary,
} from "@/lib/doctor-availability.validators";
import { env } from "@/lib/env";
import { doctorAvailabilityService } from "@/services";
import type {
  DateOverride,
  DayAvailability,
  DayOfWeek,
  DoctorAvailabilityConfig,
  SelectOption,
  SlotDurationMinutes,
  TimeInterval,
  UnavailableDateEntry,
  UpdateDoctorAvailabilityRequest,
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
  Checkbox,
  Input,
  Select,
} from "@/components/ui";
import { DateOverrideModal } from "./availability/DateOverrideModal";
import { IntervalEditorRow } from "./availability/IntervalEditorRow";
import { LiveAvailabilitySlotsWorkspace } from "./availability/LiveAvailabilitySlotsWorkspace";
import { SlotPreviewCard } from "./availability/SlotPreviewCard";

const BASE_TIMEZONES = [
  "UTC",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Berlin",
  "Asia/Karachi",
  "Asia/Dubai",
  "Asia/Kolkata",
  "Asia/Singapore",
];

const SLOT_DURATION_OPTIONS: SelectOption[] = ALLOWED_SLOT_DURATIONS.map(
  (minutes) => ({
    label: `${minutes} minutes`,
    value: String(minutes),
  })
);

function createIntervalId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function toDraftRequest(
  config: DoctorAvailabilityConfig
): UpdateDoctorAvailabilityRequest {
  return {
    timezone: config.timezone,
    slotDurationMinutes: config.slotDurationMinutes,
    weeklySchedule: config.weeklySchedule.map((day) => ({
      ...day,
      workingIntervals: day.workingIntervals.map((item) => ({ ...item })),
      breaks: day.breaks.map((item) => ({ ...item })),
    })),
    dateOverrides: config.dateOverrides.map((ovr) => ({
      ...ovr,
      workingIntervals: ovr.workingIntervals.map((item) => ({ ...item })),
      breaks: ovr.breaks.map((item) => ({ ...item })),
    })),
    unavailableDates: config.unavailableDates.map((item) => ({ ...item })),
  };
}

export function DoctorAvailabilityWorkspace() {
  const [activeTab, setActiveTab] = React.useState<"slots" | "schedule">(
    env.useMockAuth ? "schedule" : "slots"
  );
  const [slotsRefreshKey, setSlotsRefreshKey] = React.useState(0);

  if (env.useMockAuth) {
    return <MockDoctorAvailabilityWorkspace />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Availability & Scheduling"
        description="Manage individual bookable consultation slots or publish slots from your weekly clinic schedule, overrides, breaks, and leave dates."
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

      <div
        role="tablist"
        aria-label="Availability management views"
        className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "slots"}
          onClick={() => setActiveTab("slots")}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            activeTab === "slots"
              ? "bg-sky-600 text-white shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          Live Bookable Slots
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "schedule"}
          onClick={() => setActiveTab("schedule")}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            activeTab === "schedule"
              ? "bg-sky-600 text-white shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          Weekly Schedule, Overrides &amp; Leave
        </button>
      </div>

      {activeTab === "slots" ? (
        <LiveAvailabilitySlotsWorkspace embedded key={slotsRefreshKey} />
      ) : (
        <MockDoctorAvailabilityWorkspace
          embedded
          onSlotsGenerated={() => {
            setSlotsRefreshKey((k) => k + 1);
            setActiveTab("slots");
          }}
        />
      )}
    </div>
  );
}

function MockDoctorAvailabilityWorkspace({
  embedded = false,
  onSlotsGenerated,
}: {
  embedded?: boolean;
  onSlotsGenerated?: () => void;
} = {}) {
  const { token } = useAuth();
  const overrideModal = useDisclosure(false);
  const [isGeneratingSlots, setIsGeneratingSlots] = React.useState(false);

  const [savedConfig, setSavedConfig] =
    React.useState<DoctorAvailabilityConfig | null>(null);
  const [draft, setDraft] =
    React.useState<UpdateDoctorAvailabilityRequest | null>(null);

  const [isInitialLoading, setIsInitialLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [isSaving, setIsSaving] = React.useState(false);
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(
    null
  );
  const [validation, setValidation] =
    React.useState<AvailabilityValidationSummary | null>(null);

  const [editingOverride, setEditingOverride] =
    React.useState<DateOverride | null>(null);
  const [newLeaveDate, setNewLeaveDate] = React.useState("");
  const [newLeaveReason, setNewLeaveReason] = React.useState("");
  const [newLeaveError, setNewLeaveError] = React.useState<string | undefined>(
    undefined
  );

  const loadAvailability = React.useCallback(async () => {
    setIsInitialLoading(true);
    setLoadError(null);

    try {
      const response = await doctorAvailabilityService.getAvailability(
        token ?? undefined
      );
      setSavedConfig(response.data);
      setDraft(toDraftRequest(response.data));
      setValidation(null);
    } catch (error) {
      setLoadError(
        error instanceof Error
          ? error.message
          : "Unable to load your availability schedule."
      );
    } finally {
      setIsInitialLoading(false);
    }
  }, [token]);

  React.useEffect(() => {
    let active = true;

    async function hydrateAvailability() {
      try {
        const response = await doctorAvailabilityService.getAvailability(
          token ?? undefined
        );
        if (!active) return;
        setSavedConfig(response.data);
        setDraft(toDraftRequest(response.data));
        setLoadError(null);
      } catch (error) {
        if (!active) return;
        setLoadError(
          error instanceof Error
            ? error.message
            : "Unable to load your availability schedule."
        );
      } finally {
        if (active) setIsInitialLoading(false);
      }
    }

    hydrateAvailability();

    return () => {
      active = false;
    };
  }, [token]);

  const timezoneOptions = React.useMemo<SelectOption[]>(() => {
    const activeTz = draft?.timezone;
    const unique = new Set(
      activeTz ? [activeTz, ...BASE_TIMEZONES] : BASE_TIMEZONES
    );
    return Array.from(unique).map((tz) => ({ label: tz, value: tz }));
  }, [draft?.timezone]);

  const isDirty = React.useMemo(() => {
    if (!savedConfig || !draft) return false;
    return (
      JSON.stringify(toDraftRequest(savedConfig)) !== JSON.stringify(draft)
    );
  }, [draft, savedConfig]);

  const minDate = React.useMemo(
    () => getTodayDateInTimezone(draft?.timezone),
    [draft?.timezone]
  );

  const clearFeedback = () => {
    if (saveError) setSaveError(null);
    if (successMessage) setSuccessMessage(null);
    if (validation) setValidation(null);
  };

  const updateDay = (
    dayKey: DayOfWeek,
    updater: (day: DayAvailability) => DayAvailability
  ) => {
    clearFeedback();
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            weeklySchedule: prev.weeklySchedule.map((day) =>
              day.day === dayKey ? updater(day) : day
            ),
          }
        : prev
    );
  };

  const handleToggleDay = (dayKey: DayOfWeek, enabled: boolean) => {
    updateDay(dayKey, (day) => ({
      ...day,
      enabled,
      workingIntervals:
        enabled && day.workingIntervals.length === 0
          ? [
              {
                id: createIntervalId(`${dayKey}_shift`),
                startTime: "09:00",
                endTime: "17:00",
              },
            ]
          : day.workingIntervals,
    }));
  };

  const handleCopyMondayToWeekdays = () => {
    if (!draft) return;
    const monday = draft.weeklySchedule.find((d) => d.day === "monday");
    if (!monday) return;

    clearFeedback();
    const weekdays = new Set<DayOfWeek>([
      "tuesday",
      "wednesday",
      "thursday",
      "friday",
    ]);

    setDraft((prev) =>
      prev
        ? {
            ...prev,
            weeklySchedule: prev.weeklySchedule.map((day) => {
              if (!weekdays.has(day.day)) return day;
              return {
                day: day.day,
                enabled: monday.enabled,
                workingIntervals: monday.workingIntervals.map((item, idx) => ({
                  ...item,
                  id: createIntervalId(`${day.day}_shift_${idx}`),
                })),
                breaks: monday.breaks.map((item, idx) => ({
                  ...item,
                  id: createIntervalId(`${day.day}_break_${idx}`),
                })),
              };
            }),
          }
        : prev
    );
  };

  const handleSaveOverride = (override: DateOverride) => {
    clearFeedback();
    setDraft((prev) => {
      if (!prev) return prev;
      const remaining = prev.dateOverrides.filter(
        (item) => item.id !== override.id
      );
      return {
        ...prev,
        dateOverrides: [...remaining, override].sort((a, b) =>
          a.date.localeCompare(b.date)
        ),
      };
    });
  };

  const handleRemoveOverride = (overrideId: string) => {
    clearFeedback();
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            dateOverrides: prev.dateOverrides.filter(
              (item) => item.id !== overrideId
            ),
          }
        : prev
    );
  };

  const handleAddUnavailableDate = () => {
    if (!draft) return;
    const error = validateUnavailableDateInput(
      newLeaveDate,
      draft.unavailableDates,
      draft.dateOverrides,
      draft.timezone
    );
    if (error) {
      setNewLeaveError(error);
      return;
    }

    clearFeedback();
    const entry: UnavailableDateEntry = {
      id: createIntervalId("leave"),
      date: newLeaveDate.trim(),
      reason: newLeaveReason.trim() || undefined,
    };

    setDraft((prev) =>
      prev
        ? {
            ...prev,
            unavailableDates: [...prev.unavailableDates, entry].sort((a, b) =>
              a.date.localeCompare(b.date)
            ),
          }
        : prev
    );
    setNewLeaveDate("");
    setNewLeaveReason("");
    setNewLeaveError(undefined);
  };

  const handleRemoveUnavailableDate = (entryId: string) => {
    clearFeedback();
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            unavailableDates: prev.unavailableDates.filter(
              (item) => item.id !== entryId
            ),
          }
        : prev
    );
  };

  const handleReset = () => {
    if (!savedConfig) return;
    setDraft(toDraftRequest(savedConfig));
    setValidation(null);
    setSaveError(null);
    setSuccessMessage(null);
    setNewLeaveError(undefined);
  };

  const handleSave = async () => {
    if (!draft) return;
    setSaveError(null);
    setSuccessMessage(null);

    const summary = validateDoctorAvailability(draft);
    setValidation(summary);
    if (!summary.isValid) {
      setSaveError(
        summary.summaryMessages[0] ||
          "Please resolve the highlighted schedule errors before saving."
      );
      return;
    }

    setIsSaving(true);
    try {
      const response = await doctorAvailabilityService.saveAvailability(
        draft,
        token ?? undefined
      );
      setSavedConfig(response.data);
      setDraft(toDraftRequest(response.data));
      setValidation(null);
      setSuccessMessage(
        response.message || "Your consultation availability has been saved."
      );
    } catch (error) {
      setSaveError(
        error instanceof Error
          ? error.message
          : "Unable to save availability changes right now."
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveAndGenerate = async () => {
    if (!draft) return;
    setSaveError(null);
    setSuccessMessage(null);

    const summary = validateDoctorAvailability(draft);
    setValidation(summary);
    if (!summary.isValid) {
      setSaveError(
        summary.summaryMessages[0] ||
          "Please resolve the highlighted schedule errors before generating slots."
      );
      return;
    }

    setIsGeneratingSlots(true);
    try {
      const saveRes = await doctorAvailabilityService.saveAvailability(
        draft,
        token ?? undefined
      );
      setSavedConfig(saveRes.data);
      setDraft(toDraftRequest(saveRes.data));
      setValidation(null);

      if (doctorAvailabilityService.generateSlots) {
        const genRes = await doctorAvailabilityService.generateSlots(
          14,
          undefined,
          token ?? undefined
        );
        setSuccessMessage(
          genRes.message ||
            `Saved schedule and created ${genRes.data.createdCount} bookable slot(s).`
        );
        if (onSlotsGenerated && genRes.data.createdCount > 0) {
          onSlotsGenerated();
        }
      }
    } catch (error) {
      setSaveError(
        error instanceof Error
          ? error.message
          : "Unable to save schedule and generate slots."
      );
    } finally {
      setIsGeneratingSlots(false);
    }
  };

  if (isInitialLoading) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Availability"
          description="Set consultation hours, slot durations, and leave dates."
        />
        <Card className="flex flex-col items-center justify-center gap-3 py-14 text-center">
          <Loader2
            className="h-6 w-6 animate-spin text-sky-600"
            aria-hidden="true"
          />
          <p className="text-sm font-medium text-slate-700">
            Loading your weekly consultation schedule...
          </p>
        </Card>
      </div>
    );
  }

  if (loadError || !draft) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Availability"
          description="Set consultation hours, slot durations, and leave dates."
        />
        <Alert variant="error" title="Could not load availability">
          <div className="space-y-3">
            <p>{loadError || "Availability configuration could not be loaded."}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={loadAvailability}
            >
              Retry
            </Button>
          </div>
        </Alert>
      </div>
    );
  }

  const activeDaysCount = draft.weeklySchedule.filter((d) => d.enabled).length;

  return (
    <div className="space-y-6">
      {!embedded && (
        <PageHeader
          title="Availability"
          description="Configure your weekly clinic hours, break intervals, slot duration, and date exceptions."
          actions={
            <>
              {isDirty && <Badge variant="primary">Unsaved changes</Badge>}
              <Link
                href={DOCTOR_ROUTES.dashboard}
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back to Dashboard
              </Link>
            </>
          }
        />
      )}

      {env.useMockAuth && (
        <Alert variant="info" title="Mock Persistence Active">
          Schedule updates are stored locally in browser storage via{" "}
          <code className="rounded bg-sky-100/80 px-1 py-0.5 font-mono text-xs">
            doctorAvailabilityService
          </code>{" "}
          until Member 3&apos;s scheduling APIs are connected.
        </Alert>
      )}

      {saveError && (
        <Alert variant="error" title="Unable to save schedule">
          {saveError}
        </Alert>
      )}

      {successMessage && (
        <Alert variant="success" title="Schedule saved">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            {successMessage}
          </span>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Slot &amp; Timezone Settings</CardTitle>
            <CardDescription>
              Define the default appointment duration and clinic timezone used to
              generate bookable slots.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="teal">{activeDaysCount} active days</Badge>
            <Badge variant="neutral">
              {draft.dateOverrides.length} overrides
            </Badge>
            <Badge variant="neutral">
              {draft.unavailableDates.length} leave dates
            </Badge>
          </div>
        </CardHeader>

        <CardContent>
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Appointment Slot Duration"
              name="slotDurationMinutes"
              value={String(draft.slotDurationMinutes)}
              options={SLOT_DURATION_OPTIONS}
              error={validation?.slotDurationError}
              disabled={isSaving}
              onChange={(e) => {
                clearFeedback();
                const parsed = Number(e.target.value) as SlotDurationMinutes;
                setDraft((prev) =>
                  prev ? { ...prev, slotDurationMinutes: parsed } : prev
                );
              }}
            />

            <Select
              label="Clinic Timezone"
              name="timezone"
              value={draft.timezone}
              options={timezoneOptions}
              error={validation?.timezoneError}
              disabled={isSaving}
              onChange={(e) => {
                clearFeedback();
                setDraft((prev) =>
                  prev ? { ...prev, timezone: e.target.value } : prev
                );
              }}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Weekly Working Hours</CardTitle>
            <CardDescription>
              Enable working days, add multiple shifts if needed, and define
              break intervals within each shift.
            </CardDescription>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            leftIcon={<Copy className="h-3.5 w-3.5" />}
            disabled={isSaving}
            onClick={handleCopyMondayToWeekdays}
          >
            Copy Monday to Weekdays
          </Button>
        </CardHeader>

        <CardContent className="divide-y divide-slate-100">
          {DAYS_OF_WEEK.map(({ key, label }) => {
            const dayConfig = draft.weeklySchedule.find((d) => d.day === key);
            if (!dayConfig) return null;

            const dayError = validation?.dayErrors[key];

            return (
              <div
                key={key}
                className="grid gap-4 py-4 first:pt-0 last:pb-0 lg:grid-cols-12 lg:items-start"
              >
                <div className="flex items-center justify-between lg:col-span-3 lg:pt-1.5">
                  <Checkbox
                    label={label}
                    checked={dayConfig.enabled}
                    disabled={isSaving}
                    onChange={(e) => handleToggleDay(key, e.target.checked)}
                  />
                  {!dayConfig.enabled && (
                    <Badge variant="neutral">Day Off</Badge>
                  )}
                </div>

                {dayConfig.enabled ? (
                  <div className="space-y-4 lg:col-span-9">
                    {dayError?.dayError && (
                      <p className="text-xs font-medium text-rose-600">
                        {dayError.dayError}
                      </p>
                    )}

                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                          Working Shifts
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={isSaving}
                          leftIcon={<Plus className="h-3.5 w-3.5" />}
                          onClick={() =>
                            updateDay(key, (d) => ({
                              ...d,
                              workingIntervals: [
                                ...d.workingIntervals,
                                {
                                  id: createIntervalId(`${key}_shift`),
                                  startTime: "18:00",
                                  endTime: "20:00",
                                },
                              ],
                            }))
                          }
                        >
                          Add Shift
                        </Button>
                      </div>

                      <div className="space-y-2">
                        {dayConfig.workingIntervals.map((interval, idx) => (
                          <IntervalEditorRow
                            key={interval.id}
                            interval={interval}
                            labelPrefix={`${label} shift ${idx + 1}`}
                            canRemove={dayConfig.workingIntervals.length > 1}
                            disabled={isSaving}
                            error={dayError?.intervalErrors[interval.id]}
                            onChange={(updated: TimeInterval) =>
                              updateDay(key, (d) => ({
                                ...d,
                                workingIntervals: d.workingIntervals.map(
                                  (item) =>
                                    item.id === interval.id ? updated : item
                                ),
                              }))
                            }
                            onRemove={() =>
                              updateDay(key, (d) => ({
                                ...d,
                                workingIntervals: d.workingIntervals.filter(
                                  (item) => item.id !== interval.id
                                ),
                              }))
                            }
                          />
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2.5 rounded-xl border border-slate-100 bg-slate-50/60 p-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                          Break Intervals
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={isSaving}
                          leftIcon={<Plus className="h-3.5 w-3.5" />}
                          onClick={() =>
                            updateDay(key, (d) => ({
                              ...d,
                              breaks: [
                                ...d.breaks,
                                {
                                  id: createIntervalId(`${key}_break`),
                                  startTime: "13:00",
                                  endTime: "14:00",
                                },
                              ],
                            }))
                          }
                        >
                          Add Break
                        </Button>
                      </div>

                      {dayConfig.breaks.length === 0 ? (
                        <p className="text-xs text-slate-500">
                          No breaks configured for {label}.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {dayConfig.breaks.map((brk, idx) => (
                            <IntervalEditorRow
                              key={brk.id}
                              interval={brk}
                              labelPrefix={`${label} break ${idx + 1}`}
                              disabled={isSaving}
                              error={dayError?.breakErrors[brk.id]}
                              onChange={(updated: TimeInterval) =>
                                updateDay(key, (d) => ({
                                  ...d,
                                  breaks: d.breaks.map((item) =>
                                    item.id === brk.id ? updated : item
                                  ),
                                }))
                              }
                              onRemove={() =>
                                updateDay(key, (d) => ({
                                  ...d,
                                  breaks: d.breaks.filter(
                                    (item) => item.id !== brk.id
                                  ),
                                }))
                              }
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="lg:col-span-9 lg:pt-1.5">
                    <p className="text-sm text-slate-400">
                      Unavailable for standard weekly appointments.
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Date-Specific Schedule Overrides</CardTitle>
              <CardDescription>
                Customize consultation hours for specific upcoming dates.
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isSaving}
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => {
                setEditingOverride(null);
                overrideModal.open();
              }}
            >
              Add Override
            </Button>
          </CardHeader>

          <CardContent className="space-y-3">
            {draft.dateOverrides.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-7 text-center">
                <p className="text-sm font-medium text-slate-700">
                  No date overrides configured
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Add an override to offer extra shifts or shorter hours on a
                  specific date.
                </p>
              </div>
            ) : (
              draft.dateOverrides.map((ovr) => {
                const ovrErr = validation?.overrideErrors[ovr.id];
                return (
                  <div
                    key={ovr.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-semibold text-slate-900">
                          {ovr.date}
                        </span>
                        {ovr.reason && (
                          <Badge variant="teal">{ovr.reason}</Badge>
                        )}
                      </div>
                      <p className="text-xs text-slate-600">
                        Shifts:{" "}
                        {ovr.workingIntervals
                          .map((w) => `${w.startTime}–${w.endTime}`)
                          .join(", ")}
                      </p>
                      {ovr.breaks.length > 0 && (
                        <p className="text-xs text-slate-500">
                          Breaks:{" "}
                          {ovr.breaks
                            .map((b) => `${b.startTime}–${b.endTime}`)
                            .join(", ")}
                        </p>
                      )}
                      {ovrErr?.dateError && (
                        <p className="text-xs font-medium text-rose-600">
                          {ovrErr.dateError}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={isSaving}
                        aria-label={`Edit override ${ovr.date}`}
                        onClick={() => {
                          setEditingOverride(ovr);
                          overrideModal.open();
                        }}
                      >
                        <Edit3 className="h-4 w-4" aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={isSaving}
                        aria-label={`Remove override ${ovr.date}`}
                        className="text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        onClick={() => handleRemoveOverride(ovr.id)}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Leave &amp; Unavailable Dates</CardTitle>
              <CardDescription>
                Block full calendar days for leave, conferences, or holidays.
              </CardDescription>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="grid gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 sm:grid-cols-12 sm:items-end">
              <Input
                label="Leave Date"
                type="date"
                min={minDate}
                value={newLeaveDate}
                onChange={(e) => {
                  setNewLeaveDate(e.target.value);
                  setNewLeaveError(undefined);
                }}
                error={newLeaveError}
                disabled={isSaving}
                wrapperClassName="sm:col-span-5"
              />
              <Input
                label="Reason (Optional)"
                value={newLeaveReason}
                onChange={(e) => setNewLeaveReason(e.target.value)}
                placeholder="e.g., Medical conference"
                disabled={isSaving}
                wrapperClassName="sm:col-span-5"
              />
              <div className="sm:col-span-2">
                <Button
                  type="button"
                  variant="secondary"
                  className="w-full"
                  disabled={isSaving}
                  onClick={handleAddUnavailableDate}
                >
                  Add
                </Button>
              </div>
            </div>

            {draft.unavailableDates.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-7 text-center">
                <CalendarOff
                  className="mx-auto h-5 w-5 text-slate-400"
                  aria-hidden="true"
                />
                <p className="mt-2 text-sm font-medium text-slate-700">
                  No leave dates added
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Block dates above when you are unavailable for appointments.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {draft.unavailableDates.map((entry) => {
                  const entryErr = validation?.unavailableErrors[entry.id];
                  return (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-semibold text-slate-900">
                            {entry.date}
                          </span>
                          <Badge variant="danger">Unavailable</Badge>
                        </div>
                        {entry.reason && (
                          <p className="mt-0.5 truncate text-xs text-slate-500">
                            {entry.reason}
                          </p>
                        )}
                        {entryErr && (
                          <p className="mt-0.5 text-xs font-medium text-rose-600">
                            {entryErr}
                          </p>
                        )}
                      </div>

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={isSaving}
                        aria-label={`Remove leave date ${entry.date}`}
                        className="shrink-0 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        onClick={() => handleRemoveUnavailableDate(entry.id)}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <SlotPreviewCard config={draft} />

      <Card padding="sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-500">
            {savedConfig?.updatedAt
              ? `Last saved: ${new Date(savedConfig.updatedAt).toLocaleString()}`
              : "Schedule changes are validated before saving."}
          </p>

          <div className="flex flex-wrap items-center justify-end gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={handleReset}
              disabled={!isDirty || isSaving || isGeneratingSlots}
            >
              Reset Changes
            </Button>
            {!env.useMockAuth && doctorAvailabilityService.generateSlots && (
              <Button
                type="button"
                variant="secondary"
                isLoading={isGeneratingSlots}
                disabled={isSaving}
                onClick={handleSaveAndGenerate}
              >
                Save &amp; Publish 14-Day Slots
              </Button>
            )}
            <Button
              type="button"
              variant="primary"
              isLoading={isSaving}
              disabled={!isDirty || isGeneratingSlots}
              onClick={handleSave}
            >
              Save Changes
            </Button>
          </div>
        </div>
      </Card>

      {overrideModal.isOpen && (
        <DateOverrideModal
          key={editingOverride?.id ?? "new-override"}
          isOpen={overrideModal.isOpen}
          initialOverride={editingOverride}
          existingOverrides={draft.dateOverrides}
          unavailableDates={draft.unavailableDates}
          timezone={draft.timezone}
          onClose={overrideModal.close}
          onSave={handleSaveOverride}
        />
      )}
    </div>
  );
}
