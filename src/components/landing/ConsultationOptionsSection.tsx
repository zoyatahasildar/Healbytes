import Link from "next/link";
import {
  ArrowRight,
  Building2,
  Check,
  Video,
  type LucideIcon,
} from "lucide-react";
import { Badge, Card } from "@/components/ui";
import { PUBLIC_ROUTES } from "@/constants/public-routes";
import { cn } from "@/lib/cn";

interface ConsultationMode {
  title: string;
  badge: string;
  description: string;
  points: string[];
  icon: LucideIcon;
  accent: "sky" | "teal";
}

const CONSULTATION_MODES: ConsultationMode[] = [
  {
    title: "In-Person Appointments",
    badge: "Clinic Visit",
    description:
      "Meet your doctor face-to-face at their clinic or hospital location for hands-on assessments and routine checkups.",
    points: [
      "Well-suited for physical examinations and diagnostic checkups",
      "Clear clinic address and confirmed appointment time in your schedule",
      "Follow-up notes, prescriptions, and reports saved digitally after your visit",
    ],
    icon: Building2,
    accent: "sky",
  },
  {
    title: "Virtual Appointments",
    badge: "Online Video",
    description:
      "Consult with your doctor remotely over a video session without commuting to a clinic.",
    points: [
      "Convenient for follow-up discussions, symptom reviews, and prescription renewals",
      "Receive your consultation link as soon as your doctor approves the slot",
      "Continue messaging and review issued prescriptions or reports in one place",
    ],
    icon: Video,
    accent: "teal",
  },
];

export function ConsultationOptionsSection() {
  return (
    <section
      aria-labelledby="consultation-options-heading"
      className="bg-slate-50 py-16 sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <Badge variant="primary" className="mb-3">
              Consultation Options
            </Badge>
            <h2
              id="consultation-options-heading"
              className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl"
            >
              Choose the visit format that fits your needs
            </h2>
            <p className="mt-3 text-base text-slate-600">
              Depending on the doctor&apos;s availability and your reason for
              visiting, you can request either an in-person or virtual
              appointment.
            </p>
          </div>

          <Link
            href={PUBLIC_ROUTES.doctors}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-sky-600 transition-colors hover:text-sky-700"
          >
            Browse available doctors
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="mt-10 overflow-hidden rounded-3xl border border-slate-200/85 bg-white shadow-[0_12px_32px_-12px_rgba(15,23,42,0.08)]">
          <div className="grid items-center lg:grid-cols-12">
            <div className="relative h-64 w-full bg-slate-100 lg:col-span-5 lg:h-full lg:min-h-[260px]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/virtual-care.jpg"
                alt="Clinician conducting an online medical consultation from a bright clinic workspace"
                width={960}
                height={720}
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover object-center"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-slate-900/25 via-transparent to-transparent" />
            </div>
            <div className="p-6 sm:p-8 lg:col-span-7">
              <Badge variant="teal" dot>
                Connected Clinical Access
              </Badge>
              <h3 className="mt-3 text-lg font-semibold tracking-tight text-slate-900 sm:text-xl">
                Seamless transitions between video check-ins and clinic visits
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Whether reviewing test results from home or attending an
                in-clinic examination, both visit formats feed into one unified
                patient record, messaging thread, and prescription history.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
          {CONSULTATION_MODES.map((mode) => {
            const Icon = mode.icon;
            const isTeal = mode.accent === "teal";

            return (
              <Card
                key={mode.title}
                padding="lg"
                className="hb-interactive-card flex flex-col justify-between rounded-2xl border-slate-200/85 bg-white hover:border-sky-200"
              >
                <div>
                  <div className="flex items-start justify-between gap-4">
                    <div
                      className={cn(
                        "flex h-12 w-12 items-center justify-center rounded-xl border",
                        isTeal
                          ? "border-teal-100 bg-teal-50 text-teal-600"
                          : "border-sky-100 bg-sky-50 text-sky-600"
                      )}
                    >
                      <Icon className="h-6 w-6" aria-hidden="true" />
                    </div>
                    <Badge variant={isTeal ? "teal" : "primary"}>
                      {mode.badge}
                    </Badge>
                  </div>

                  <h3 className="mt-5 text-xl font-semibold tracking-tight text-slate-900">
                    {mode.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {mode.description}
                  </p>

                  <ul className="mt-6 space-y-3 border-t border-slate-100 pt-5">
                    {mode.points.map((point) => (
                      <li
                        key={point}
                        className="flex items-start gap-2.5 text-sm text-slate-700"
                      >
                        <span
                          className={cn(
                            "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full",
                            isTeal
                              ? "bg-teal-50 text-teal-600"
                              : "bg-sky-50 text-sky-600"
                          )}
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-7 pt-2">
                  <Link
                    href={PUBLIC_ROUTES.doctors}
                    className={cn(
                      "inline-flex h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors",
                      isTeal
                        ? "border border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100"
                        : "border border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100"
                    )}
                  >
                    Find a Doctor for {mode.badge}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </Card>
            );
          })}
        </div>
      </div>
    </section>
  );
}
