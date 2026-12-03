import { CalendarCheck, Search, Stethoscope } from "lucide-react";
import { Badge } from "@/components/ui";

const STEPS = [
  {
    step: "01",
    icon: Search,
    title: "Find your doctor",
    description:
      "Search by name, medical specialty, consultation mode, or fee in INR. Check verified credentials and open time slots.",
  },
  {
    step: "02",
    icon: CalendarCheck,
    title: "Request your time slot",
    description:
      "Choose an available date and time, add a short note on why you are visiting, and submit your request in one tap.",
  },
  {
    step: "03",
    icon: Stethoscope,
    title: "Consult & stay informed",
    description:
      "Meet in-clinic or via your virtual link, message your doctor, and view your prescriptions and medical records anytime.",
  },
] as const;

export function HowItWorksSection() {
  return (
    <section
      id="how-it-works"
      aria-labelledby="how-it-works-heading"
      className="border-b border-slate-200/80 bg-[#edf4f8]/65 py-16 sm:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <Badge variant="primary" dot className="mb-3.5">
            How HealBytes Works
          </Badge>
          <h2
            id="how-it-works-heading"
            className="text-3xl font-bold tracking-tight text-[#0b1f3a] sm:text-4xl"
          >
            Three simple steps to better care
          </h2>
          <p className="mt-3 text-base leading-relaxed text-slate-600 sm:text-lg">
            Designed so anyone — including first-time visitors and elderly
            patients — can book and manage care effortlessly.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
          {STEPS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.step}
                className="hb-interactive-card relative rounded-3xl border border-slate-200/85 bg-white p-7 shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-50 text-sky-600">
                    <Icon className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <span className="text-3xl font-bold tracking-tight text-slate-200">
                    {item.step}
                  </span>
                </div>
                <h3 className="mt-5 text-xl font-bold text-[#0b1f3a]">
                  {item.title}
                </h3>
                <p className="mt-2.5 text-[15px] leading-relaxed text-slate-600">
                  {item.description}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
