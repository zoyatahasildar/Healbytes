import type { Metadata } from "next";
import { Stethoscope } from "lucide-react";
import { ProtectedDoctorRoute } from "@/components/auth";
import { DoctorModuleShell } from "@/components/doctor";
import { DOCTOR_PAGE_META, DOCTOR_ROUTES } from "@/constants";

export const metadata: Metadata = {
  title: "Consultations",
};

export default function DoctorConsultationsPage() {
  const meta = DOCTOR_PAGE_META[DOCTOR_ROUTES.consultations];

  return (
    <ProtectedDoctorRoute>
      <DoctorModuleShell
        title={meta.title}
        subtitle={meta.subtitle}
        icon={Stethoscope}
        endpointHint="GET / POST /doctors/consultations"
      />
    </ProtectedDoctorRoute>
  );
}
