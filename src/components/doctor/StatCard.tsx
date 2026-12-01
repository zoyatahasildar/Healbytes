import type { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui";
import { cn } from "@/lib/cn";

export interface StatCardProps {
  label: string;
  value: string | number;
  helperText?: string;
  icon: LucideIcon;
  accent?: "blue" | "teal";
}

export function StatCard({
  label,
  value,
  helperText,
  icon: Icon,
  accent = "blue",
}: StatCardProps) {
  return (
    <Card
      padding="md"
      className="hb-interactive-card flex items-start justify-between gap-4 border-slate-200/85 bg-gradient-to-br from-white via-white to-slate-50/70 hover:border-sky-200"
    >
      <div className="min-w-0 space-y-1">
        <p className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
          {label}
        </p>
        <p className="text-2xl font-bold tracking-tight text-slate-900">
          {value}
        </p>
        {helperText && (
          <p className="text-xs text-slate-500">{helperText}</p>
        )}
      </div>

      <div
        className={cn(
          "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border shadow-2xs",
          accent === "teal"
            ? "border-teal-100 bg-gradient-to-br from-teal-50 to-emerald-50/70 text-teal-600"
            : "border-sky-100 bg-gradient-to-br from-sky-50 to-cyan-50/70 text-sky-600"
        )}
      >
        <Icon className="h-5 w-5" aria-hidden="true" />
      </div>
    </Card>
  );
}
