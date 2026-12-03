import Link from "next/link";
import {
  ArrowRight,
  Bell,
  CalendarCheck,
  FileText,
  FolderHeart,
  HeartHandshake,
  MessageSquare,
  Search,
} from "lucide-react";
import { PUBLIC_ROUTES } from "@/constants/public-routes";
import { Badge, Card, CardContent } from "@/components/ui";

const SIMPLE_PILLARS = [
  {
    icon: Search,
    badge: "Find Trusted Doctors",
    title: "Search verified specialists with clear fees",
    description:
      "Browse doctors by specialization, consultation mode, fee range, and open appointment slots — with no hidden surprises.",
    tone: "bg-sky-50 text-sky-600 border-sky-100",
    href: PUBLIC_ROUTES.doctors,
    cta: "Browse directory",
  },
  {
    icon: CalendarCheck,
    badge: "Book Effortlessly",
    title: "Pick a date and slot in seconds",
    description:
      "Select in-person or virtual care, choose a convenient time slot, and track approval, rescheduling, and visit status.",
    tone: "bg-teal-50 text-teal-600 border-teal-100",
    href: PUBLIC_ROUTES.doctors,
    cta: "See available slots",
  },
  {
    icon: FolderHeart,
    badge: "Medical Records",
    title: "Your health documents in one place",
    description:
      "Upload lab reports, scans, and visit summaries once and view PDFs or images whenever you or your doctor need them.",
    tone: "bg-emerald-50 text-emerald-600 border-emerald-100",
    href: PUBLIC_ROUTES.patientLogin,
    cta: "Open patient portal",
  },
  {
    icon: FileText,
    badge: "Digital Prescriptions",
    title: "Clear medicines, dosage, and instructions",
    description:
      "Review doctor-issued prescriptions with medicine names, frequencies, durations, and printable views anytime.",
    tone: "bg-sky-50 text-sky-700 border-sky-100",
    href: PUBLIC_ROUTES.patientLogin,
    cta: "View prescriptions",
  },
  {
    icon: MessageSquare,
    badge: "Messages & Alerts",
    title: "Stay connected with your care team",
    description:
      "Direct patient-doctor messaging and real-time notifications keep you informed on approvals, prescriptions, and follow-ups.",
    tone: "bg-cyan-50 text-cyan-700 border-cyan-100",
    href: PUBLIC_ROUTES.patientLogin,
    cta: "Sign in to message",
  },
  {
    icon: Bell,
    badge: "Elderly-Friendly Design",
    title: "Simple words, large buttons, zero clutter",
    description:
      "Designed for patients of all ages with readable typography, clear labels, and step-by-step guidance.",
    tone: "bg-teal-50 text-teal-700 border-teal-100",
    href: PUBLIC_ROUTES.patientRegister,
    cta: "Create free account",
  },
] as const;

export function FeaturesSection() {
  return (
    <section
      id="explore"
      aria-labelledby="features-heading"
      className="border-b border-slate-200/80 bg-[#f6f9fb] py-16 sm:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section 1: Healthcare made simple */}
        <div className="mx-auto max-w-3xl text-center">
          <Badge variant="primary" dot className="mb-3.5">
            Healthcare Made Simple
          </Badge>
          <h2
            id="features-heading"
            className="text-3xl font-bold tracking-tight text-[#0b1f3a] sm:text-4xl"
          >
            Everything you need for calm, connected care
          </h2>
          <p className="mt-4 text-base leading-relaxed text-slate-600 sm:text-lg">
            From finding the right specialist to reviewing your prescriptions
            and lab reports, HealBytes keeps every step straightforward.
          </p>
        </div>

        {/* Sections 2, 3, 4, 5, 7 */}
        <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {SIMPLE_PILLARS.map((item) => {
            const Icon = item.icon;
            return (
              <Card
                key={item.badge}
                padding="lg"
                className="hb-interactive-card flex flex-col justify-between border-slate-200/85 bg-white"
              >
                <CardContent className="p-0">
                  <div className="flex items-center justify-between gap-3">
                    <span
                      className={`flex h-12 w-12 items-center justify-center rounded-2xl border ${item.tone}`}
                    >
                      <Icon className="h-6 w-6" aria-hidden="true" />
                    </span>
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                      {item.badge}
                    </span>
                  </div>

                  <h3 className="mt-5 text-lg font-bold text-[#0b1f3a]">
                    {item.title}
                  </h3>
                  <p className="mt-2.5 text-[15px] leading-relaxed text-slate-600">
                    {item.description}
                  </p>
                </CardContent>

                <div className="mt-6 border-t border-slate-100 pt-4">
                  <Link
                    href={item.href}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-sky-700 transition-colors hover:text-sky-900"
                  >
                    {item.cta}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </Card>
            );
          })}
        </div>

        {/* Visual Split Spotlight: Records & Prescriptions */}
        <div className="mt-14 grid items-center gap-8 rounded-3xl border border-slate-200/85 bg-white p-6 shadow-sm sm:p-10 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full bg-teal-50 px-3.5 py-1 text-xs font-semibold text-teal-700">
              <HeartHandshake className="h-4 w-4" aria-hidden="true" />
              Continuity of Care
            </div>
            <h3 className="mt-4 text-2xl font-bold tracking-tight text-[#0b1f3a] sm:text-3xl">
              Your medical records &amp; prescriptions, always ready
            </h3>
            <p className="mt-3 text-base leading-relaxed text-slate-600">
              No more searching through paper folders or messaging apps before a
              visit. View uploaded lab PDFs, diagnostic images, and active
              prescriptions in one organized library.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href={PUBLIC_ROUTES.patientLogin}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-700"
              >
                Access Your Records
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href={PUBLIC_ROUTES.doctors}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-5 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100"
              >
                Find a Doctor
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-100">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/hero-clinical.jpg"
                alt="Doctor reviewing digital medical records and prescriptions with a patient"
                width={1280}
                height={720}
                decoding="async"
                className="h-64 w-full object-cover object-center sm:h-72"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
