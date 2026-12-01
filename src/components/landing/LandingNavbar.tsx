"use client";

import * as React from "react";
import Link from "next/link";
import { Menu, Stethoscope, X } from "lucide-react";
import { PUBLIC_ROUTES } from "@/constants/public-routes";
import { LandingLogo } from "./LandingLogo";

const NAV_LINKS = [
  { label: "Home", href: "/#top" },
  { label: "Find Doctors", href: PUBLIC_ROUTES.doctors },
  { label: "About", href: "/#about" },
  { label: "Services", href: "/#services" },
] as const;

export function LandingNavbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const headerRef = React.useRef<HTMLElement>(null);
  const menuButtonRef = React.useRef<HTMLButtonElement>(null);
  const firstMobileLinkRef = React.useRef<HTMLAnchorElement>(null);
  const wasOpenRef = React.useRef(false);

  React.useEffect(() => {
    if (mobileMenuOpen && !wasOpenRef.current) {
      firstMobileLinkRef.current?.focus();
    }
    wasOpenRef.current = mobileMenuOpen;

    if (!mobileMenuOpen) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    }

    function handlePointerDown(event: PointerEvent) {
      if (
        headerRef.current &&
        !headerRef.current.contains(event.target as Node)
      ) {
        setMobileMenuOpen(false);
      }
    }

    function handleFocusIn(event: FocusEvent) {
      if (
        headerRef.current &&
        !headerRef.current.contains(event.target as Node)
      ) {
        setMobileMenuOpen(false);
      }
    }

    const mediaQuery = window.matchMedia("(min-width: 1024px)");
    function handleMediaChange(event: MediaQueryListEvent) {
      if (event.matches) {
        setMobileMenuOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("focusin", handleFocusIn);
    mediaQuery.addEventListener("change", handleMediaChange);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("focusin", handleFocusIn);
      mediaQuery.removeEventListener("change", handleMediaChange);
    };
  }, [mobileMenuOpen]);

  const closeMenu = () => setMobileMenuOpen(false);

  return (
    <header
      ref={headerRef}
      className="hb-glass sticky top-0 z-30 border-b border-slate-200/80 shadow-[0_1px_16px_-6px_rgba(15,23,42,0.08)]"
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <LandingLogo className="shrink-0 whitespace-nowrap" />

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-1 lg:flex"
        >
          {NAV_LINKS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-sky-50/70 hover:text-sky-700"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="hidden shrink-0 items-center gap-2.5 lg:flex">
          <Link
            href={PUBLIC_ROUTES.doctorLogin}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-teal-200/90 bg-teal-50/80 px-3.5 text-xs font-semibold text-teal-800 transition-all hover:border-teal-300 hover:bg-teal-100/80"
          >
            <Stethoscope className="h-3.5 w-3.5 shrink-0 text-teal-600" aria-hidden="true" />
            Doctor Portal
          </Link>

          <Link
            href={PUBLIC_ROUTES.patientLogin}
            className="inline-flex h-9 shrink-0 items-center justify-center whitespace-nowrap rounded-xl border border-slate-200/90 bg-white px-3.5 text-sm font-medium text-slate-700 shadow-2xs transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
          >
            Patient Sign In
          </Link>

          <Link
            href={PUBLIC_ROUTES.patientRegister}
            className="inline-flex h-9 shrink-0 items-center justify-center whitespace-nowrap rounded-xl bg-gradient-to-b from-sky-500 to-sky-600 px-4 text-sm font-semibold text-white shadow-[0_2px_8px_-2px_rgba(2,132,199,0.4)] transition-all hover:from-sky-600 hover:to-sky-700"
          >
            Get Started
          </Link>
        </div>

        <button
          ref={menuButtonRef}
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-expanded={mobileMenuOpen}
          aria-controls="mobile-landing-nav"
          aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-50 lg:hidden"
        >
          {mobileMenuOpen ? (
            <X className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Menu className="h-5 w-5" aria-hidden="true" />
          )}
        </button>
      </div>

      {mobileMenuOpen && (
        <div
          id="mobile-landing-nav"
          className="border-t border-slate-200 bg-white px-4 py-4 shadow-sm lg:hidden"
        >
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
            {NAV_LINKS.map((item, index) => (
              <Link
                key={item.href}
                ref={index === 0 ? firstMobileLinkRef : undefined}
                href={item.href}
                onClick={closeMenu}
                className="whitespace-nowrap rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-sky-600"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="mt-4 flex flex-col gap-2.5 border-t border-slate-100 pt-4">
            <Link
              href={PUBLIC_ROUTES.doctorLogin}
              onClick={closeMenu}
              className="inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-teal-200 bg-teal-50 px-4 text-sm font-semibold text-teal-800 transition-colors hover:bg-teal-100"
            >
              <Stethoscope className="h-4 w-4 shrink-0 text-teal-600" aria-hidden="true" />
              Doctor Portal
            </Link>

            <Link
              href={PUBLIC_ROUTES.patientLogin}
              onClick={closeMenu}
              className="inline-flex h-10 items-center justify-center whitespace-nowrap rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-50"
            >
              Patient Sign In
            </Link>

            <Link
              href={PUBLIC_ROUTES.patientRegister}
              onClick={closeMenu}
              className="inline-flex h-10 items-center justify-center whitespace-nowrap rounded-lg bg-sky-600 px-4 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-sky-700"
            >
              Get Started
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
