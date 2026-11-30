import * as React from "react";
import { cn } from "@/lib/cn";

export interface FormSectionProps {
  title: string;
  description?: string;
  className?: string;
  children: React.ReactNode;
}

export function FormSection({
  title,
  description,
  className,
  children,
}: FormSectionProps) {
  return (
    <section
      className={cn(
        "grid gap-5 border-b border-slate-100 pb-6 last:border-b-0 last:pb-0 lg:grid-cols-12",
        className
      )}
    >
      <div className="lg:col-span-4">
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        {description && (
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            {description}
          </p>
        )}
      </div>
      <div className="space-y-4 lg:col-span-8">{children}</div>
    </section>
  );
}
