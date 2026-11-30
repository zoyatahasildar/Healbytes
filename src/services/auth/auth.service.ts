import { env } from "@/lib/env";
import type { DoctorAuthAdapter } from "./auth.adapter";
import { apiDoctorAuthAdapter } from "./auth.api.adapter";
import { mockDoctorAuthAdapter } from "./auth.mock.adapter";

/**
 * Active authentication service facade.
 * To connect the live backend, set NEXT_PUBLIC_USE_MOCK_AUTH=false
 * and align endpoints in `auth.api.adapter.ts`.
 */
export const doctorAuthService: DoctorAuthAdapter = env.useMockAuth
  ? mockDoctorAuthAdapter
  : apiDoctorAuthAdapter;

export type { DoctorAuthAdapter } from "./auth.adapter";
