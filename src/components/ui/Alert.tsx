import * as React from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
} from "lucide-react";
import { cn } from "@/lib/cn";

export type AlertVariant = "info" | "success" | "warning" | "error";

export interface AlertProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: AlertVariant;
  title?: string;
}

const variantStyles: Record<
  AlertVariant,
  { container: string; icon: string; title: string }
> = {
  info: {
    container: "border-sky-200 bg-sky-50/70 text-sky-900",
    icon: "text-sky-600",
    title: "text-sky-950",
  },
  success: {
    container: "border-teal-200 bg-teal-50/80 text-teal-900",
    icon: "text-teal-600",
    title: "text-teal-950",
  },
  warning: {
    container: "border-amber-200 bg-amber-50/80 text-amber-900",
    icon: "text-amber-600",
    title: "text-amber-950",
  },
  error: {
    container: "border-rose-200 bg-rose-50/80 text-rose-900",
    icon: "text-rose-600",
    title: "text-rose-950",
  },
};

const variantIcons = {
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  error: AlertCircle,
};

export function Alert({
  variant = "info",
  title,
  className,
  children,
  ...props
}: AlertProps) {
  const styles = variantStyles[variant];
  const Icon = variantIcons[variant];

  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-3 rounded-xl border px-3.5 py-3 text-sm",
        styles.container,
        className
      )}
      {...props}
    >
      <Icon
        className={cn("mt-0.5 h-4 w-4 shrink-0", styles.icon)}
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1 space-y-0.5">
        {title && (
          <p className={cn("text-sm font-semibold", styles.title)}>{title}</p>
        )}
        <div className="text-xs leading-relaxed sm:text-sm">{children}</div>
      </div>
    </div>
  );
}
