"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarCheck,
  FolderHeart,
  LayoutDashboard,
  MessageSquare,
  Stethoscope,
} from "lucide-react";
import { PATIENT_ROUTES } from "@/constants";
import { PortalNotificationsProvider } from "@/context";
import { useDisclosure, usePatientAuth } from "@/hooks";
import { cn } from "@/lib/cn";
import { PatientHeader } from "./PatientHeader";
import { PatientSidebar } from "./PatientSidebar";

export interface PatientShellProps {
  children: React.ReactNode;
}

const MOBILE_BOTTOM_NAV = [
  { label: "Home", href: PATIENT_ROUTES.dashboard, icon: LayoutDashboard },
  { label: "Doctors", href: PATIENT_ROUTES.doctors, icon: Stethoscope },
  { label: "Visits", href: PATIENT_ROUTES.appointments, icon: CalendarCheck },
  { label: "Records", href: PATIENT_ROUTES.records, icon: FolderHeart },
  { label: "Messages", href: PATIENT_ROUTES.messages, icon: MessageSquare },
] as const;

export function PatientShell({ children }: PatientShellProps) {
  const pathname = usePathname();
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
      <div className="min-h-screen bg-[#f6f9fb] text-[#0b1f3a]">{children}</div>
    );
  }

  return (
    <PortalNotificationsProvider portal="patient" token={accessToken}>
      <div className="hb-clinical-mesh min-h-screen text-[#0b1f3a]">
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

          <main className="min-w-0 flex-1 overflow-x-clip px-4 pt-6 pb-24 sm:px-6 lg:px-8 lg:pb-8">
            <div className="mx-auto w-full max-w-7xl space-y-6">{children}</div>
          </main>
        </div>

        {/* Accessible Mobile Bottom Navigation Bar */}
        <nav
          aria-label="Mobile quick navigation"
          className="hb-glass fixed inset-x-0 bottom-0 z-20 border-t border-slate-200/90 px-2 py-1.5 shadow-[0_-4px_20px_-6px_rgba(11,31,58,0.1)] lg:hidden"
        >
          <ul className="grid grid-cols-5 gap-1">
            {MOBILE_BOTTOM_NAV.map((item) => {
              const Icon = item.icon;
              const active =
                pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className={cn(
                      "flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[11px] font-semibold transition-colors",
                      active
                        ? "bg-sky-50 text-sky-700"
                        : "text-slate-600 hover:bg-slate-100/80 hover:text-[#0b1f3a]"
                    )}
                  >
                    <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </PortalNotificationsProvider>
  );
}
