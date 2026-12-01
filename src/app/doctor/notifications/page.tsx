import type { Metadata } from "next";
import { ProtectedDoctorRoute } from "@/components/auth";
import { DoctorNotificationsWorkspace } from "@/components/doctor";

export const metadata: Metadata = {
  title: "Notifications",
};

export default function DoctorNotificationsPage() {
  return (
    <ProtectedDoctorRoute>
      <DoctorNotificationsWorkspace />
    </ProtectedDoctorRoute>
  );
}
