import type { Metadata } from "next";
import { ProtectedPatientRoute } from "@/components/auth";
import { PatientShell } from "@/components/layout";
import { PatientAppointmentsWorkspace } from "@/components/patient";

export const metadata: Metadata = {
  title: "Appointments",
};

export default function PatientAppointmentsPage() {
  return (
    <ProtectedPatientRoute>
      <PatientShell>
        <PatientAppointmentsWorkspace />
      </PatientShell>
    </ProtectedPatientRoute>
  );
}
