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
    <Card padding="md" className="flex items-start justify-between gap-4">
      <div className="min-w-0 space-y-1">
        <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
          {label}
        </p>
        <p className="text-2xl font-semibold tracking-tight text-slate-900">
          {value}
        </p>
        {helperText && (
          <p className="text-xs text-slate-500">{helperText}</p>
        )}
      </div>

      <div
        className={cn(
          "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border",
          accent === "teal"
            ? "border-teal-100 bg-teal-50 text-teal-600"
            : "border-sky-100 bg-sky-50 text-sky-600"
        )}
      >
        <Icon className="h-5 w-5" aria-hidden="true" />
      </div>
    </Card>
  );
}
