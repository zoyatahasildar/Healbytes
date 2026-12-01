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
import { Avatar, Badge, Card } from "@/components/ui";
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
      className="relative overflow-hidden border-b border-slate-200/80 bg-slate-50"
    >
      {/* Subtle ambient background gradients aligned with HealBytes sky/teal palette */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-0 h-full overflow-hidden"
      >
        <div className="absolute -top-24 right-0 h-80 w-80 rounded-full bg-sky-100/70 blur-3xl" />
        <div className="absolute top-32 -left-20 h-72 w-72 rounded-full bg-teal-100/60 blur-3xl" />
      </div>

      <div className="relative z-10 mx-auto grid max-w-7xl items-center gap-12 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-12 lg:gap-10 lg:px-8 lg:py-24">
        {/* Hero Copy */}
        <div className="max-w-2xl lg:col-span-6">
          <Badge variant="teal" dot className="mb-5 px-3 py-1 text-xs">
            Healthcare Appointment &amp; Communication Platform
          </Badge>

          <h1
            id="hero-heading"
            className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl lg:text-5xl lg:leading-[1.12]"
          >
            Book trusted doctors and manage your care in one clear workspace.
          </h1>

          <p className="mt-5 text-base leading-relaxed text-slate-600 sm:text-lg">
            HealBytes connects patients and doctors from discovery to follow-up.
            Request in-person or virtual appointments, communicate directly with
            your doctor, and access prescriptions and medical reports anytime.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href={PUBLIC_ROUTES.doctors}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-sky-600 px-6 text-sm font-semibold text-white shadow-sm transition-all hover:bg-sky-700 hover:shadow"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              Find a Doctor
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>

            <Link
              href={PUBLIC_ROUTES.patientLogin}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 shadow-xs transition-colors hover:bg-slate-50 hover:text-slate-900"
            >
              Patient Sign In
            </Link>

            <Link
              href={PUBLIC_ROUTES.doctorLogin}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-teal-200 bg-teal-50/70 px-5 text-sm font-semibold text-teal-800 transition-colors hover:bg-teal-100/80"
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

        {/* Healthcare Workflow Visual Preview */}
        <div className="relative lg:col-span-6">
          <div
            aria-hidden="true"
            className="absolute -inset-3 rounded-3xl bg-gradient-to-br from-sky-100/70 via-white/40 to-teal-100/70 blur-xl"
          />

          <Card
            padding="lg"
            className="relative rounded-2xl border-slate-200/90 bg-white shadow-sm"
          >
            {/* Preview Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
                  <Stethoscope className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                    Care Journey Preview
                  </p>
                  <p className="text-sm font-semibold text-slate-900">
                    Consultation &amp; Follow-Up
                  </p>
                </div>
              </div>
              <Badge variant="primary" dot>
                Doctor Approved
              </Badge>
            </div>

            {/* Illustrative Doctor & Slot Selection */}
            <div className="mt-5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Avatar name="Dr. Maya Lin" size="lg" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      Illustrative Doctor Profile
                    </p>
                    <p className="text-xs text-slate-500">
                      General &amp; Family Medicine
                    </p>
                  </div>
                </div>
                <Badge variant="teal">Available</Badge>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <div className="flex items-center gap-2 rounded-lg border border-sky-200 bg-sky-50/70 px-3 py-2 text-xs font-medium text-sky-800">
                  <Video className="h-3.5 w-3.5 text-sky-600" aria-hidden="true" />
                  <span>Virtual Visit</span>
                </div>
                <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600">
                  <Building2
                    className="h-3.5 w-3.5 text-slate-500"
                    aria-hidden="true"
                  />
                  <span>In-Person Clinic</span>
                </div>
              </div>

              <div className="mt-4">
                <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-slate-500">
                  <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  Available Appointment Slots
                </p>
                <div className="grid grid-cols-3 gap-2 text-center text-xs font-medium">
                  <span className="rounded-lg border border-slate-200 bg-white py-2 text-slate-600">
                    09:30 AM
                  </span>
                  <span className="rounded-lg bg-sky-600 py-2 font-semibold text-white shadow-xs">
                    11:00 AM
                  </span>
                  <span className="rounded-lg border border-slate-200 bg-white py-2 text-slate-600">
                    02:30 PM
                  </span>
                </div>
              </div>
            </div>

            {/* Connected Patient Workflow Cards */}
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="flex items-start gap-3 rounded-xl border border-slate-200/90 bg-white p-3.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-teal-100 bg-teal-50 text-teal-600">
                  <MessageSquare className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900">
                    Doctor Messaging
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Ask pre-visit and follow-up care questions.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-xl border border-slate-200/90 bg-white p-3.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-sky-100 bg-sky-50 text-sky-600">
                  <FileText className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900">
                    Prescriptions &amp; Reports
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Review issued prescriptions and visit records.
                  </p>
                </div>
              </div>
            </div>

            {/* Footer Status Bar */}
            <div className="mt-4 flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <CalendarCheck
                  className="h-4 w-4 text-teal-600"
                  aria-hidden="true"
                />
                Structured booking &amp; payment overview
              </span>
              <span className="text-[11px] text-slate-400">Sample UI</span>
            </div>
          </Card>
        </div>
      </div>
    </section>
  );
}
