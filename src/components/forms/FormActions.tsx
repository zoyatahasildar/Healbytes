import * as React from "react";
import { cn } from "@/lib/cn";

export interface FormActionsProps {
  className?: string;
  children: React.ReactNode;
}

export function FormActions({ className, children }: FormActionsProps) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-5",
        className
      )}
    >
      {children}
    </div>
  );
}
