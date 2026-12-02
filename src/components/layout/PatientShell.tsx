"use client";

import * as React from "react";
import { PortalNotificationsProvider } from "@/context";
import { useDisclosure, usePatientAuth } from "@/hooks";
import { PatientHeader } from "./PatientHeader";
import { PatientSidebar } from "./PatientSidebar";

export interface PatientShellProps {
  children: React.ReactNode;
}

export function PatientShell({ children }: PatientShellProps) {
  const mobileMenu = useDisclosure(false);
  const mobileMenuButtonRef = React.useRef<HTMLButtonElement>(null);
  const { isAuthenticated, isLoading, user, profile, accessToken } =
    usePatientAuth();

  if (
    isLoading ||
    !isAuthenticated ||
    user?.role !== "PATIENT" ||
    !profile
  ) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900">{children}</div>
    );
  }

  return (
    <PortalNotificationsProvider portal="patient" token={accessToken}>
      <div className="hb-clinical-mesh min-h-screen text-slate-900">
        <PatientSidebar
          isMobileOpen={mobileMenu.isOpen}
          onCloseMobile={mobileMenu.close}
          returnFocusRef={mobileMenuButtonRef}
        />

        <div className="flex min-h-screen min-w-0 flex-col lg:pl-64">
          <PatientHeader
            onOpenMobileMenu={mobileMenu.open}
            isMobileMenuOpen={mobileMenu.isOpen}
            mobileMenuButtonRef={mobileMenuButtonRef}
          />

          <main className="min-w-0 flex-1 overflow-x-clip px-4 py-6 sm:px-6 lg:px-8">
            <div className="mx-auto w-full max-w-7xl space-y-6">{children}</div>
          </main>
        </div>
      </div>
    </PortalNotificationsProvider>
  );
}
