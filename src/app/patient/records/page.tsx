import type { Metadata } from "next";
import { ProtectedPatientRoute } from "@/components/auth";
import { PatientShell } from "@/components/layout";
import { PatientMedicalRecordsWorkspace } from "@/components/patient";

export const metadata: Metadata = {
  title: "Medical Records",
};

export default function PatientRecordsPage() {
  return (
    <ProtectedPatientRoute>
      <PatientShell>
        <PatientMedicalRecordsWorkspace />
      </PatientShell>
    </ProtectedPatientRoute>
  );
}
