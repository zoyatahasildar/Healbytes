import type { Metadata } from "next";
import {
  ConsultationOptionsSection,
  FeaturesSection,
  HeroSection,
  HowItWorksSection,
  LandingFooter,
  LandingNavbar,
  TrustSection,
  WelcomeSplash,
} from "@/components/landing";

export const metadata: Metadata = {
  title: {
    absolute: "HealBytes — Healthcare That Puts You First",
  },
  description:
    "Connect with trusted doctors, manage your health records, book consultations, and stay informed — all in one place.",
};

export default function HomePage() {
  return (
    <div id="top" className="flex min-h-screen flex-col bg-[#f6f9fb] text-[#0b1f3a]">
      <WelcomeSplash />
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
