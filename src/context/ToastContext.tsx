"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Info,
  X,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/cn";

export type ToastVariant = "success" | "info" | "warning" | "error";

export interface ToastInput {
  title: string;
  message: string;
  variant?: ToastVariant;
  href?: string;
  dedupKey?: string;
  durationMs?: number;
}

export interface ToastItem extends ToastInput {
  id: string;
  variant: ToastVariant;
  createdAt: number;
}

export interface ToastContextValue {
  toasts: ToastItem[];
  showToast: (toast: ToastInput) => void;
  dismissToast: (id: string) => void;
}

const DEFAULT_DURATION_MS = 6000;
const MAX_VISIBLE_TOASTS = 4;

export const ToastContext = React.createContext<ToastContextValue | null>(null);

const NOOP_TOAST_CONTEXT: ToastContextValue = {
  toasts: [],
  showToast: () => undefined,
  dismissToast: () => undefined,
};

export function useToast(): ToastContextValue {
  return React.useContext(ToastContext) ?? NOOP_TOAST_CONTEXT;
}

function getToastStyles(variant: ToastVariant): {
  container: string;
  iconBg: string;
  Icon: React.ComponentType<{ className?: string }>;
} {
  switch (variant) {
    case "success":
      return {
        container: "border-teal-200/90 bg-white/95 text-slate-900",
        iconBg: "bg-teal-50 text-teal-600",
        Icon: CheckCircle2,
      };
    case "warning":
      return {
        container: "border-amber-200/90 bg-white/95 text-slate-900",
        iconBg: "bg-amber-50 text-amber-600",
        Icon: AlertTriangle,
      };
    case "error":
      return {
        container: "border-rose-200/90 bg-white/95 text-slate-900",
        iconBg: "bg-rose-50 text-rose-600",
        Icon: XCircle,
      };
    case "info":
    default:
      return {
        container: "border-sky-200/90 bg-white/95 text-slate-900",
        iconBg: "bg-sky-50 text-sky-600",
        Icon: Bell,
      };
  }
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [toasts, setToasts] = React.useState<ToastItem[]>([]);
  const timersRef = React.useRef<Map<string, number>>(new Map());
  const recentDedupRef = React.useRef<Map<string, number>>(new Map());

  const dismissToast = React.useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = React.useCallback(
    (input: ToastInput) => {
      const now = Date.now();
      if (input.dedupKey) {
        const lastSeen = recentDedupRef.current.get(input.dedupKey);
        if (lastSeen !== undefined && now - lastSeen < 15_000) {
          return;
        }
        recentDedupRef.current.set(input.dedupKey, now);
        if (recentDedupRef.current.size > 100) {
          for (const [k, ts] of recentDedupRef.current.entries()) {
            if (now - ts > 60_000) recentDedupRef.current.delete(k);
          }
        }
      }

      const id = `toast_${now}_${Math.random().toString(36).slice(2, 7)}`;
      const item: ToastItem = {
        ...input,
        id,
        variant: input.variant ?? "info",
        createdAt: now,
      };

      setToasts((prev) => {
        const next = [item, ...prev];
        return next.slice(0, MAX_VISIBLE_TOASTS);
      });

      const duration = input.durationMs ?? DEFAULT_DURATION_MS;
      if (duration > 0 && typeof window !== "undefined") {
        const timer = window.setTimeout(() => {
          dismissToast(id);
        }, duration);
        timersRef.current.set(id, timer);
      }
    },
    [dismissToast]
  );

  React.useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timer of timers.values()) {
        window.clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  const value = React.useMemo<ToastContextValue>(
    () => ({ toasts, showToast, dismissToast }),
    [toasts, showToast, dismissToast]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          aria-label="Real-time notifications"
          className="pointer-events-none fixed top-4 right-4 left-4 z-50 flex flex-col gap-2.5 sm:left-auto sm:w-96"
        >
          {toasts.map((toast) => {
            const { container, iconBg, Icon } = getToastStyles(toast.variant);
            const isClickable = Boolean(toast.href);

            return (
              <div
                key={toast.id}
                role="status"
                className={cn(
                  "pointer-events-auto flex items-start gap-3 rounded-xl border p-3.5 shadow-lg backdrop-blur-md transition-all",
                  container,
                  isClickable ? "cursor-pointer hover:border-sky-300" : ""
                )}
                onClick={() => {
                  if (toast.href) {
                    dismissToast(toast.id);
                    router.push(toast.href);
                  }
                }}
              >
                <span
                  className={cn(
                    "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                    iconBg
                  )}
                >
                  {toast.variant === "info" && !toast.href ? (
                    <Info className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  )}
                </span>

                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-slate-900">
                    {toast.title}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">
                    {toast.message}
                  </p>
                  {toast.href && (
                    <p className="mt-1 text-[11px] font-medium text-sky-700">
                      Click to open
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  aria-label="Dismiss notification"
                  onClick={(e) => {
                    e.stopPropagation();
                    dismissToast(toast.id);
                  }}
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </ToastContext.Provider>
  );
}
