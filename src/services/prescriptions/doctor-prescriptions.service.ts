import { env } from "@/lib/env";
import type { DoctorPrescriptionsAdapter } from "@/types";
import { apiDoctorPrescriptionsAdapter } from "./doctor-prescriptions.api.adapter";
import { mockDoctorPrescriptionsAdapter } from "./doctor-prescriptions.mock.adapter";

/**
 * Active doctor prescriptions service facade.
 * Set NEXT_PUBLIC_USE_MOCK_AUTH=false to connect to Member 3's live API.
 */
export const doctorPrescriptionsService: DoctorPrescriptionsAdapter =
  env.useMockAuth
    ? mockDoctorPrescriptionsAdapter
    : apiDoctorPrescriptionsAdapter;
