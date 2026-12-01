import type { Metadata } from "next";
import {
  ConsultationOptionsSection,
  FeaturesSection,
  HeroSection,
  HowItWorksSection,
  LandingFooter,
  LandingNavbar,
  TrustSection,
} from "@/components/landing";

export const metadata: Metadata = {
  title: {
    absolute: "HealBytes — Healthcare Appointments & Communication",
  },
  description:
    "Discover trusted doctors, request in-person or virtual consultations, communicate with your care team, and manage prescriptions, medical reports, and payments.",
};

export default function HomePage() {
  return (
    <div id="top" className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <LandingNavbar />
      <main className="flex-1">
        <HeroSection />
        <FeaturesSection />
        <HowItWorksSection />
        <ConsultationOptionsSection />
        <TrustSection />
      </main>
      <LandingFooter />
    </div>
  );
}
