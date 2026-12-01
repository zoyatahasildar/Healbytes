import type { Metadata } from "next";
import { ProtectedDoctorRoute } from "@/components/auth";
import { DoctorConsultationsWorkspace } from "@/components/doctor";

export const metadata: Metadata = {
  title: "Consultations",
};

export default function DoctorConsultationsPage() {
  return (
    <ProtectedDoctorRoute>
      <DoctorConsultationsWorkspace />
    </ProtectedDoctorRoute>
  );
}
