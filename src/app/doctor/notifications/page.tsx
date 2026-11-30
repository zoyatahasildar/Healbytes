import type { Metadata } from "next";
import { Bell } from "lucide-react";
import { ProtectedDoctorRoute } from "@/components/auth";
import { DoctorModuleShell } from "@/components/doctor";
import { DOCTOR_PAGE_META, DOCTOR_ROUTES } from "@/constants";

export const metadata: Metadata = {
  title: "Notifications",
};

export default function DoctorNotificationsPage() {
  const meta = DOCTOR_PAGE_META[DOCTOR_ROUTES.notifications];

  return (
    <ProtectedDoctorRoute>
      <DoctorModuleShell
        title={meta.title}
        subtitle={meta.subtitle}
        icon={Bell}
        endpointHint="GET / PATCH /doctors/notifications"
      />
    </ProtectedDoctorRoute>
  );
}
