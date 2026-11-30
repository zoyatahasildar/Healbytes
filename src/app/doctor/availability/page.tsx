import type { Metadata } from "next";
import { ProtectedDoctorRoute } from "@/components/auth";
import { DoctorAvailabilityWorkspace } from "@/components/doctor";

export const metadata: Metadata = {
  title: "Availability",
};

export default function DoctorAvailabilityPage() {
  return (
    <ProtectedDoctorRoute>
      <DoctorAvailabilityWorkspace />
    </ProtectedDoctorRoute>
  );
}
