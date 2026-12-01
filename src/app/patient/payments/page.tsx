import type { Metadata } from "next";
import { ProtectedPatientRoute } from "@/components/auth";
import { PatientShell } from "@/components/layout";
import { PatientPaymentsWorkspace } from "@/components/patient";

export const metadata: Metadata = {
  title: "Payments",
};

export default function PatientPaymentsPage() {
  return (
    <ProtectedPatientRoute>
      <PatientShell>
        <PatientPaymentsWorkspace />
      </PatientShell>
    </ProtectedPatientRoute>
  );
}
