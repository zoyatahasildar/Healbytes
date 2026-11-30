import type { Metadata } from "next";
import { MessageSquare } from "lucide-react";
import { ProtectedDoctorRoute } from "@/components/auth";
import { DoctorModuleShell } from "@/components/doctor";
import { DOCTOR_PAGE_META, DOCTOR_ROUTES } from "@/constants";

export const metadata: Metadata = {
  title: "Messages",
};

export default function DoctorMessagesPage() {
  const meta = DOCTOR_PAGE_META[DOCTOR_ROUTES.messages];

  return (
    <ProtectedDoctorRoute>
      <DoctorModuleShell
        title={meta.title}
        subtitle={meta.subtitle}
        icon={MessageSquare}
        endpointHint="GET / POST /doctors/messages"
      />
    </ProtectedDoctorRoute>
  );
}
