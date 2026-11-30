"use client";

import { Trash2 } from "lucide-react";
import { cn } from "@/lib/cn";
import type { TimeInterval } from "@/types";
import { Button } from "@/components/ui";

export interface IntervalEditorRowProps {
  interval: TimeInterval;
  labelPrefix: string;
  error?: string;
  canRemove?: boolean;
  disabled?: boolean;
  onChange: (updated: TimeInterval) => void;
  onRemove: () => void;
}

export function IntervalEditorRow({
  interval,
  labelPrefix,
  error,
  canRemove = true,
  disabled = false,
  onChange,
  onRemove,
}: IntervalEditorRowProps) {
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <label className="sr-only" htmlFor={`${interval.id}-start`}>
            {labelPrefix} start time
          </label>
          <input
            id={`${interval.id}-start`}
            type="time"
            value={interval.startTime}
            disabled={disabled}
            onChange={(e) =>
              onChange({ ...interval, startTime: e.target.value })
            }
            className={cn(
              "h-9 w-full min-w-[115px] rounded-lg border bg-white px-2.5 text-sm text-slate-900",
              "focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 focus:outline-none",
              "disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500",
              error ? "border-rose-400" : "border-slate-200 hover:border-slate-300"
            )}
          />

          <span className="text-xs font-medium text-slate-400">to</span>

          <label className="sr-only" htmlFor={`${interval.id}-end`}>
            {labelPrefix} end time
          </label>
          <input
            id={`${interval.id}-end`}
            type="time"
            value={interval.endTime}
            disabled={disabled}
            onChange={(e) => onChange({ ...interval, endTime: e.target.value })}
            className={cn(
              "h-9 w-full min-w-[115px] rounded-lg border bg-white px-2.5 text-sm text-slate-900",
              "focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 focus:outline-none",
              "disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500",
              error ? "border-rose-400" : "border-slate-200 hover:border-slate-300"
            )}
          />
        </div>

        {canRemove && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={disabled}
            onClick={onRemove}
            aria-label={`Remove ${labelPrefix}`}
            className="h-9 w-9 shrink-0 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </Button>
        )}
      </div>

      {error && <p className="text-xs font-medium text-rose-600">{error}</p>}
    </div>
  );
}
