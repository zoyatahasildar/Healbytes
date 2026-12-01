import { Suspense } from "react";
import type { Metadata } from "next";
import { PatientShell } from "@/components/layout";
import { DoctorProfileBookingWorkspace } from "@/components/patient";

export const metadata: Metadata = {
  title: "Doctor Profile",
};

async function DoctorProfileRouteContent({
  params,
}: {
  params: Promise<{ doctorId: string }>;
}) {
  const { doctorId } = await params;

  return (
    <PatientShell>
      <DoctorProfileBookingWorkspace doctorIdParam={doctorId} />
    </PatientShell>
  );
}

export default function DoctorProfilePage({
  params,
}: {
  params: Promise<{ doctorId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 px-4 py-8 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl space-y-6">
            <div className="h-9 w-40 animate-pulse rounded-lg bg-slate-200" />
            <div className="h-64 animate-pulse rounded-xl bg-white shadow-xs" />
          </div>
        </div>
      }
    >
      <DoctorProfileRouteContent params={params} />
    </Suspense>
  );
}
