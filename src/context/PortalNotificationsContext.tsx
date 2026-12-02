"use client";

import * as React from "react";
import { DOCTOR_ROUTES, PATIENT_ROUTES } from "@/constants";
import { env } from "@/lib/env";
import {
  notificationsService,
  type PlatformNotification,
} from "@/services/notifications/notifications.service";
import { useToast, type ToastVariant } from "./ToastContext";

export type PortalKind = "doctor" | "patient";

export interface PortalNotificationsContextValue {
  portal: PortalKind;
  notifications: PlatformNotification[];
  unreadCount: number;
  isLoading: boolean;
  wsConnected: boolean;
  refreshNotifications: () => Promise<void>;
  markAsRead: (notificationId: number) => Promise<PlatformNotification | null>;
  markAllAsRead: () => Promise<string | null>;
  deleteNotification: (notificationId: number) => Promise<void>;
}

export const PortalNotificationsContext =
  React.createContext<PortalNotificationsContextValue | null>(null);

export function usePortalNotifications(): PortalNotificationsContextValue | null {
  return React.useContext(PortalNotificationsContext);
}

function buildNotificationsWsUrl(token: string): string {
  const httpBase = env.apiBaseUrl.replace(/\/+$/, "");
  const wsBase = httpBase.replace(/^http:/i, "ws:").replace(/^https:/i, "wss:");
  return `${wsBase}/ws/notifications?token=${encodeURIComponent(token)}`;
}

function resolveNotificationRoute(
  portal: PortalKind,
  notificationType: string
): string {
  const upper = notificationType.toUpperCase();
  if (portal === "doctor") {
    if (upper.includes("MESSAGE")) return DOCTOR_ROUTES.messages;
    if (upper.includes("PRESCRIPTION")) return DOCTOR_ROUTES.prescriptions;
    if (upper.includes("MEDICAL_RECORD")) return DOCTOR_ROUTES.patients;
    if (upper.includes("PAYMENT")) return DOCTOR_ROUTES.earnings;
    if (upper.includes("APPOINTMENT") || upper.includes("CONSULTATION")) {
      return DOCTOR_ROUTES.appointments;
    }
    return DOCTOR_ROUTES.notifications;
  }

  if (upper.includes("MESSAGE")) return PATIENT_ROUTES.messages;
  if (upper.includes("PRESCRIPTION")) return PATIENT_ROUTES.prescriptions;
  if (upper.includes("MEDICAL_RECORD")) return PATIENT_ROUTES.records;
  if (upper.includes("PAYMENT")) return PATIENT_ROUTES.payments;
  if (upper.includes("APPOINTMENT") || upper.includes("CONSULTATION")) {
    return PATIENT_ROUTES.appointments;
  }
  return PATIENT_ROUTES.notifications;
}

function resolveNotificationVariant(notificationType: string): ToastVariant {
  const upper = notificationType.toUpperCase();
  if (
    upper.includes("FAILED") ||
    upper.includes("CANCELLED") ||
    upper.includes("REJECTED")
  ) {
    return "warning";
  }
  if (
    upper.includes("APPROVED") ||
    upper.includes("COMPLETED") ||
    upper.includes("SUCCESS") ||
    upper.includes("RECEIVED") ||
    upper.includes("ISSUED")
  ) {
    return "success";
  }
  return "info";
}

function mapRawWsNotification(raw: Record<string, unknown>): PlatformNotification | null {
  const id = Number(raw.id);
  const userId = Number(raw.user_id);
  if (!Number.isFinite(id) || !Number.isFinite(userId)) return null;
  return {
    id,
    userId,
    title: typeof raw.title === "string" ? raw.title : "Notification",
    message: typeof raw.message === "string" ? raw.message : "",
    notificationType:
      typeof raw.notification_type === "string"
        ? raw.notification_type
        : "SYSTEM",
    relatedEntityId:
      typeof raw.related_entity_id === "number" ? raw.related_entity_id : null,
    relatedEntityType:
      typeof raw.related_entity_type === "string"
        ? raw.related_entity_type
        : null,
    isRead: Boolean(raw.is_read),
    createdAt:
      typeof raw.created_at === "string"
        ? raw.created_at
        : new Date().toISOString(),
  };
}

export function PortalNotificationsProvider({
  portal,
  token,
  children,
}: {
  portal: PortalKind;
  token: string | null;
  children: React.ReactNode;
}) {
  const { showToast } = useToast();
  const showToastRef = React.useRef(showToast);
  React.useEffect(() => {
    showToastRef.current = showToast;
  }, [showToast]);

  const [notifications, setNotifications] = React.useState<
    PlatformNotification[]
  >([]);
  const [isLoading, setIsLoading] = React.useState(false);
  const [wsConnected, setWsConnected] = React.useState(false);
  const seenNotifIdsRef = React.useRef<Set<number>>(new Set());
  const wsRef = React.useRef<WebSocket | null>(null);

  const refreshNotifications = React.useCallback(async () => {
    if (!token && !env.useMockAuth) return;
    setIsLoading(true);
    try {
      const res = await notificationsService.listNotifications(token);
      setNotifications(res.data);
      for (const n of res.data) {
        seenNotifIdsRef.current.add(n.id);
      }
    } catch {
      // Keep previous list if transient refresh fails
    } finally {
      setIsLoading(false);
    }
  }, [token]);

  React.useEffect(() => {
    if (!token && !env.useMockAuth) {
      seenNotifIdsRef.current.clear();
      return;
    }
    let cancelled = false;
    notificationsService
      .listNotifications(token)
      .then((res) => {
        if (cancelled) return;
        setNotifications(res.data);
        for (const n of res.data) {
          seenNotifIdsRef.current.add(n.id);
        }
      })
      .catch(() => {
        // Keep previous list if transient refresh fails
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const activeNotifications = React.useMemo(
    () => (token || env.useMockAuth ? notifications : []),
    [notifications, token]
  );

  React.useEffect(() => {
    if (env.useMockAuth || !token || typeof window === "undefined") {
      return;
    }

    let closedIntentionally = false;
    let reconnectTimer: number | null = null;
    let pingTimer: number | null = null;
    let attempt = 0;

    function connect() {
      if (closedIntentionally || !token) return;
      let socket: WebSocket;
      try {
        socket = new WebSocket(buildNotificationsWsUrl(token));
      } catch {
        scheduleReconnect();
        return;
      }

      wsRef.current = socket;

      socket.onopen = () => {
        if (closedIntentionally) {
          socket.close();
          return;
        }
        attempt = 0;
        setWsConnected(true);
        if (pingTimer !== null) window.clearInterval(pingTimer);
        pingTimer = window.setInterval(() => {
          if (socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({ type: "ping" }));
          }
        }, 30_000);
      };

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data) as Record<string, unknown>;
          const eventType = data.event;

          if (
            eventType === "notification.created" &&
            data.notification &&
            typeof data.notification === "object"
          ) {
            const mapped = mapRawWsNotification(
              data.notification as Record<string, unknown>
            );
            if (!mapped) return;

            setNotifications((prev) => {
              if (prev.some((item) => item.id === mapped.id)) return prev;
              return [mapped, ...prev];
            });

            if (!seenNotifIdsRef.current.has(mapped.id)) {
              seenNotifIdsRef.current.add(mapped.id);
              if (!mapped.isRead) {
                showToastRef.current({
                  title: mapped.title,
                  message: mapped.message,
                  variant: resolveNotificationVariant(mapped.notificationType),
                  href: resolveNotificationRoute(
                    portal,
                    mapped.notificationType
                  ),
                  dedupKey: `notif-${mapped.id}`,
                });
              }
            }
          } else if (
            eventType === "notification.updated" &&
            data.notification &&
            typeof data.notification === "object"
          ) {
            const mapped = mapRawWsNotification(
              data.notification as Record<string, unknown>
            );
            if (!mapped) return;
            setNotifications((prev) =>
              prev.map((item) => (item.id === mapped.id ? mapped : item))
            );
          } else if (
            eventType === "notification.deleted" &&
            typeof data.notification_id === "number"
          ) {
            const deletedId = data.notification_id;
            setNotifications((prev) =>
              prev.filter((item) => item.id !== deletedId)
            );
          } else if (eventType === "notifications.read_all") {
            setNotifications((prev) =>
              prev.map((item) => ({ ...item, isRead: true }))
            );
          }
        } catch {
          // Ignore malformed WS payloads
        }
      };

      socket.onclose = () => {
        setWsConnected(false);
        if (pingTimer !== null) {
          window.clearInterval(pingTimer);
          pingTimer = null;
        }
        if (!closedIntentionally) {
          scheduleReconnect();
        }
      };

      socket.onerror = () => {
        setWsConnected(false);
      };
    }

    function scheduleReconnect() {
      if (closedIntentionally) return;
      attempt += 1;
      const delayMs = Math.min(15_000, 1500 * attempt);
      reconnectTimer = window.setTimeout(() => {
        void refreshNotifications();
        connect();
      }, delayMs);
    }

    connect();

    return () => {
      closedIntentionally = true;
      setWsConnected(false);
      if (pingTimer !== null) window.clearInterval(pingTimer);
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      if (wsRef.current && wsRef.current.readyState <= WebSocket.OPEN) {
        wsRef.current.close();
      }
      wsRef.current = null;
    };
  }, [portal, token, refreshNotifications]);

  const markAsRead = React.useCallback(
    async (notificationId: number) => {
      const res = await notificationsService.markAsRead(notificationId, token);
      setNotifications((prev) =>
        prev.map((n) => (n.id === notificationId ? res.data : n))
      );
      return res.data;
    },
    [token]
  );

  const markAllAsRead = React.useCallback(async () => {
    const res = await notificationsService.markAllAsRead(token);
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    return res.data.message;
  }, [token]);

  const deleteNotification = React.useCallback(
    async (notificationId: number) => {
      await notificationsService.deleteNotification(notificationId, token);
      setNotifications((prev) => prev.filter((n) => n.id !== notificationId));
    },
    [token]
  );

  const unreadCount = React.useMemo(
    () => activeNotifications.filter((n) => !n.isRead).length,
    [activeNotifications]
  );

  const value = React.useMemo<PortalNotificationsContextValue>(
    () => ({
      portal,
      notifications: activeNotifications,
      unreadCount,
      isLoading,
      wsConnected,
      refreshNotifications,
      markAsRead,
      markAllAsRead,
      deleteNotification,
    }),
    [
      portal,
      activeNotifications,
      unreadCount,
      isLoading,
      wsConnected,
      refreshNotifications,
      markAsRead,
      markAllAsRead,
      deleteNotification,
    ]
  );

  return (
    <PortalNotificationsContext.Provider value={value}>
      {children}
    </PortalNotificationsContext.Provider>
  );
}
