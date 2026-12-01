import Link from "next/link";
import { PUBLIC_ROUTES } from "@/constants/public-routes";
import { LandingLogo } from "./LandingLogo";

const NAVIGATION_LINKS = [
  { label: "Home", href: "/#top" },
  { label: "About", href: "/#about" },
  { label: "Services", href: "/#services" },
  { label: "How It Works", href: "/#how-it-works" },
] as const;

const PATIENT_LINKS = [
  { label: "Find a Doctor", href: PUBLIC_ROUTES.doctors },
  { label: "Patient Sign In", href: PUBLIC_ROUTES.patientLogin },
  { label: "Create Patient Account", href: PUBLIC_ROUTES.patientRegister },
] as const;

export function LandingFooter() {
  return (
    <footer className="border-t border-slate-200/90 bg-gradient-to-b from-white to-slate-50/80">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2 lg:col-span-1">
            <LandingLogo />
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-slate-500">
              A healthcare appointment and communication platform connecting
              patients and doctors for in-person and virtual care.
            </p>
          </div>

          <div>
            <h2 className="text-xs font-semibold tracking-wider text-slate-900 uppercase">
              Navigation
            </h2>
            <ul className="mt-4 space-y-2.5">
              {NAVIGATION_LINKS.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="text-sm text-slate-600 transition-colors hover:text-sky-600"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className="text-xs font-semibold tracking-wider text-slate-900 uppercase">
              Patients
            </h2>
            <ul className="mt-4 space-y-2.5">
              {PATIENT_LINKS.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="text-sm text-slate-600 transition-colors hover:text-sky-600"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className="text-xs font-semibold tracking-wider text-slate-900 uppercase">
              Clinicians
            </h2>
            <ul className="mt-4 space-y-2.5">
              <li>
                <Link
                  href={PUBLIC_ROUTES.doctorLogin}
                  className="text-sm font-medium text-teal-700 transition-colors hover:text-teal-800"
                >
                  Doctor Portal Sign In
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-slate-100 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center">
          <p>&copy; 2026 HealBytes. Healthcare appointment and care platform.</p>
          <p>In-person &amp; virtual consultations</p>
        </div>
      </div>
    </footer>
  );
}
