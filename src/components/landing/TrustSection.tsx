import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  HeartHandshake,
  Lock,
  Search,
  ShieldCheck,
  Stethoscope,
} from "lucide-react";
import { PUBLIC_ROUTES } from "@/constants/public-routes";
import { Badge } from "@/components/ui";

const TRUST_POINTS = [
  {
    icon: ShieldCheck,
    title: "Verified doctor profiles",
    description:
      "Credentials, qualifications, consultation modes, and fees are presented clearly without fabricated ratings.",
  },
  {
    icon: Lock,
    title: "Role-protected privacy",
    description:
      "Patient records, prescriptions, and messages stay scoped strictly to authorized patients and their doctors.",
  },
  {
    icon: HeartHandshake,
    title: "Built for real readability",
    description:
      "Large buttons, plain English, and clear step-by-step confirmations make care accessible for every age group.",
  },
] as const;

export function TrustSection() {
  return (
    <>
      {/* Section 9: Why patients trust HealBytes */}
      <section
        id="about"
        aria-labelledby="trust-heading"
        className="border-b border-slate-200/80 bg-white py-16 sm:py-24"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <Badge variant="teal" dot className="mb-3.5">
              Why Patients Trust HealBytes
            </Badge>
            <h2
              id="trust-heading"
              className="text-3xl font-bold tracking-tight text-[#0b1f3a] sm:text-4xl"
            >
              Built around clarity, safety, and human care
            </h2>
            <p className="mt-3 text-base leading-relaxed text-slate-600 sm:text-lg">
              Every part of HealBytes is crafted to feel calm, transparent, and
              dependable for patients and families.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
            {TRUST_POINTS.map((point) => {
              const Icon = point.icon;
              return (
                <div
                  key={point.title}
                  className="rounded-3xl border border-slate-200/85 bg-[#f6f9fb] p-7"
                >
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-teal-600 shadow-xs">
                    <Icon className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <h3 className="mt-5 text-lg font-bold text-[#0b1f3a]">
                    {point.title}
                  </h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-slate-600">
                    {point.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section 10: Doctor partnership section */}
      <section
        aria-labelledby="doctor-partnership-heading"
        className="border-b border-slate-200/80 bg-[#f6f9fb] py-16 sm:py-24"
      >
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <div className="lg:col-span-6">
            <Badge variant="primary" dot className="mb-3.5">
              For Doctors &amp; Clinics
            </Badge>
            <h2
              id="doctor-partnership-heading"
              className="text-3xl font-bold tracking-tight text-[#0b1f3a] sm:text-4xl"
            >
              A calmer clinical workspace for your practice
            </h2>
            <p className="mt-4 text-base leading-relaxed text-slate-600 sm:text-lg">
              Manage daily schedules, approve or reschedule appointments, review
              patient records, issue digital prescriptions, and track
              consultation earnings in one dedicated Doctor Portal.
            </p>

            <ul className="mt-6 space-y-3 text-[15px] text-slate-700">
              <li className="flex items-center gap-2.5">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-teal-600" />
                <span>Weekly availability &amp; date overrides</span>
              </li>
              <li className="flex items-center gap-2.5">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-teal-600" />
                <span>Authorized patient directory &amp; shared records</span>
              </li>
              <li className="flex items-center gap-2.5">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-teal-600" />
                <span>Structured prescription drafting &amp; issuance</span>
              </li>
            </ul>

            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href={PUBLIC_ROUTES.doctorLogin}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-teal-600 px-6 py-3 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-teal-700"
              >
                <Stethoscope className="h-4 w-4" aria-hidden="true" />
                Doctor Sign In
              </Link>
              <Link
                href="/doctor/register"
                className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50"
              >
                Join as a Doctor
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-3xl border border-slate-200/85 bg-white p-2.5 shadow-lg">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/doctor-partnership.jpg"
                alt="Two doctors collaborating over a clinical tablet in a bright medical office"
                width={1280}
                height={720}
                decoding="async"
                className="h-72 w-full rounded-2xl object-cover object-center sm:h-80"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Section 11: Strong final CTA */}
      <section className="bg-gradient-to-br from-[#0b1f3a] via-[#0e345a] to-[#0f766e] py-16 text-white sm:py-20">
        <div className="mx-auto max-w-5xl px-4 text-center sm:px-6 lg:px-8">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Ready to take charge of your healthcare?
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-sky-100/90 sm:text-lg">
            Find a verified doctor in minutes, or sign in to view your
            appointments, prescriptions, and medical records.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <Link
              href={PUBLIC_ROUTES.doctors}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-white px-7 py-3 text-base font-semibold text-[#0b1f3a] shadow-lg transition-colors hover:bg-sky-50"
            >
              <Search className="h-5 w-5 text-sky-600" aria-hidden="true" />
              Find a Doctor
            </Link>
            <Link
              href={PUBLIC_ROUTES.patientRegister}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-white/35 bg-white/10 px-7 py-3 text-base font-semibold text-white backdrop-blur-md transition-colors hover:bg-white/20"
            >
              Create Patient Account
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
