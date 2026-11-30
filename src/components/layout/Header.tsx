"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, CalendarClock, Menu, Search } from "lucide-react";
import { DOCTOR_PAGE_META, DOCTOR_ROUTES } from "@/constants";
import { useAuth } from "@/hooks";
import { Avatar, Badge } from "@/components/ui";

export interface HeaderProps {
  onOpenMobileMenu: () => void;
}

export function Header({ onOpenMobileMenu }: HeaderProps) {
  const pathname = usePathname();
  const { doctor } = useAuth();
  const pageMeta = DOCTOR_PAGE_META[pathname] ?? {
    title: "Doctor Portal",
    subtitle: "HealBytes clinical workspace",
  };

  const displayName = doctor?.fullName || "Doctor";

  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 lg:hidden"
        >
          <Menu className="h-4 w-4" />
        </button>

        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-900 sm:text-base">
            {pageMeta.title}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        <div className="hidden items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs text-slate-500 md:flex">
          <Search className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          <span>Quick search ready for backend sync</span>
        </div>

        <Link
          href={DOCTOR_ROUTES.availability}
          className="hidden sm:inline-flex"
        >
          <Badge variant={doctor?.isAvailable ? "teal" : "neutral"} dot>
            {doctor?.isAvailable
              ? "Accepting Consultations"
              : "Availability Offline"}
          </Badge>
        </Link>

        <Link
          href={DOCTOR_ROUTES.appointments}
          aria-label="View schedule"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-sky-600"
        >
          <CalendarClock className="h-4 w-4" />
        </Link>

        <Link
          href={DOCTOR_ROUTES.notifications}
          aria-label="Notifications"
          className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-sky-600"
        >
          <Bell className="h-4 w-4" />
          <span
            className="absolute top-2 right-2 h-1.5 w-1.5 rounded-full bg-teal-500"
            aria-hidden="true"
          />
        </Link>

        <Link
          href={DOCTOR_ROUTES.profile}
          aria-label="Doctor profile"
          className="hidden items-center gap-2 rounded-lg border border-slate-200 bg-white py-1 pr-2.5 pl-1 transition-colors hover:bg-slate-50 sm:inline-flex"
        >
          <Avatar name={displayName} size="sm" />
          <span className="max-w-[130px] truncate text-xs font-medium text-slate-700">
            {displayName}
          </span>
        </Link>
      </div>
    </header>
  );
}
