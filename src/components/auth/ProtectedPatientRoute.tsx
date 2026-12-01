"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2, ShieldCheck } from "lucide-react";
import { PATIENT_ROUTES, resolveSafePatientRedirect } from "@/constants";
import { usePatientAuth } from "@/hooks";

export interface ProtectedPatientRouteProps {
  children: React.ReactNode;
}

export function ProtectedPatientRoute({
  children,
}: ProtectedPatientRouteProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { isAuthenticated, isLoading, user, profile } = usePatientAuth();

  const isPatientAuthorized =
    isAuthenticated &&
    user?.role === "PATIENT" &&
    user.isActive === true &&
    Boolean(profile);

  React.useEffect(() => {
    if (isLoading || isPatientAuthorized) return;
    if (
      pathname === PATIENT_ROUTES.login ||
      pathname === PATIENT_ROUTES.register ||
      pathname === PATIENT_ROUTES.forgotPassword
    ) {
      return;
    }

    const currentSearch =
      typeof window !== "undefined" ? window.location.search : "";
    const requestedDestination = pathname
      ? `${pathname}${currentSearch}`
      : undefined;
    const safeDestination = resolveSafePatientRedirect(requestedDestination);

    const loginUrl =
      safeDestination !== PATIENT_ROUTES.dashboard
        ? `${PATIENT_ROUTES.login}?redirect=${encodeURIComponent(safeDestination)}`
        : PATIENT_ROUTES.login;

    router.replace(loginUrl);
  }, [isLoading, isPatientAuthorized, pathname, router]);

  if (isLoading || !isPatientAuthorized) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-center">
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-slate-200 bg-white px-8 py-7 shadow-xs">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-slate-900">
              {isLoading
                ? "Verifying patient session..."
                : "Redirecting to Patient Sign In..."}
            </p>
            <p className="flex items-center justify-center gap-1.5 text-xs text-slate-500">
              <ShieldCheck
                className="h-3.5 w-3.5 text-teal-600"
                aria-hidden="true"
              />
              Protected HealBytes Patient Portal
            </p>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
