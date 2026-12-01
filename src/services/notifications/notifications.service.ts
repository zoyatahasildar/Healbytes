import { env } from "@/lib/env";
import { ApiClientError, apiClient } from "@/services/api/client";
import type { ApiResponse } from "@/types";

export interface PlatformNotification {
  id: number;
  userId: number;
  title: string;
  message: string;
  notificationType: string;
  relatedEntityId: number | null;
  relatedEntityType: string | null;
  isRead: boolean;
  createdAt: string;
}

interface BackendNotificationResponse {
  id: number;
  user_id: number;
  title: string;
  message: string;
  notification_type: string;
  related_entity_id?: number | null;
  related_entity_type?: string | null;
  is_read: boolean;
  created_at: string;
}

const MOCK_NOTIF_KEY = "healbytes_mock_notifications_v1";

function mapNotification(raw: BackendNotificationResponse): PlatformNotification {
  return {
    id: raw.id,
    userId: raw.user_id,
    title: raw.title,
    message: raw.message,
    notificationType: raw.notification_type,
    relatedEntityId: raw.related_entity_id ?? null,
    relatedEntityType: raw.related_entity_type ?? null,
    isRead: raw.is_read,
    createdAt: raw.created_at,
  };
}

function readMockNotifications(): PlatformNotification[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(MOCK_NOTIF_KEY);
    if (raw) return JSON.parse(raw) as PlatformNotification[];
  } catch {
    // ignore storage errors
  }
  const seeded: PlatformNotification[] = [
    {
      id: 1,
      userId: 1,
      title: "Appointment Request Received",
      message: "A patient requested a virtual cardiology consultation.",
      notificationType: "APPOINTMENT_REQUESTED",
      relatedEntityId: 101,
      relatedEntityType: "appointment",
      isRead: false,
      createdAt: new Date(Date.now() - 25 * 60_000).toISOString(),
    },
    {
      id: 2,
      userId: 1,
      title: "Prescription Issued",
      message: "Digital prescription RX-000102 has been delivered to patient records.",
      notificationType: "PRESCRIPTION_ISSUED",
      relatedEntityId: 102,
      relatedEntityType: "prescription",
      isRead: true,
      createdAt: new Date(Date.now() - 4 * 3600_000).toISOString(),
    },
  ];
  try {
    window.localStorage.setItem(MOCK_NOTIF_KEY, JSON.stringify(seeded));
  } catch {
    // ignore
  }
  return seeded;
}

function writeMockNotifications(items: PlatformNotification[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MOCK_NOTIF_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
}

function requireToken(token?: string | null): string {
  if (!token) {
    throw new ApiClientError(
      {
        message: "Authentication credentials were not provided.",
        code: "UNAUTHORIZED",
        statusCode: 401,
      },
      401
    );
  }
  return token;
}

export const notificationsService = {
  async listNotifications(
    token?: string | null
  ): Promise<ApiResponse<PlatformNotification[]>> {
    if (env.useMockAuth) {
      return { success: true, data: readMockNotifications() };
    }
    const activeToken = requireToken(token);
    const raw = await apiClient.get<BackendNotificationResponse[]>(
      "/notifications",
      { token: activeToken }
    );
    return { success: true, data: (raw ?? []).map(mapNotification) };
  },

  async listUnreadNotifications(
    token?: string | null
  ): Promise<ApiResponse<PlatformNotification[]>> {
    if (env.useMockAuth) {
      return {
        success: true,
        data: readMockNotifications().filter((n) => !n.isRead),
      };
    }
    const activeToken = requireToken(token);
    const raw = await apiClient.get<BackendNotificationResponse[]>(
      "/notifications/unread",
      { token: activeToken }
    );
    return { success: true, data: (raw ?? []).map(mapNotification) };
  },

  async markAsRead(
    notificationId: number,
    token?: string | null
  ): Promise<ApiResponse<PlatformNotification>> {
    if (env.useMockAuth) {
      const all = readMockNotifications().map((n) =>
        n.id === notificationId ? { ...n, isRead: true } : n
      );
      writeMockNotifications(all);
      const updated = all.find((n) => n.id === notificationId);
      if (!updated) {
        throw new ApiClientError(
          { message: "Notification not found.", statusCode: 404 },
          404
        );
      }
      return { success: true, data: updated };
    }
    const activeToken = requireToken(token);
    const raw = await apiClient.patch<BackendNotificationResponse>(
      `/notifications/${encodeURIComponent(String(notificationId))}/read`,
      undefined,
      { token: activeToken }
    );
    return { success: true, data: mapNotification(raw) };
  },

  async markAllAsRead(
    token?: string | null
  ): Promise<ApiResponse<{ message: string }>> {
    if (env.useMockAuth) {
      const all = readMockNotifications().map((n) => ({ ...n, isRead: true }));
      writeMockNotifications(all);
      return {
        success: true,
        data: { message: "All notifications marked as read." },
      };
    }
    const activeToken = requireToken(token);
    const res = await apiClient.patch<{ success: boolean; message: string }>(
      "/notifications/read-all",
      undefined,
      { token: activeToken }
    );
    return {
      success: Boolean(res?.success ?? true),
      data: { message: res?.message || "All notifications marked as read." },
    };
  },

  async deleteNotification(
    notificationId: number,
    token?: string | null
  ): Promise<ApiResponse<null>> {
    if (env.useMockAuth) {
      const next = readMockNotifications().filter((n) => n.id !== notificationId);
      writeMockNotifications(next);
      return { success: true, message: "Notification deleted.", data: null };
    }
    const activeToken = requireToken(token);
    const res = await apiClient.delete<{ success: boolean; message: string }>(
      `/notifications/${encodeURIComponent(String(notificationId))}`,
      { token: activeToken }
    );
    return {
      success: Boolean(res?.success ?? true),
      message: res?.message || "Notification deleted.",
      data: null,
    };
  },
};
