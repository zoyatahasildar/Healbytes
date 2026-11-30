"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { DOCTOR_ROUTES } from "@/constants";
import { DoctorShell } from "./DoctorShell";

const STANDALONE_ROUTES = new Set<string>([
  DOCTOR_ROUTES.login,
  DOCTOR_ROUTES.register,
  DOCTOR_ROUTES.forgotPassword,
  DOCTOR_ROUTES.profileSetup,
]);

/**
 * Always renders `{children}` so Next.js route segment validation boundaries
 * stay mounted. Route-level authentication gating is enforced by
 * `<ProtectedDoctorRoute>` inside each protected page.
 */
export function DoctorRouteLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  if (STANDALONE_ROUTES.has(pathname)) {
    return <>{children}</>;
  }

  return <DoctorShell>{children}</DoctorShell>;
}
