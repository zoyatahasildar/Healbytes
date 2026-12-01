import Link from "next/link";
import {
  ArrowRight,
  CalendarCheck2,
  FolderKanban,
  MessagesSquare,
  Stethoscope,
  type LucideIcon,
} from "lucide-react";
import { Badge, Card } from "@/components/ui";
import { PUBLIC_ROUTES } from "@/constants/public-routes";
import { cn } from "@/lib/cn";

interface ConveniencePillar {
  title: string;
  description: string;
  icon: LucideIcon;
  accent: "sky" | "teal";
}

const PILLARS: ConveniencePillar[] = [
  {
    title: "Convenient Appointment Management",
    description:
      "Request appointments online, check doctor approval updates without phone queues, and keep upcoming and past visits organized in one schedule.",
    icon: CalendarCheck2,
    accent: "sky",
  },
  {
    title: "Organized Medical Records",
    description:
      "Access prescriptions, clinical notes, and shared medical reports grouped clearly alongside each consultation so important details are easy to find.",
    icon: FolderKanban,
    accent: "teal",
  },
  {
    title: "Accessible Doctor Communication",
    description:
      "Use built-in messaging to clarify instructions, share follow-up questions, and stay connected with your doctor between visits.",
    icon: MessagesSquare,
    accent: "sky",
  },
];

export function TrustSection() {
  return (
    <section
      id="about"
      aria-labelledby="about-heading"
      className="scroll-mt-20 border-t border-slate-200/80 bg-white py-16 sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <Badge variant="teal" className="mb-3">
            About HealBytes
          </Badge>
          <h2
            id="about-heading"
            className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl"
          >
            Built for clarity, convenience, and continuity of care
          </h2>
          <p className="mt-3 text-base text-slate-600">
            HealBytes keeps appointments, communication, and medical documents
            structured around each patient visit so both patients and doctors
            stay informed.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
          {PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            const isTeal = pillar.accent === "teal";

            return (
              <Card
                key={pillar.title}
                padding="lg"
                className="hb-interactive-card rounded-2xl border-slate-200/85 bg-slate-50/60 hover:border-sky-200 hover:bg-white"
              >
                <div
                  className={cn(
                    "flex h-11 w-11 items-center justify-center rounded-xl border shadow-2xs",
                    isTeal
                      ? "border-teal-100 bg-gradient-to-br from-teal-50 to-emerald-50/70 text-teal-600"
                      : "border-sky-100 bg-gradient-to-br from-sky-50 to-cyan-50/70 text-sky-600"
                  )}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>

                <h3 className="mt-5 text-lg font-semibold tracking-tight text-slate-900">
                  {pillar.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {pillar.description}
                </p>
              </Card>
            );
          })}
        </div>

        {/* Bottom Call-to-Action Banner */}
        <div className="mt-12 rounded-3xl border border-sky-200/75 bg-gradient-to-br from-sky-50 via-white to-teal-50/80 p-6 shadow-[0_14px_34px_-14px_rgba(2,132,199,0.18)] sm:p-10">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-xl">
              <h3 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                Ready to schedule your next consultation?
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 sm:text-base">
                Browse doctors by specialty, create a patient account to manage
                bookings, or sign in to the Doctor Portal if you are a clinician.
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <Link
                href={PUBLIC_ROUTES.doctors}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-sky-500 to-sky-600 px-5 text-sm font-semibold text-white shadow-[0_4px_14px_-4px_rgba(2,132,199,0.45)] transition-all hover:from-sky-600 hover:to-sky-700"
              >
                Find a Doctor
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>

              <Link
                href={PUBLIC_ROUTES.patientRegister}
                className="inline-flex h-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 shadow-xs transition-colors hover:bg-slate-50"
              >
                Get Started
              </Link>

              <Link
                href={PUBLIC_ROUTES.doctorLogin}
                className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-medium text-teal-700 transition-colors hover:bg-teal-50"
              >
                <Stethoscope className="h-4 w-4" aria-hidden="true" />
                Doctor Portal
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
