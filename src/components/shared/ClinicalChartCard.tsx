import * as React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { cn } from "@/lib/cn";

export interface ChartBreakdownItem {
  label: string;
  value: number;
  tone: "sky" | "teal" | "amber" | "slate" | "rose";
  sublabel?: string;
}

export interface ClinicalBreakdownCardProps {
  title: string;
  description?: string;
  totalLabel: string;
  totalValue: string | number;
  items: ChartBreakdownItem[];
  badge?: React.ReactNode;
  className?: string;
}

const barToneClasses: Record<ChartBreakdownItem["tone"], string> = {
  sky: "bg-gradient-to-r from-sky-500 to-sky-400",
  teal: "bg-gradient-to-r from-teal-500 to-emerald-400",
  amber: "bg-gradient-to-r from-amber-500 to-amber-400",
  slate: "bg-gradient-to-r from-slate-500 to-slate-400",
  rose: "bg-gradient-to-r from-rose-500 to-rose-400",
};

const dotToneClasses: Record<ChartBreakdownItem["tone"], string> = {
  sky: "bg-sky-500",
  teal: "bg-teal-500",
  amber: "bg-amber-500",
  slate: "bg-slate-400",
  rose: "bg-rose-500",
};

export function ClinicalBreakdownCard({
  title,
  description,
  totalLabel,
  totalValue,
  items,
  badge,
  className,
}: ClinicalBreakdownCardProps) {
  const sum = items.reduce((acc, item) => acc + Math.max(0, item.value), 0);

  return (
    <Card className={cn("overflow-hidden", className)}>
      <CardHeader>
        <div>
          <CardTitle>{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
        {badge}
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="flex items-baseline justify-between rounded-xl border border-slate-200/80 bg-gradient-to-r from-sky-50/60 via-white to-teal-50/50 px-4 py-3">
          <span className="text-xs font-medium tracking-wide text-slate-500 uppercase">
            {totalLabel}
          </span>
          <span className="text-xl font-bold tracking-tight text-slate-900">
            {totalValue}
          </span>
        </div>

        {/* Stacked proportional bar */}
        <div
          aria-label={`${title} proportional chart`}
          className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100 p-0.5"
        >
          {sum === 0 ? (
            <div className="h-full w-full rounded-full bg-slate-200/70" />
          ) : (
            items.map((item) => {
              const pct = (Math.max(0, item.value) / sum) * 100;
              if (pct <= 0) return null;
              return (
                <div
                  key={item.label}
                  style={{ width: `${pct}%` }}
                  title={`${item.label}: ${item.value}`}
                  className={cn(
                    "h-full first:rounded-l-full last:rounded-r-full transition-all duration-300",
                    barToneClasses[item.tone]
                  )}
                />
              );
            })
          )}
        </div>

        {/* Individual metric rows */}
        <div className="grid gap-2.5 sm:grid-cols-2">
          {items.map((item) => {
            const pct = sum > 0 ? Math.round((Math.max(0, item.value) / sum) * 100) : 0;
            return (
              <div
                key={item.label}
                className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className={cn(
                      "h-2.5 w-2.5 shrink-0 rounded-full",
                      dotToneClasses[item.tone]
                    )}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-800">
                      {item.label}
                    </p>
                    {item.sublabel && (
                      <p className="truncate text-[11px] text-slate-500">
                        {item.sublabel}
                      </p>
                    )}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <span className="text-sm font-semibold text-slate-900">
                    {item.value}
                  </span>
                  <span className="ml-1.5 text-[11px] text-slate-400">
                    ({pct}%)
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
