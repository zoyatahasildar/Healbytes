/**
 * Centralized runtime environment configuration for the HealBytes doctor portal.
 * All client-exposed variables must use the NEXT_PUBLIC_ prefix.
 */
export const env = {
  appName: process.env.NEXT_PUBLIC_APP_NAME || "HealBytes",
  apiBaseUrl:
    process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000/api/v1",
  wsUrl: process.env.NEXT_PUBLIC_WS_URL || "ws://localhost:8000/ws",
  /**
   * Temporary toggle while the backend auth API is under development by Member 3.
   * Set NEXT_PUBLIC_USE_MOCK_AUTH=false in .env.local to switch to the live API adapter.
   */
  useMockAuth: process.env.NEXT_PUBLIC_USE_MOCK_AUTH !== "false",
  isProduction: process.env.NODE_ENV === "production",
} as const;
