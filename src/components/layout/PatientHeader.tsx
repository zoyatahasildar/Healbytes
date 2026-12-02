"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bell, LogOut, Menu, ShieldCheck } from "lucide-react";
import {
  PATIENT_DEFAULT_PAGE_META,
  PATIENT_PAGE_META,
  PATIENT_ROUTES,
} from "@/constants";
import { usePortalNotifications } from "@/context";
import { usePatientAuth } from "@/hooks";
import { Avatar, Badge } from "@/components/ui";

export interface PatientHeaderProps {
  onOpenMobileMenu: () => void;
  isMobileMenuOpen?: boolean;
  mobileMenuButtonRef?: React.RefObject<HTMLButtonElement | null>;
}

export function PatientHeader({
  onOpenMobileMenu,
  isMobileMenuOpen = false,
  mobileMenuButtonRef,
}: PatientHeaderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { profile, user, logout } = usePatientAuth();
  const notifCtx = usePortalNotifications();
  const unreadCount = notifCtx?.unreadCount ?? 0;

  const pageMeta = PATIENT_PAGE_META[pathname] ?? PATIENT_DEFAULT_PAGE_META;
  const displayName = profile?.fullName || user?.fullName || "Patient";

  const handleLogout = async () => {
    await logout();
    router.replace(PATIENT_ROUTES.login);
  };

  return (
    <header className="hb-glass sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-slate-200/80 px-4 shadow-[0_1px_12px_-6px_rgba(15,23,42,0.08)] sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button
          ref={mobileMenuButtonRef}
          type="button"
          onClick={onOpenMobileMenu}
          aria-expanded={isMobileMenuOpen}
          aria-controls="patient-mobile-nav"
          aria-label="Open navigation menu"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 lg:hidden"
        >
          <Menu className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-900 sm:text-base">
            {pageMeta.title}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-2.5">
        <Link
          href="/doctors"
          className="hidden items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50/70 px-3 py-1.5 text-xs font-semibold text-sky-700 transition-colors hover:bg-sky-100/80 md:inline-flex"
        >
          Find Doctors
        </Link>

        <Link
          href="/patient/messages"
          className="hidden items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-sky-200 hover:bg-sky-50/50 hover:text-sky-700 lg:inline-flex"
        >
          Messages
        </Link>

        <Link
          href="/patient/notifications"
          aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ""}`}
          className="relative inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-teal-200 hover:bg-teal-50/50 hover:text-teal-700"
        >
          <Bell className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Alerts</span>
          {unreadCount > 0 && (
            <span className="inline-flex min-w-[18px] items-center justify-center rounded-full bg-teal-600 px-1 text-[10px] font-bold text-white">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </Link>

        <Badge variant="teal" dot className="hidden xl:inline-flex">
          <ShieldCheck className="h-3 w-3" aria-hidden="true" />
          Patient Portal
        </Badge>

        {profile?.bloodGroup && (
          <Badge variant="primary" className="hidden xl:inline-flex">
            Blood Group: {profile.bloodGroup}
          </Badge>
        )}

        <div
          aria-label={`Signed in as ${displayName}`}
          className="hidden items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/70 py-1 pr-2.5 pl-1 sm:inline-flex"
        >
          <Avatar name={displayName} size="sm" />
          <span className="max-w-[140px] truncate text-xs font-medium text-slate-700">
            {displayName}
          </span>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          aria-label="Sign out"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Sign Out</span>
        </button>
      </div>
    </header>
  );
}
