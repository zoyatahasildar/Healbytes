import type { Metadata } from "next";
import { ProtectedPatientRoute } from "@/components/auth";
import { PatientShell } from "@/components/layout";
import { PatientMessagesWorkspace } from "@/components/patient";

export const metadata: Metadata = {
  title: "Messages",
};

export default function PatientMessagesPage() {
  return (
    <ProtectedPatientRoute>
      <PatientShell>
        <PatientMessagesWorkspace />
      </PatientShell>
    </ProtectedPatientRoute>
  );
}
