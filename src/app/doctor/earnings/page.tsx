import type { Metadata } from "next";
import { ProtectedDoctorRoute } from "@/components/auth";
import { DoctorEarningsWorkspace } from "@/components/doctor";

export const metadata: Metadata = {
  title: "Earnings",
};

export default function DoctorEarningsPage() {
  return (
    <ProtectedDoctorRoute>
      <DoctorEarningsWorkspace />
    </ProtectedDoctorRoute>
  );
}
