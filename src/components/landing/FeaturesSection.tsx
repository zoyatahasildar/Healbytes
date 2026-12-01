import {
  CalendarPlus,
  CreditCard,
  FileText,
  MessageSquare,
  Video,
  type LucideIcon,
} from "lucide-react";
import { Badge, Card } from "@/components/ui";
import { MEDICAL_SPECIALIZATIONS } from "@/constants/specialties";
import { cn } from "@/lib/cn";

interface FeatureItem {
  title: string;
  description: string;
  icon: LucideIcon;
  accent: "sky" | "teal";
  spanClass: string;
}

const FEATURES: FeatureItem[] = [
  {
    title: "Find Doctors & Request Appointments",
    description:
      "Search clinicians by medical specialty, review their available dates and time slots, and submit an appointment request directly.",
    icon: CalendarPlus,
    accent: "sky",
    spanClass: "lg:col-span-2",
  },
  {
    title: "In-Person or Virtual Consultations",
    description:
      "Choose between visiting a doctor at their clinic or connecting online through a virtual consultation based on your care needs.",
    icon: Video,
    accent: "teal",
    spanClass: "lg:col-span-2",
  },
  {
    title: "Communicate With Doctors",
    description:
      "Stay in touch with your doctor through direct conversation threads for visit preparation, clarifications, and follow-up guidance.",
    icon: MessageSquare,
    accent: "sky",
    spanClass: "lg:col-span-2",
  },
  {
    title: "Access Prescriptions & Medical Reports",
    description:
      "Keep digital prescriptions, dosage instructions, and consultation reports organized in one place so you can reference them anytime.",
    icon: FileText,
    accent: "teal",
    spanClass: "lg:col-span-3",
  },
  {
    title: "Manage Appointments & Payments",
    description:
      "Track pending doctor approvals, upcoming visits, past consultation history, and payment records from a unified patient dashboard.",
    icon: CreditCard,
    accent: "sky",
    spanClass: "lg:col-span-3",
  },
];

const FEATURED_SPECIALTIES = MEDICAL_SPECIALIZATIONS.slice(0, 6);

export function FeaturesSection() {
  return (
    <section
      id="services"
      aria-labelledby="services-heading"
      className="scroll-mt-20 bg-slate-50 py-16 sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <Badge variant="primary" className="mb-3">
            Platform Services
          </Badge>
          <h2
            id="services-heading"
            className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl"
          >
            Everything you need for coordinated patient care
          </h2>
          <p className="mt-3 text-base text-slate-600">
            Designed to simplify how patients discover doctors, schedule
            consultations, communicate, and review clinical records.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-6">
          {FEATURES.map((feature, index) => {
            const Icon = feature.icon;
            const isLastOddOnMd = index === FEATURES.length - 1;

            return (
              <Card
                key={feature.title}
                padding="lg"
                className={cn(
                  "hb-interactive-card flex flex-col justify-between rounded-2xl border-slate-200/85 bg-white/95 hover:border-sky-200",
                  feature.spanClass,
                  isLastOddOnMd && "md:col-span-2 lg:col-span-3"
                )}
              >
                <div>
                  <div
                    className={cn(
                      "flex h-12 w-12 items-center justify-center rounded-xl border shadow-2xs",
                      feature.accent === "teal"
                        ? "border-teal-100 bg-gradient-to-br from-teal-50 to-emerald-50/70 text-teal-600"
                        : "border-sky-100 bg-gradient-to-br from-sky-50 to-cyan-50/70 text-sky-600"
                    )}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>

                  <h3 className="mt-5 text-lg font-semibold tracking-tight text-slate-900">
                    {feature.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {feature.description}
                  </p>
                </div>
              </Card>
            );
          })}
        </div>

        {/* Supported Medical Specialties Preview */}
        <div className="mt-10 rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Browse across key medical specialties
              </p>
              <p className="text-xs text-slate-500">
                Examples of care areas supported on HealBytes
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {FEATURED_SPECIALTIES.map((specialty) => (
                <span
                  key={specialty.value}
                  className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700"
                >
                  {specialty.label}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
