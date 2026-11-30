"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2, ShieldCheck } from "lucide-react";
import { DOCTOR_ROUTES } from "@/constants";
import { useAuth } from "@/hooks";

export interface ProtectedDoctorRouteProps {
  children: React.ReactNode;
  requireCompletedProfile?: boolean;
}

export function ProtectedDoctorRoute({
  children,
  requireCompletedProfile = true,
}: ProtectedDoctorRouteProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { isAuthenticated, isLoading, requiresProfileSetup } = useAuth();

  React.useEffect(() => {
    if (isLoading) return;

    if (!isAuthenticated) {
      const redirectParam = pathname
        ? `?redirect=${encodeURIComponent(pathname)}`
        : "";
      router.replace(`${DOCTOR_ROUTES.login}${redirectParam}`);
      return;
    }

    if (requireCompletedProfile && requiresProfileSetup) {
      router.replace(DOCTOR_ROUTES.profileSetup);
    }
  }, [
    isAuthenticated,
    isLoading,
    pathname,
    requireCompletedProfile,
    requiresProfileSetup,
    router,
  ]);

  if (
    isLoading ||
    !isAuthenticated ||
    (requireCompletedProfile && requiresProfileSetup)
  ) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-center">
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-slate-200 bg-white px-8 py-7 shadow-xs">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-slate-900">
              {isLoading
                ? "Verifying clinical session..."
                : !isAuthenticated
                  ? "Redirecting to Doctor Sign In..."
                  : "Redirecting to Profile Setup..."}
            </p>
            <p className="flex items-center justify-center gap-1.5 text-xs text-slate-500">
              <ShieldCheck
                className="h-3.5 w-3.5 text-teal-600"
                aria-hidden="true"
              />
              Protected HealBytes Doctor Workspace
            </p>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
