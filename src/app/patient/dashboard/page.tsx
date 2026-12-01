import type { Metadata } from "next";
import { ProtectedPatientRoute } from "@/components/auth";
import { PatientShell } from "@/components/layout";
import { PatientDashboardWorkspace } from "@/components/patient";

export const metadata: Metadata = {
  title: "Patient Dashboard",
};

export default function PatientDashboardPage() {
  return (
    <ProtectedPatientRoute>
      <PatientShell>
        <PatientDashboardWorkspace />
      </PatientShell>
    </ProtectedPatientRoute>
  );
}
