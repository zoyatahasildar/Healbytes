import type { Metadata } from "next";
import { ProtectedDoctorRoute } from "@/components/auth";
import { DashboardOverviewShell } from "@/components/doctor";

export const metadata: Metadata = {
  title: "Doctor Dashboard",
};

export default function DoctorDashboardPage() {
  return (
    <ProtectedDoctorRoute>
      <DashboardOverviewShell />
    </ProtectedDoctorRoute>
  );
}
