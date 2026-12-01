import type { Metadata } from "next";
import { ProtectedDoctorRoute } from "@/components/auth";
import { DoctorMessagesWorkspace } from "@/components/doctor";

export const metadata: Metadata = {
  title: "Messages",
};

export default function DoctorMessagesPage() {
  return (
    <ProtectedDoctorRoute>
      <DoctorMessagesWorkspace />
    </ProtectedDoctorRoute>
  );
}
