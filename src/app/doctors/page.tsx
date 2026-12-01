import type { Metadata } from "next";
import { PatientShell } from "@/components/layout";
import { DoctorDiscoveryWorkspace } from "@/components/patient";

export const metadata: Metadata = {
  title: "Find Doctors",
};

export default function DoctorsDirectoryPage() {
  return (
    <PatientShell>
      <DoctorDiscoveryWorkspace />
    </PatientShell>
  );
}
