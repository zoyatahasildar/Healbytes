import Link from "next/link";
import {
  ArrowRight,
  CalendarCheck,
  CheckCircle2,
  Compass,
  Search,
  ShieldCheck,
  Stethoscope,
  Video,
} from "lucide-react";
import { PUBLIC_ROUTES } from "@/constants/public-routes";

const HERO_HIGHLIGHTS = [
  "Verified specialists",
  "In-person & virtual visits",
  "Records & prescriptions in one place",
] as const;

export function HeroSection() {
  return (
    <section
      aria-labelledby="hero-heading"
      className="relative overflow-hidden border-b border-slate-200/80 bg-[#0b1f3a]"
    >
      {/* Full-width Photographic Background */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/doctor-patient-hero.jpg"
        alt="A warm physician speaking attentively with a patient in a bright, modern medical clinic"
        width={1600}
        height={900}
        decoding="async"
        className="absolute inset-0 h-full w-full object-cover object-center"
      />

      {/* Soft layered readability overlay */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-r from-[#0b1f3a]/92 via-[#0b1f3a]/76 to-[#0b1f3a]/30"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-[#0b1f3a]/70 via-transparent to-[#0b1f3a]/30"
      />

      <div className="relative z-10 mx-auto grid max-w-7xl items-center gap-10 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-12 lg:px-8 lg:py-28">
        <div className="hb-animate-fade-up max-w-2xl lg:col-span-7">
          <span className="inline-flex items-center gap-2 rounded-full border border-teal-300/35 bg-teal-400/15 px-4 py-1.5 text-xs font-semibold tracking-wide text-teal-100 backdrop-blur-md">
            <ShieldCheck className="h-4 w-4 text-teal-300" aria-hidden="true" />
            Modern, Patient-First Healthcare
          </span>

          <h1
            id="hero-heading"
            className="mt-5 text-4xl font-bold tracking-tight text-white sm:text-5xl lg:text-[3.5rem] lg:leading-[1.08]"
          >
            Healthcare That Puts You First.
          </h1>

          <p className="mt-5 max-w-xl text-base leading-relaxed text-sky-100/95 sm:text-lg">
            Connect with trusted doctors, manage your health records, book
            consultations, and stay informed — all in one place.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3.5">
            <Link
              href={PUBLIC_ROUTES.doctors}
              className="inline-flex min-h-[48px] items-center justify-center gap-2.5 rounded-xl bg-gradient-to-b from-sky-400 to-sky-600 px-7 py-3 text-base font-semibold text-white shadow-[0_12px_28px_-8px_rgba(14,165,233,0.65)] transition-all hover:from-sky-500 hover:to-sky-700"
            >
              <Search className="h-5 w-5" aria-hidden="true" />
              Find a Doctor
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>

            <Link
              href="#explore"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-white/30 bg-white/12 px-6 py-3 text-base font-semibold text-white backdrop-blur-md transition-all hover:bg-white/22"
            >
              <Compass className="h-5 w-5 text-teal-200" aria-hidden="true" />
              Explore HealBytes
            </Link>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-4 text-sm text-sky-100/90">
            <Link
              href={PUBLIC_ROUTES.patientLogin}
              className="font-medium underline decoration-sky-300/60 underline-offset-4 transition-colors hover:text-white"
            >
              Patient Sign In
            </Link>
            <span aria-hidden="true" className="text-white/35">
              •
            </span>
            <Link
              href={PUBLIC_ROUTES.doctorLogin}
              className="inline-flex items-center gap-1.5 font-medium text-teal-200 underline decoration-teal-300/60 underline-offset-4 transition-colors hover:text-white"
            >
              <Stethoscope className="h-4 w-4" aria-hidden="true" />
              Doctor Portal
            </Link>
          </div>

          <ul
            aria-label="Platform highlights"
            className="mt-8 flex flex-wrap gap-x-6 gap-y-2.5 border-t border-white/15 pt-6 text-sm text-sky-50/90"
          >
            {HERO_HIGHLIGHTS.map((item) => (
              <li key={item} className="inline-flex items-center gap-2">
                <CheckCircle2
                  className="h-4 w-4 shrink-0 text-teal-300"
                  aria-hidden="true"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Frosted Clinical Summary Card */}
        <div className="lg:col-span-5">
          <div className="hb-glass-card rounded-3xl border border-white/40 p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200/80 pb-4">
              <div>
                <p className="text-xs font-semibold tracking-wider text-teal-700 uppercase">
                  Connected Care Experience
                </p>
                <p className="mt-0.5 text-lg font-bold text-[#0b1f3a]">
                  Everything in One Place
                </p>
              </div>
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-50 text-sky-600">
                <CalendarCheck className="h-6 w-6" aria-hidden="true" />
              </span>
            </div>

            <div className="mt-5 space-y-3.5">
              <div className="flex items-start gap-3.5 rounded-2xl border border-slate-200/80 bg-white/85 p-3.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                  <Search className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-[#0b1f3a]">
                    Discover Verified Doctors
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                    Filter by specialty, consultation fee in INR, and real-time
                    slot availability.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5 rounded-2xl border border-slate-200/80 bg-white/85 p-3.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
                  <Video className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-[#0b1f3a]">
                    In-Person or Virtual Visits
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                    Choose clinic appointments or secure video consultations
                    with clear join links.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5 rounded-2xl border border-slate-200/80 bg-white/85 p-3.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-[#0b1f3a]">
                    Records, Prescriptions &amp; Messaging
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                    View prescriptions, lab documents, and doctor messages
                    anytime.
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-between rounded-2xl bg-[#0b1f3a] px-4 py-3 text-white">
              <span className="text-xs font-medium text-sky-100">
                Ready to book your next visit?
              </span>
              <Link
                href={PUBLIC_ROUTES.doctors}
                className="inline-flex items-center gap-1 text-xs font-semibold text-teal-300 hover:text-teal-200"
              >
                Browse Doctors
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
