import * as React from "react";
import { DoctorRouteLayout } from "@/components/layout";

export default function DoctorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <DoctorRouteLayout>{children}</DoctorRouteLayout>;
}
