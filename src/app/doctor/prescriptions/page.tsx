import type { Metadata } from "next";
import { ProtectedDoctorRoute } from "@/components/auth";
import { DoctorPrescriptionsWorkspace } from "@/components/doctor";

export const metadata: Metadata = {
  title: "Prescriptions",
};

export default function DoctorPrescriptionsPage() {
  return (
    <ProtectedDoctorRoute>
      <DoctorPrescriptionsWorkspace />
    </ProtectedDoctorRoute>
  );
}
