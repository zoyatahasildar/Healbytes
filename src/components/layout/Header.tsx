"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  CalendarClock,
  Menu,
  MessageSquare,
  Search,
  Stethoscope,
} from "lucide-react";
import { DOCTOR_PAGE_META, DOCTOR_ROUTES } from "@/constants";
import { usePortalNotifications } from "@/context";
import { useAuth } from "@/hooks";
import { Avatar, Badge } from "@/components/ui";

export interface HeaderProps {
  onOpenMobileMenu: () => void;
}

export function Header({ onOpenMobileMenu }: HeaderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { doctor } = useAuth();
  const notifCtx = usePortalNotifications();
  const unreadCount = notifCtx?.unreadCount ?? 0;
  const [quickQuery, setQuickQuery] = React.useState("");
  const pageMeta = DOCTOR_PAGE_META[pathname] ?? {
    title: "Doctor Portal",
    subtitle: "HealBytes clinical workspace",
  };

  const displayName = doctor?.fullName || "Doctor";
  const isAccepting = doctor?.isOnline ?? doctor?.isAvailable ?? true;

  function handleQuickSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = quickQuery.trim();
    const target = trimmed
      ? `${DOCTOR_ROUTES.patients}?search=${encodeURIComponent(trimmed)}`
      : DOCTOR_ROUTES.patients;
    router.push(target);
  }

  return (
    <header className="hb-glass sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-slate-200/80 px-4 shadow-[0_1px_12px_-6px_rgba(15,23,42,0.08)] sm:px-6 lg:px-8">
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

      <div className="flex items-center gap-2 sm:gap-2.5">
        <form
          onSubmit={handleQuickSearch}
          role="search"
          aria-label="Quick patient search"
          className="hidden items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50/80 px-2.5 py-1 transition-colors focus-within:border-sky-400 focus-within:bg-white xl:flex"
        >
          <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            value={quickQuery}
            onChange={(event) => setQuickQuery(event.target.value)}
            placeholder="Search patients..."
            aria-label="Search patients by name or ID"
            className="w-44 bg-transparent text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none 2xl:w-52"
          />
        </form>

        <Link
          href={DOCTOR_ROUTES.availability}
          className="hidden sm:inline-flex"
        >
          <Badge variant={isAccepting ? "teal" : "neutral"} dot>
            {isAccepting ? "Accepting Consults" : "Availability Offline"}
          </Badge>
        </Link>

        <Link
          href={DOCTOR_ROUTES.consultations}
          aria-label="Consultation queue"
          title="Consultation queue"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:border-teal-200 hover:bg-teal-50/50 hover:text-teal-700"
        >
          <Stethoscope className="h-4 w-4" />
        </Link>

        <Link
          href={DOCTOR_ROUTES.appointments}
          aria-label="View schedule"
          title="Appointments"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:border-sky-200 hover:bg-sky-50/50 hover:text-sky-600"
        >
          <CalendarClock className="h-4 w-4" />
        </Link>

        <Link
          href={DOCTOR_ROUTES.messages}
          aria-label="Patient messages"
          title="Messages"
          className="hidden h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:border-sky-200 hover:bg-sky-50/50 hover:text-sky-600 sm:inline-flex"
        >
          <MessageSquare className="h-4 w-4" />
        </Link>

        <Link
          href={DOCTOR_ROUTES.notifications}
          aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ""}`}
          title="Notifications"
          className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:border-sky-200 hover:bg-sky-50/50 hover:text-sky-600"
        >
          <Bell className="h-4 w-4" />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 inline-flex min-w-[18px] items-center justify-center rounded-full bg-teal-600 px-1 text-[10px] font-bold text-white shadow-2xs">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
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
