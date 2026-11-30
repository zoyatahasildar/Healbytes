import { env } from "@/lib/env";
import type { DoctorProfileAdapter } from "./profile.adapter";
import { apiDoctorProfileAdapter } from "./profile.api.adapter";
import { mockDoctorProfileAdapter } from "./profile.mock.adapter";

/**
 * Active doctor profile service facade.
 * Mirrors the auth adapter toggle (NEXT_PUBLIC_USE_MOCK_AUTH).
 */
export const doctorProfileService: DoctorProfileAdapter = env.useMockAuth
  ? mockDoctorProfileAdapter
  : apiDoctorProfileAdapter;

export type { DoctorProfileAdapter } from "./profile.adapter";
