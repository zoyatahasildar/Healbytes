import type { Metadata } from "next";
import { ProtectedDoctorRoute } from "@/components/auth";
import { DoctorAppointmentsWorkspace } from "@/components/doctor";

export const metadata: Metadata = {
  title: "Appointments",
};

export default function DoctorAppointmentsPage() {
  return (
    <ProtectedDoctorRoute>
      <DoctorAppointmentsWorkspace />
    </ProtectedDoctorRoute>
  );
}
