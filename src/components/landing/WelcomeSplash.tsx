"use client";

import * as React from "react";
import { ArrowRight, HeartPulse } from "lucide-react";

const INTRO_STORAGE_KEY = "healbytes_intro_seen";

export function WelcomeSplash() {
  const [visible, setVisible] = React.useState(false);
  const [closing, setClosing] = React.useState(false);

  const dismiss = React.useCallback(() => {
    try {
      window.sessionStorage.setItem(INTRO_STORAGE_KEY, "1");
    } catch {
      // Ignore storage errors in restricted contexts.
    }
    setClosing(true);
    window.setTimeout(() => {
      setVisible(false);
    }, 360);
  }, []);

  React.useEffect(() => {
    if (typeof window === "undefined") return;

    try {
      if (window.sessionStorage.getItem(INTRO_STORAGE_KEY) === "1") {
        return;
      }
    } catch {
      return;
    }

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (prefersReducedMotion) {
      try {
        window.sessionStorage.setItem(INTRO_STORAGE_KEY, "1");
      } catch {
        // Ignore storage errors.
      }
      return;
    }

    const showTimer = window.setTimeout(() => {
      setVisible(true);
    }, 0);
    const hideTimer = window.setTimeout(() => {
      dismiss();
    }, 1650);

    return () => {
      window.clearTimeout(showTimer);
      window.clearTimeout(hideTimer);
    };
  }, [dismiss]);

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-label="Welcome to HealBytes"
      className={`fixed inset-0 z-50 flex items-center justify-center overflow-hidden transition-opacity duration-350 ${
        closing ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      {/* Background Photography */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/welcome-splash.jpg"
        alt=""
        aria-hidden="true"
        className="absolute inset-0 h-full w-full scale-105 object-cover object-center"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-br from-[#0b1f3a]/88 via-[#0d3b5c]/80 to-[#0f766e]/78 backdrop-blur-[2px]"
      />

      <div className="relative z-10 mx-auto flex max-w-xl flex-col items-center px-6 text-center text-white">
        <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-2xl border border-white/25 bg-white/15 shadow-lg backdrop-blur-md">
          <HeartPulse className="h-8 w-8 text-teal-200" aria-hidden="true" />
        </div>

        <p className="text-xs font-semibold tracking-[0.22em] text-teal-200 uppercase">
          HealBytes Healthcare
        </p>

        <h2 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-5xl">
          Your Health, Connected.
        </h2>

        <p className="mt-3 max-w-md text-base leading-relaxed text-sky-100/90">
          Trusted doctors, effortless appointments, and your medical records —
          unified in one calm space.
        </p>

        <div
          aria-hidden="true"
          className="mt-8 h-1.5 w-52 overflow-hidden rounded-full bg-white/20"
        >
          <div className="hb-splash-bar h-full w-full rounded-full bg-gradient-to-r from-sky-300 via-teal-300 to-emerald-300" />
        </div>

        <button
          type="button"
          onClick={dismiss}
          className="mt-7 inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/30 bg-white/15 px-5 py-2 text-sm font-semibold text-white backdrop-blur-md transition-colors hover:bg-white/25"
        >
          Skip intro
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
