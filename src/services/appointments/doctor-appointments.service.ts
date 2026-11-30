import { env } from "@/lib/env";
import type { DoctorAppointmentsAdapter } from "@/types";
import { apiDoctorAppointmentsAdapter } from "./doctor-appointments.api.adapter";
import { mockDoctorAppointmentsAdapter } from "./doctor-appointments.mock.adapter";

/**
 * Active doctor appointments service facade.
 * Set NEXT_PUBLIC_USE_MOCK_AUTH=false to switch to Member 3's live API adapter.
 */
export const doctorAppointmentsService: DoctorAppointmentsAdapter =
  env.useMockAuth
    ? mockDoctorAppointmentsAdapter
    : apiDoctorAppointmentsAdapter;
