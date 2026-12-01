"use client";

import * as React from "react";
import { useAuth, useDisclosure } from "@/hooks";
import { Header } from "./Header";
import { Sidebar } from "./Sidebar";

export interface DoctorShellProps {
  children: React.ReactNode;
}

export function DoctorShell({ children }: DoctorShellProps) {
  const mobileMenu = useDisclosure(false);
  const { isAuthenticated, isLoading, requiresProfileSetup } = useAuth();

  if (isLoading || !isAuthenticated || requiresProfileSetup) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900">{children}</div>
    );
  }

  return (
    <div className="hb-clinical-mesh min-h-screen text-slate-900">
      <Sidebar
        isMobileOpen={mobileMenu.isOpen}
        onCloseMobile={mobileMenu.close}
      />

      <div className="flex min-h-screen flex-col lg:pl-64">
        <Header onOpenMobileMenu={mobileMenu.open} />

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto w-full max-w-7xl space-y-6">{children}</div>
        </main>
      </div>
    </div>
  );
}
