import Link from "next/link";
import { ArrowRight, Building2, CheckCircle2, Video } from "lucide-react";
import { PUBLIC_ROUTES } from "@/constants/public-routes";
import { Badge } from "@/components/ui";

export function ConsultationOptionsSection() {
  return (
    <section
      id="services"
      aria-labelledby="consultation-heading"
      className="border-b border-slate-200/80 bg-white py-16 sm:py-24"
    >
      <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
        <div className="lg:col-span-6">
          <div className="relative overflow-hidden rounded-3xl border border-slate-200/85 bg-slate-100 shadow-lg">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/virtual-care.jpg"
              alt="Patient speaking comfortably with a physician during a virtual video consultation"
              width={1280}
              height={720}
              decoding="async"
              className="h-72 w-full object-cover object-center sm:h-96"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0b1f3a]/65 via-transparent to-transparent" />
            <div className="hb-glass-card absolute right-4 bottom-4 left-4 flex items-center justify-between gap-3 rounded-2xl border border-white/70 p-4 shadow-md">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-600 text-white">
                  <Video className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-bold text-[#0b1f3a]">
                    Virtual &amp; In-Clinic Consultations
                  </p>
                  <p className="text-xs text-slate-600">
                    Direct meeting links appear when approved by your doctor
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6">
          <Badge variant="teal" dot className="mb-3.5">
            Flexible Consultation Modes
          </Badge>
          <h2
            id="consultation-heading"
            className="text-3xl font-bold tracking-tight text-[#0b1f3a] sm:text-4xl"
          >
            Care from home or in the clinic — your choice
          </h2>
          <p className="mt-4 text-base leading-relaxed text-slate-600 sm:text-lg">
            Whether you prefer an in-person examination or a convenient virtual
            consultation, HealBytes lets you filter doctors by consultation mode
            and see exact availability before requesting an appointment.
          </p>

          <div className="mt-7 grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-sky-100 bg-sky-50/60 p-5">
              <div className="flex items-center gap-2.5 text-sky-800">
                <Video className="h-5 w-5 text-sky-600" aria-hidden="true" />
                <h3 className="text-base font-bold">Virtual Consultations</h3>
              </div>
              <ul className="mt-3 space-y-2 text-sm text-slate-700">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
                  <span>Join from phone or computer</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
                  <span>Ideal for follow-ups &amp; reports</span>
                </li>
              </ul>
            </div>

            <div className="rounded-2xl border border-teal-100 bg-teal-50/60 p-5">
              <div className="flex items-center gap-2.5 text-teal-800">
                <Building2 className="h-5 w-5 text-teal-600" aria-hidden="true" />
                <h3 className="text-base font-bold">In-Person Visits</h3>
              </div>
              <ul className="mt-3 space-y-2 text-sm text-slate-700">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                  <span>Clear clinic address &amp; time slot</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                  <span>Digital prescriptions saved after visit</span>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-7">
            <Link
              href={PUBLIC_ROUTES.doctors}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#0b1f3a] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-slate-800"
            >
              Find Available Doctors
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
