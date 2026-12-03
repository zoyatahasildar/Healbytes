"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarCheck,
  FileText,
  LayoutDashboard,
  MessageSquare,
  Users,
} from "lucide-react";
import { DOCTOR_ROUTES } from "@/constants";
import { PortalNotificationsProvider } from "@/context";
import { useAuth, useDisclosure } from "@/hooks";
import { cn } from "@/lib/cn";
import { Header } from "./Header";
import { Sidebar } from "./Sidebar";

export interface DoctorShellProps {
  children: React.ReactNode;
}

const MOBILE_DOCTOR_NAV = [
  { label: "Home", href: DOCTOR_ROUTES.dashboard, icon: LayoutDashboard },
  { label: "Visits", href: DOCTOR_ROUTES.appointments, icon: CalendarCheck },
  { label: "Patients", href: DOCTOR_ROUTES.patients, icon: Users },
  { label: "Rx", href: DOCTOR_ROUTES.prescriptions, icon: FileText },
  { label: "Messages", href: DOCTOR_ROUTES.messages, icon: MessageSquare },
] as const;

export function DoctorShell({ children }: DoctorShellProps) {
  const pathname = usePathname();
  const mobileMenu = useDisclosure(false);
  const { isAuthenticated, isLoading, requiresProfileSetup, token } = useAuth();

  if (isLoading || !isAuthenticated || requiresProfileSetup) {
    return (
      <div className="min-h-screen bg-[#f6f9fb] text-[#0b1f3a]">{children}</div>
    );
  }

  return (
    <PortalNotificationsProvider portal="doctor" token={token}>
      <div className="hb-clinical-mesh min-h-screen text-[#0b1f3a]">
        <Sidebar
          isMobileOpen={mobileMenu.isOpen}
          onCloseMobile={mobileMenu.close}
        />

        <div className="flex min-h-screen min-w-0 flex-col lg:pl-64">
          <Header onOpenMobileMenu={mobileMenu.open} />

          <main className="min-w-0 flex-1 overflow-x-clip px-4 pt-6 pb-24 sm:px-6 lg:px-8 lg:pb-8">
            <div className="mx-auto w-full max-w-7xl space-y-6">{children}</div>
          </main>
        </div>

        <nav
          aria-label="Mobile doctor quick navigation"
          className="hb-glass fixed inset-x-0 bottom-0 z-20 border-t border-slate-200/90 px-2 py-1.5 shadow-[0_-4px_20px_-6px_rgba(11,31,58,0.1)] lg:hidden"
        >
          <ul className="grid grid-cols-5 gap-1">
            {MOBILE_DOCTOR_NAV.map((item) => {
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
                        ? "bg-teal-50 text-teal-700"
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
