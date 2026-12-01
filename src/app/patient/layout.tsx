import * as React from "react";
import type { Metadata } from "next";
import { PatientAuthProvider } from "@/context";

export const metadata: Metadata = {
  title: {
    default: "HealBytes Patient Portal",
    template: "%s | HealBytes Patient Portal",
  },
  description:
    "Patient workspace for HealBytes to book consultations, view prescriptions, and manage medical records.",
};

export default function PatientLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <PatientAuthProvider>{children}</PatientAuthProvider>;
}
