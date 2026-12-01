import type { Metadata } from "next";
import { ProtectedPatientRoute } from "@/components/auth";
import { PatientShell } from "@/components/layout";
import { PatientNotificationsWorkspace } from "@/components/patient";

export const metadata: Metadata = {
  title: "Notifications",
};

export default function PatientNotificationsPage() {
  return (
    <ProtectedPatientRoute>
      <PatientShell>
        <PatientNotificationsWorkspace />
      </PatientShell>
    </ProtectedPatientRoute>
  );
}
