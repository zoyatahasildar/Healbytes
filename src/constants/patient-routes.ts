export const PATIENT_ROUTES = {
  login: "/patient/login",
  register: "/patient/register",
  forgotPassword: "/patient/forgot-password",
  dashboard: "/patient/dashboard",
  appointments: "/patient/appointments",
  prescriptions: "/patient/prescriptions",
  records: "/patient/records",
  messages: "/patient/messages",
  notifications: "/patient/notifications",
  payments: "/patient/payments",
  profile: "/patient/profile",
  settings: "/patient/settings",
  doctors: "/doctors",
} as const;

export type PatientRoutePath =
  (typeof PATIENT_ROUTES)[keyof typeof PATIENT_ROUTES];

const PATIENT_AUTH_PAGES = new Set<string>([
  PATIENT_ROUTES.login,
  PATIENT_ROUTES.register,
  PATIENT_ROUTES.forgotPassword,
]);

/**
 * Validates post-authentication redirect paths for the Patient Portal.
 * Rejects external URLs, protocol-relative paths, backslashes, Doctor Portal
 * paths, and auth pages to prevent open redirects and redirect loops.
 */
export function resolveSafePatientRedirect(
  requested?: string | null
): string {
  if (!requested) {
    return PATIENT_ROUTES.dashboard;
  }

  const trimmed = requested.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    /[\u0000-\u001f\u007f]/.test(trimmed)
  ) {
    return PATIENT_ROUTES.dashboard;
  }

  try {
    const parsed = new URL(trimmed, "http://localhost");
    if (parsed.origin !== "http://localhost") {
      return PATIENT_ROUTES.dashboard;
    }

    const { pathname, search, hash } = parsed;
    const decodedPath = decodeURIComponent(pathname);
    if (decodedPath.includes("\\") || decodedPath.split("/").includes("..")) {
      return PATIENT_ROUTES.dashboard;
    }

    const normalizedPath =
      pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
    if (PATIENT_AUTH_PAGES.has(normalizedPath)) {
      return PATIENT_ROUTES.dashboard;
    }

    const isAllowedPatientPath =
      normalizedPath === PATIENT_ROUTES.doctors ||
      normalizedPath.startsWith("/doctors/") ||
      normalizedPath.startsWith("/patient/");

    if (!isAllowedPatientPath) {
      return PATIENT_ROUTES.dashboard;
    }

    return `${normalizedPath}${search}${hash}`;
  } catch {
    return PATIENT_ROUTES.dashboard;
  }
}
