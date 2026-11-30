import { env } from "@/lib/env";
import type { DoctorAvailabilityAdapter } from "@/types";
import { apiDoctorAvailabilityAdapter } from "./doctor-availability.api.adapter";
import { mockDoctorAvailabilityAdapter } from "./doctor-availability.mock.adapter";

/**
 * Active doctor availability service facade.
 * Set NEXT_PUBLIC_USE_MOCK_AUTH=false to switch to Member 3's live API adapter.
 */
export const doctorAvailabilityService: DoctorAvailabilityAdapter =
  env.useMockAuth
    ? mockDoctorAvailabilityAdapter
    : apiDoctorAvailabilityAdapter;
