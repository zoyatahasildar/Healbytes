export const PUBLIC_ROUTES = {
  home: "/",
  doctors: "/doctors",
  patientLogin: "/patient/login",
  patientRegister: "/patient/register",
  doctorLogin: "/doctor/login",
} as const;

export type PublicRoutePath =
  (typeof PUBLIC_ROUTES)[keyof typeof PUBLIC_ROUTES];
