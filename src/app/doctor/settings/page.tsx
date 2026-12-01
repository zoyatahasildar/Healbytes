import type { Metadata } from "next";
import { ProtectedDoctorRoute } from "@/components/auth";
import { DoctorSettingsWorkspace } from "@/components/doctor";

export const metadata: Metadata = {
  title: "Account Settings",
};

export default function DoctorSettingsPage() {
  return (
    <ProtectedDoctorRoute>
      <DoctorSettingsWorkspace />
    </ProtectedDoctorRoute>
  );
}
