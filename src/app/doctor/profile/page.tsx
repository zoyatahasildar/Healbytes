import type { Metadata } from "next";
import { ProtectedDoctorRoute } from "@/components/auth";
import { DoctorProfileWorkspace } from "@/components/doctor";

export const metadata: Metadata = {
  title: "Doctor Profile",
};

export default function DoctorProfilePage() {
  return (
    <ProtectedDoctorRoute>
      <DoctorProfileWorkspace />
    </ProtectedDoctorRoute>
  );
}
