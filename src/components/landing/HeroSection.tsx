import Link from "next/link";
import {
  ArrowRight,
  Building2,
  CalendarCheck,
  CheckCircle2,
  Clock,
  FileText,
  MessageSquare,
  Search,
  Stethoscope,
  Video,
} from "lucide-react";
import { Avatar, Badge } from "@/components/ui";
import { PUBLIC_ROUTES } from "@/constants/public-routes";

const HERO_HIGHLIGHTS = [
  "In-person & virtual visits",
  "Doctor-approved scheduling",
  "Prescriptions & visit reports",
] as const;

export function HeroSection() {
  return (
    <section
      aria-labelledby="hero-heading"
      className="hb-clinical-mesh relative overflow-hidden border-b border-slate-200/80"
    >
      <div
        aria-hidden="true"
        className="hb-surface-grid pointer-events-none absolute inset-0 z-0 opacity-65"
      />

      <div className="relative z-10 mx-auto grid max-w-7xl items-center gap-12 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-12 lg:gap-10 lg:px-8 lg:py-24">
        {/* Hero Copy */}
        <div className="max-w-2xl lg:col-span-6">
          <Badge variant="teal" dot className="mb-5 px-3.5 py-1 text-xs shadow-2xs">
            Healthcare Appointment &amp; Communication Platform
          </Badge>

          <h1
            id="hero-heading"
            className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl lg:text-5xl lg:leading-[1.1]"
          >
            Book trusted doctors and manage your care in one{" "}
            <span className="bg-gradient-to-r from-sky-600 to-teal-600 bg-clip-text text-transparent">
              clear workspace
            </span>
            .
          </h1>

          <p className="mt-5 text-base leading-relaxed text-slate-600 sm:text-lg">
            HealBytes connects patients and doctors from discovery to follow-up.
            Request in-person or virtual appointments, communicate directly with
            your doctor, and access prescriptions and medical reports anytime.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href={PUBLIC_ROUTES.doctors}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-sky-500 to-sky-600 px-6 text-sm font-semibold text-white shadow-[0_8px_20px_-6px_rgba(2,132,199,0.45)] transition-all hover:from-sky-600 hover:to-sky-700"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              Find a Doctor
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>

            <Link
              href={PUBLIC_ROUTES.patientLogin}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-slate-200/90 bg-white/90 px-5 text-sm font-semibold text-slate-700 shadow-xs backdrop-blur-xs transition-all hover:border-slate-300 hover:bg-white hover:text-slate-900"
            >
              Patient Sign In
            </Link>

            <Link
              href={PUBLIC_ROUTES.doctorLogin}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-teal-200/90 bg-teal-50/85 px-5 text-sm font-semibold text-teal-800 transition-all hover:border-teal-300 hover:bg-teal-100/80"
            >
              <Stethoscope className="h-4 w-4 text-teal-600" aria-hidden="true" />
              Doctor Portal
            </Link>
          </div>

          <ul
            aria-label="Platform highlights"
            className="mt-8 flex flex-wrap gap-x-6 gap-y-2.5 border-t border-slate-200/80 pt-6 text-sm text-slate-600"
          >
            {HERO_HIGHLIGHTS.map((item) => (
              <li key={item} className="inline-flex items-center gap-2">
                <CheckCircle2
                  className="h-4 w-4 shrink-0 text-teal-600"
                  aria-hidden="true"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Healthcare Clinical Showcase & Interactive Care Preview */}
        <div className="relative lg:col-span-6">
          <div
            aria-hidden="true"
            className="absolute -inset-4 rounded-[2rem] bg-gradient-to-br from-sky-200/45 via-white/30 to-teal-200/45 blur-2xl"
          />

          <div className="relative overflow-hidden rounded-3xl border border-white/90 bg-white/90 p-3 shadow-[0_24px_60px_-15px_rgba(2,132,199,0.2)] backdrop-blur-md">
            {/* Real Clinical Photography Frame */}
            <div className="relative overflow-hidden rounded-2xl bg-slate-100">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/hero-clinical.jpg"
                alt="Physician consulting warmly with a patient using a clinical tablet in a bright healthcare office"
                width={1280}
                height={720}
                decoding="async"
                className="h-64 w-full object-cover object-center sm:h-72"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/55 via-slate-950/10 to-transparent" />

              {/* Top Frosted Badge Strip */}
              <div className="absolute top-3.5 right-3.5 left-3.5 flex flex-wrap items-center justify-between gap-2">
                <span className="hb-glass-card inline-flex items-center gap-2 rounded-full border border-white/70 px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-xs">
                  <span className="h-2 w-2 rounded-full bg-teal-500" aria-hidden="true" />
                  Coordinated Digital Care
                </span>
                <Badge variant="primary" dot className="shadow-xs">
                  Doctor Approved
                </Badge>
              </div>

              {/* Bottom Overlaid Care Journey Card */}
              <div className="hb-glass-card absolute right-3.5 bottom-3.5 left-3.5 rounded-2xl border border-white/80 p-3.5 shadow-lg">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Avatar name="Dr. Maya Lin" size="md" />
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        Care Journey Preview
                      </p>
                      <p className="text-xs text-slate-600">
                        General &amp; Family Medicine · Slot confirmation
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-xs font-medium">
                    <span className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50/90 px-2.5 py-1 text-sky-800">
                      <Video className="h-3.5 w-3.5 text-sky-600" aria-hidden="true" />
                      Virtual
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-slate-700">
                      <Building2 className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                      Clinic
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Structured Slots & Connected Portal Strip */}
            <div className="mt-3 space-y-3 p-1.5">
              <div className="rounded-xl border border-slate-200/85 bg-slate-50/75 p-3.5">
                <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-slate-500">
                  <Clock className="h-3.5 w-3.5 text-sky-600" aria-hidden="true" />
                  Illustrative Appointment Slots
                </p>
                <div className="grid grid-cols-3 gap-2 text-center text-xs font-medium">
                  <span className="rounded-lg border border-slate-200 bg-white py-2 text-slate-600">
                    09:30 AM
                  </span>
                  <span className="rounded-lg bg-gradient-to-b from-sky-500 to-sky-600 py-2 font-semibold text-white shadow-xs">
                    11:00 AM
                  </span>
                  <span className="rounded-lg border border-slate-200 bg-white py-2 text-slate-600">
                    02:30 PM
                  </span>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex items-start gap-3 rounded-xl border border-slate-200/85 bg-white p-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-teal-100 bg-teal-50 text-teal-600">
                    <MessageSquare className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900">
                      Doctor Messaging
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Pre-visit and follow-up care threads.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-xl border border-slate-200/85 bg-white p-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-sky-100 bg-sky-50 text-sky-600">
                    <FileText className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900">
                      Prescriptions &amp; Reports
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Issued Rx PDFs &amp; shared records.
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl bg-sky-50/70 px-3.5 py-2.5 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <CalendarCheck
                    className="h-4 w-4 text-teal-600"
                    aria-hidden="true"
                  />
                  Structured booking &amp; payment overview
                </span>
                <span className="text-[11px] font-medium text-slate-400">Preview</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
