import {
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Search,
  type LucideIcon,
} from "lucide-react";
import { Badge, Card } from "@/components/ui";
import { cn } from "@/lib/cn";

interface StepItem {
  step: string;
  title: string;
  description: string;
  icon: LucideIcon;
  accent: "sky" | "teal";
}

const STEPS: StepItem[] = [
  {
    step: "01",
    title: "Discover a doctor",
    description:
      "Browse doctors by specialty, consultation mode, and profile details to choose a clinician suited to your visit.",
    icon: Search,
    accent: "sky",
  },
  {
    step: "02",
    title: "Choose an available slot",
    description:
      "Select an open appointment date and time window from the doctor's schedule and send your request.",
    icon: CalendarClock,
    accent: "teal",
  },
  {
    step: "03",
    title: "Wait for doctor approval",
    description:
      "Your doctor reviews the appointment request and confirms your booking so both schedules stay aligned.",
    icon: CheckCircle2,
    accent: "sky",
  },
  {
    step: "04",
    title: "Attend & access records",
    description:
      "Complete your in-person or virtual consultation, then view prescriptions, notes, and medical reports anytime.",
    icon: ClipboardCheck,
    accent: "teal",
  },
];

export function HowItWorksSection() {
  return (
    <section
      id="how-it-works"
      aria-labelledby="how-it-works-heading"
      className="scroll-mt-20 border-y border-slate-200/80 bg-white py-16 sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <Badge variant="teal" className="mb-3">
            How It Works
          </Badge>
          <h2
            id="how-it-works-heading"
            className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl"
          >
            A clear four-step path from booking to follow-up
          </h2>
          <p className="mt-3 text-base text-slate-600">
            Every appointment follows a transparent request, approval, and
            record-keeping flow.
          </p>
        </div>

        <ol className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.step} className="flex">
                <Card
                  padding="lg"
                  className="flex w-full flex-col rounded-2xl bg-slate-50/50"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span
                      className={cn(
                        "flex h-10 w-10 items-center justify-center rounded-xl border",
                        item.accent === "teal"
                          ? "border-teal-100 bg-teal-50 text-teal-600"
                          : "border-sky-100 bg-sky-50 text-sky-600"
                      )}
                    >
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="font-mono text-sm font-semibold text-slate-400">
                      Step {item.step}
                    </span>
                  </div>

                  <h3 className="mt-5 text-base font-semibold tracking-tight text-slate-900">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {item.description}
                  </p>
                </Card>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
