import * as React from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, HeartPulse, ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui";
import { cn } from "@/lib/cn";
import { BrandLogo } from "./BrandLogo";

export interface AuthShellProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidth?: "md" | "lg" | "2xl";
  badge?: React.ReactNode;
  portalLabel?: string;
  logoHref?: string;
  footerNote?: string;
}

const maxWidthClasses = {
  md: "max-w-md",
  lg: "max-w-lg",
  "2xl": "max-w-2xl",
};

const AUTH_HIGHLIGHTS = [
  "Protected patient & doctor portals",
  "Direct appointment & slot coordination",
  "Digital prescriptions & shared records",
] as const;

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
  maxWidth = "md",
  badge,
  portalLabel = "Doctor Portal",
  logoHref = "/",
  footerNote = "HealBytes Clinical Portal — Doctor Workspace",
}: AuthShellProps) {
  const isPatientPortal = portalLabel.toLowerCase().includes("patient");

  return (
    <div className="min-h-screen bg-[#f6f9fb] lg:grid lg:grid-cols-12">
      {/* Left Split-Screen Photographic Panel (Desktop) */}
      <aside className="relative hidden overflow-hidden bg-[#0b1f3a] text-white lg:col-span-5 lg:flex lg:flex-col lg:justify-between lg:p-10 xl:col-span-6 xl:p-14">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/auth-medical-bg.jpg"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-55"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-br from-[#0b1f3a]/90 via-[#0d3b5c]/80 to-[#0f766e]/75"
        />

        <div className="relative z-10 flex items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-3 rounded-xl focus-visible:outline-white"
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/25 bg-white/15 backdrop-blur-md">
              <HeartPulse className="h-6 w-6 text-teal-200" aria-hidden="true" />
            </span>
            <div>
              <span className="block text-lg font-bold tracking-tight text-white">
                HealBytes
              </span>
              <span className="block text-xs font-medium text-teal-200">
                {portalLabel}
              </span>
            </div>
          </Link>
        </div>

        <div className="relative z-10 my-auto max-w-lg py-10">
          <span className="inline-flex items-center gap-2 rounded-full border border-teal-300/35 bg-teal-400/15 px-3.5 py-1 text-xs font-semibold text-teal-100 backdrop-blur-md">
            <ShieldCheck className="h-3.5 w-3.5 text-teal-300" aria-hidden="true" />
            {isPatientPortal ? "Patient Care Access" : "Clinical Workspace"}
          </span>

          <h2 className="mt-5 text-3xl leading-tight font-bold tracking-tight text-white xl:text-4xl">
            {isPatientPortal
              ? "Your health, appointments, and records — connected."
              : "A calmer clinical workspace built for doctors."}
          </h2>

          <p className="mt-4 text-base leading-relaxed text-sky-100/90">
            {isPatientPortal
              ? "Sign in to manage upcoming consultations, view digital prescriptions, message your doctor, and keep every report within reach."
              : "Manage daily schedules, review patient medical records, issue prescriptions, and conduct seamless consultations."}
          </p>

          <ul className="mt-8 space-y-3 border-t border-white/15 pt-6 text-sm text-sky-50/90">
            {AUTH_HIGHLIGHTS.map((item) => (
              <li key={item} className="flex items-center gap-2.5">
                <CheckCircle2
                  className="h-4 w-4 shrink-0 text-teal-300"
                  aria-hidden="true"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative z-10 text-xs text-sky-200/80">
          {footerNote}
        </p>
      </aside>

      {/* Right Split-Screen Form Panel */}
      <div className="hb-clinical-mesh relative flex min-h-screen flex-col justify-between px-4 py-8 sm:px-6 lg:col-span-7 lg:px-10 lg:py-10 xl:col-span-6">
        <div className="mx-auto flex w-full max-w-2xl items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-slate-200/90 bg-white/90 px-3.5 py-1.5 text-sm font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-white hover:text-[#0b1f3a]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Home
          </Link>

          <div className="lg:hidden">
            <BrandLogo href={logoHref} subtitle={portalLabel} />
          </div>
        </div>

        <div
          className={cn(
            "mx-auto my-auto w-full space-y-6 py-8",
            maxWidthClasses[maxWidth]
          )}
        >
          <div className="flex flex-col items-start text-left">
            {badge && <div className="mb-3">{badge}</div>}
            <h1 className="text-2xl font-bold tracking-tight text-[#0b1f3a] sm:text-3xl">
              {title}
            </h1>
            <p className="mt-2 text-[15px] leading-relaxed text-slate-600">
              {subtitle}
            </p>
          </div>

          <Card
            padding="lg"
            className="rounded-2xl border-slate-200/90 bg-white shadow-[0_18px_45px_-16px_rgba(11,31,58,0.12)]"
          >
            {children}
          </Card>

          {footer && (
            <div className="text-center text-sm text-slate-600">{footer}</div>
          )}
        </div>

        <p className="flex items-center justify-center gap-1.5 text-center text-xs text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
          {footerNote}
        </p>
      </div>
    </div>
  );
}
