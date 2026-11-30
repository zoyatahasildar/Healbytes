import type { Metadata } from "next";
import { Wallet } from "lucide-react";
import { ProtectedDoctorRoute } from "@/components/auth";
import { DoctorModuleShell } from "@/components/doctor";
import { DOCTOR_PAGE_META, DOCTOR_ROUTES } from "@/constants";

export const metadata: Metadata = {
  title: "Earnings",
};

export default function DoctorEarningsPage() {
  const meta = DOCTOR_PAGE_META[DOCTOR_ROUTES.earnings];

  return (
    <ProtectedDoctorRoute>
      <DoctorModuleShell
        title={meta.title}
        subtitle={meta.subtitle}
        icon={Wallet}
        endpointHint="GET /doctors/earnings"
      />
    </ProtectedDoctorRoute>
  );
}
