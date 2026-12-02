"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, X } from "lucide-react";
import { PATIENT_NAV_GROUPS, PATIENT_ROUTES } from "@/constants";
import { usePortalNotifications } from "@/context";
import { usePatientAuth } from "@/hooks";
import { cn } from "@/lib/cn";
import { Avatar, Badge } from "@/components/ui";
import { BrandLogo } from "./BrandLogo";

export interface PatientSidebarProps {
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  returnFocusRef?: React.RefObject<HTMLButtonElement | null>;
}

export function PatientSidebar({
  isMobileOpen,
  onCloseMobile,
  returnFocusRef,
}: PatientSidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { profile, user, logout } = usePatientAuth();
  const notifCtx = usePortalNotifications();
  const unreadCount = notifCtx?.unreadCount ?? 0;

  const closeButtonRef = React.useRef<HTMLButtonElement>(null);
  const wasOpenRef = React.useRef(false);

  React.useEffect(() => {
    if (isMobileOpen && !wasOpenRef.current) {
      closeButtonRef.current?.focus();
    } else if (!isMobileOpen && wasOpenRef.current) {
      returnFocusRef?.current?.focus();
    }
    wasOpenRef.current = isMobileOpen;
  }, [isMobileOpen, returnFocusRef]);

  React.useEffect(() => {
    if (!isMobileOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onCloseMobile();
      }
    }

    const mediaQuery = window.matchMedia("(min-width: 1024px)");
    function handleMediaChange(event: MediaQueryListEvent) {
      if (event.matches) {
        onCloseMobile();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    mediaQuery.addEventListener("change", handleMediaChange);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      mediaQuery.removeEventListener("change", handleMediaChange);
    };
  }, [isMobileOpen, onCloseMobile]);

  const isRouteActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  const handleLogout = async () => {
    onCloseMobile();
    await logout();
    router.replace(PATIENT_ROUTES.login);
  };

  const displayName = profile?.fullName || user?.fullName || "Patient Account";
  const displaySubtitle =
    profile?.email || user?.email || "HealBytes Patient Portal";

  const renderSidebarContent = (isDrawer: boolean) => (
    <div className="flex h-full flex-col bg-white">
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200 px-5">
        <BrandLogo href={PATIENT_ROUTES.dashboard} subtitle="Patient Portal" />
        {isDrawer && (
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 lg:hidden"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <nav
        aria-label="Patient sidebar navigation"
        className="flex-1 space-y-6 overflow-y-auto px-3 py-5"
      >
        {PATIENT_NAV_GROUPS.map((group) => (
          <div key={group.title} className="space-y-1.5">
            <p className="px-3 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
              {group.title}
            </p>
            <ul className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isDisabled = Boolean(item.disabled || item.comingSoon);
                const active = !isDisabled && isRouteActive(item.href);

                if (isDisabled) {
                  return (
                    <li key={item.href}>
                      <button
                        type="button"
                        disabled
                        aria-disabled="true"
                        title={`${item.label} — Coming soon`}
                        className="flex w-full cursor-not-allowed items-center justify-between rounded-lg px-3 py-2 text-left text-sm font-medium text-slate-400"
                      >
                        <span className="flex min-w-0 items-center gap-3">
                          <Icon
                            className="h-4 w-4 shrink-0 text-slate-300"
                            aria-hidden="true"
                          />
                          <span className="truncate">{item.label}</span>
                        </span>
                        <Badge
                          variant="neutral"
                          className="shrink-0 px-2 py-0 text-[10px]"
                        >
                          Soon
                        </Badge>
                      </button>
                    </li>
                  );
                }

                const badgeValue =
                  item.href === PATIENT_ROUTES.notifications && unreadCount > 0
                    ? unreadCount
                    : item.badge;

                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={isDrawer ? onCloseMobile : undefined}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-150",
                        active
                          ? "border border-sky-100 bg-gradient-to-r from-sky-50 via-sky-50/80 to-teal-50/40 text-sky-800 shadow-2xs"
                          : "border border-transparent text-slate-600 hover:bg-slate-50/90 hover:text-slate-900"
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        <span
                          className={cn(
                            "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors",
                            active
                              ? "bg-white text-sky-600 shadow-2xs"
                              : "bg-slate-100/70 text-slate-500 group-hover:bg-slate-100 group-hover:text-slate-700"
                          )}
                        >
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <span className="truncate">{item.label}</span>
                      </span>
                      {badgeValue !== undefined && (
                        <Badge variant="teal">{badgeValue}</Badge>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="shrink-0 border-t border-slate-200 p-3">
        <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <Avatar name={displayName} size="sm" />
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-slate-900">
                {displayName}
              </p>
              <p className="truncate text-[11px] text-slate-500">
                {displaySubtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            title="Sign out"
            aria-label="Sign out of Patient Portal"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white hover:text-rose-600"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside
        aria-label="Patient desktop sidebar"
        className="hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block"
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile slide-over drawer */}
      {isMobileOpen && (
        <div
          id="patient-mobile-nav"
          className="fixed inset-0 z-50 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Patient navigation menu"
        >
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw] border-r border-slate-200 bg-white shadow-xl">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}
    </>
  );
}
