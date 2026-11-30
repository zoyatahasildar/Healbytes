import { env } from "@/lib/env";
import type { DoctorPatientsAdapter } from "@/types";
import { apiDoctorPatientsAdapter } from "./doctor-patients.api.adapter";
import { mockDoctorPatientsAdapter } from "./doctor-patients.mock.adapter";

/**
 * Active doctor patients & medical records service facade.
 * Set NEXT_PUBLIC_USE_MOCK_AUTH=false to connect to Member 3's live API.
 */
export const doctorPatientsService: DoctorPatientsAdapter = env.useMockAuth
  ? mockDoctorPatientsAdapter
  : apiDoctorPatientsAdapter;
