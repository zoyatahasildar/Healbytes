import type { Metadata } from "next";
import { ProtectedDoctorRoute } from "@/components/auth";
import { DoctorPatientsWorkspace } from "@/components/doctor";

export const metadata: Metadata = {
  title: "Patients",
};

export default function DoctorPatientsPage() {
  return (
    <ProtectedDoctorRoute>
      <DoctorPatientsWorkspace />
    </ProtectedDoctorRoute>
  );
}
