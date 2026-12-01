export const DOCTOR_ROUTES = {
  login: "/doctor/login",
  register: "/doctor/register",
  forgotPassword: "/doctor/forgot-password",
  profileSetup: "/doctor/profile-setup",
  dashboard: "/doctor/dashboard",
  profile: "/doctor/profile",
  availability: "/doctor/availability",
  appointments: "/doctor/appointments",
  patients: "/doctor/patients",
  messages: "/doctor/messages",
  consultations: "/doctor/consultations",
  prescriptions: "/doctor/prescriptions",
  earnings: "/doctor/earnings",
  notifications: "/doctor/notifications",
  settings: "/doctor/settings",
} as const;

export type DoctorRoutePath =
  (typeof DOCTOR_ROUTES)[keyof typeof DOCTOR_ROUTES];
