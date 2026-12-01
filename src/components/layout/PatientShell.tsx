"use client";

import * as React from "react";
import { useDisclosure, usePatientAuth } from "@/hooks";
import { PatientHeader } from "./PatientHeader";
import { PatientSidebar } from "./PatientSidebar";

export interface PatientShellProps {
  children: React.ReactNode;
}

export function PatientShell({ children }: PatientShellProps) {
  const mobileMenu = useDisclosure(false);
  const mobileMenuButtonRef = React.useRef<HTMLButtonElement>(null);
  const { isAuthenticated, isLoading, user, profile } = usePatientAuth();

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
    <div className="hb-clinical-mesh min-h-screen text-slate-900">
      <PatientSidebar
        isMobileOpen={mobileMenu.isOpen}
        onCloseMobile={mobileMenu.close}
        returnFocusRef={mobileMenuButtonRef}
      />

      <div className="flex min-h-screen flex-col lg:pl-64">
        <PatientHeader
          onOpenMobileMenu={mobileMenu.open}
          isMobileMenuOpen={mobileMenu.isOpen}
          mobileMenuButtonRef={mobileMenuButtonRef}
        />

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto w-full max-w-7xl space-y-6">{children}</div>
        </main>
      </div>
    </div>
  );
}
