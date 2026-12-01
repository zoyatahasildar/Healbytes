import * as React from "react";
import type { Metadata } from "next";
import { PatientAuthProvider } from "@/context";

export const metadata: Metadata = {
  title: {
    default: "Find Doctors | HealBytes",
    template: "%s | HealBytes",
  },
  description:
    "Browse verified HealBytes doctors, filter by specialization, consultation mode, fee range, and open availability.",
};

export default function DoctorsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <PatientAuthProvider>{children}</PatientAuthProvider>;
}
