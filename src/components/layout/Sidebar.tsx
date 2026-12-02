"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, X } from "lucide-react";
import { DOCTOR_NAV_GROUPS, DOCTOR_ROUTES } from "@/constants";
import { usePortalNotifications } from "@/context";
import { useAuth } from "@/hooks";
import { cn } from "@/lib/cn";
import { Avatar, Badge } from "@/components/ui";
import { BrandLogo } from "./BrandLogo";

export interface SidebarProps {
  isMobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({ isMobileOpen, onCloseMobile }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { doctor, logout } = useAuth();
  const notifCtx = usePortalNotifications();
  const unreadCount = notifCtx?.unreadCount ?? 0;

  const isRouteActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  const handleLogout = async () => {
    onCloseMobile();
    await logout();
    router.replace(DOCTOR_ROUTES.login);
  };

  const displayName = doctor?.fullName || "Doctor Account";
  const displaySubtitle = doctor?.specialization || "Profile & Settings";

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white">
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200 px-5">
        <BrandLogo />
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700 lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav
        aria-label="Doctor sidebar navigation"
        className="flex-1 space-y-6 overflow-y-auto px-3 py-5"
      >
        {DOCTOR_NAV_GROUPS.map((group) => (
          <div key={group.title} className="space-y-1.5">
            <p className="px-3 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
              {group.title}
            </p>
            <ul className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = isRouteActive(item.href);
                const badgeValue =
                  item.href === DOCTOR_ROUTES.notifications && unreadCount > 0
                    ? unreadCount
                    : item.badge;

                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onCloseMobile}
                      className={cn(
                        "group flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-150",
                        active
                          ? "border border-sky-100 bg-gradient-to-r from-sky-50 via-sky-50/80 to-teal-50/40 text-sky-800 shadow-2xs"
                          : "border border-transparent text-slate-600 hover:bg-slate-50/90 hover:text-slate-900"
                      )}
                    >
                      <span className="flex items-center gap-3">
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
                        <span>{item.label}</span>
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
          <Link
            href={DOCTOR_ROUTES.profile}
            onClick={onCloseMobile}
            className="flex min-w-0 items-center gap-2.5"
          >
            <Avatar name={displayName} size="sm" />
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-slate-900">
                {displayName}
              </p>
              <p className="truncate text-[11px] text-slate-500">
                {displaySubtitle}
              </p>
            </div>
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            title="Sign out"
            aria-label="Sign out"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white hover:text-rose-600"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw] border-r border-slate-200 bg-white shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
