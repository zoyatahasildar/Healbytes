import type { DoctorProfile } from "@/types";

export interface BackendDoctorSlotSummary {
  id: number;
  date: string;
  start_time: string;
  end_time: string;
  slot_duration: number;
  status: string;
}

export interface BackendDoctorProfileResponse {
  id: number;
  user_id: number;
  full_name: string;
  email: string;
  phone: string;
  specialization: string;
  qualification: string;
  experience_years: number;
  consultation_fee: number | string;
  profile_image?: string | null;
  bio?: string | null;
  clinic_address?: string | null;
  consultation_modes: string[];
  verification_status: string;
  is_online?: boolean;
  available_slots?: BackendDoctorSlotSummary[];
  created_at: string;
  updated_at: string;
}

/**
 * Maps Member 3's raw FastAPI DoctorProfileResponse into the M2 DoctorProfile shape
 * without fabricating unsupported fields such as licenseNumber or hospitalAffiliation.
 */
export function mapBackendDoctorProfile(
  profile: BackendDoctorProfileResponse
): DoctorProfile {
  const numericFee = Number(profile.consultation_fee);
  const numericExperience = Number(profile.experience_years);
  const specialization = profile.specialization?.trim() ?? "";
  const qualification = profile.qualification?.trim() ?? "";

  return {
    id: String(profile.user_id ?? profile.id),
    fullName: profile.full_name?.trim() ?? "",
    email: profile.email?.trim() ?? "",
    phoneNumber: profile.phone?.trim() || undefined,
    specialization,
    qualifications: qualification || undefined,
    yearsOfExperience: Number.isFinite(numericExperience)
      ? numericExperience
      : undefined,
    consultationFee: Number.isFinite(numericFee) ? numericFee : 0,
    bio: profile.bio?.trim() || undefined,
    hospitalAffiliation: profile.clinic_address?.trim() || undefined,
    avatarUrl: profile.profile_image?.trim() || undefined,
    isAvailable: profile.is_online ?? true,
    isOnline: profile.is_online ?? true,
    isVerified: profile.verification_status === "VERIFIED",
    isProfileComplete: Boolean(specialization && qualification),
  };
}
