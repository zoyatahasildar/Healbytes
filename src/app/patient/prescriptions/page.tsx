import type { Metadata } from "next";
import { ProtectedPatientRoute } from "@/components/auth";
import { PatientShell } from "@/components/layout";
import { PatientPrescriptionsWorkspace } from "@/components/patient";

export const metadata: Metadata = {
  title: "Prescriptions",
};

export default function PatientPrescriptionsPage() {
  return (
    <ProtectedPatientRoute>
      <PatientShell>
        <PatientPrescriptionsWorkspace />
      </PatientShell>
    </ProtectedPatientRoute>
  );
}
